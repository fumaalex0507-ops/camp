import * as cheerio from "cheerio";

// キャンプ場の公式サイト（施設ごとにバラバラな構造）から、料金・利用時間に関する
// 記述をキーワード近傍のヒューリスティックで抽出する。サイトごとの構造差が大きいため
// 完全な精度は保証できない。抽出できた生テキストはfeeNotesとしてそのまま保存し、
// 人が後から確認・補完できるようにする。

export class FeeScrapeError extends Error {}

export type FeeScrapeResult = {
  pricePerNight: number | null;
  sitePriceAutoYen: number | null;
  sitePriceFreeYen: number | null;
  entranceFee: number | null;
  parkingFee: number | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  dayCampPrice: number | null;
  dayCampHours: string | null;
  feeNotes: string | null;
  sourceUrl: string;
};

type ExtractedFees = Omit<FeeScrapeResult, "sourceUrl" | "feeNotes" | "pricePerNight"> & { matchedLines: string[] };

const UA = "Mozilla/5.0 (compatible; personal-camp-app/1.0; fee-info-check)";
const FETCH_TIMEOUT_MS = 8000;
const MAX_SUBPAGES = 3;
const FEE_LINK_PATTERN = /料金|利用案内|ご利用案内|サイト案内|価格|プラン|予約|price|fee/i;

function toHalfWidthDigits(s: string): string {
  return s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

function firstYenAmount(text: string): number | null {
  const normalized = toHalfWidthDigits(text);
  const m = normalized.match(/[¥￥]?\s*([0-9][0-9,]{2,7})\s*円/) ?? normalized.match(/[¥￥]\s*([0-9][0-9,]{2,7})/);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

function firstTime(text: string): string | null {
  const normalized = toHalfWidthDigits(text);
  const m = normalized.match(/([01]?[0-9]|2[0-3])\s*[:：時]\s*([0-5][0-9])?/);
  if (!m) return null;
  const h = m[1].padStart(2, "0");
  const min = (m[2] ?? "00").padStart(2, "0");
  return `${h}:${min}`;
}

function firstTimeRange(text: string): string | null {
  const normalized = toHalfWidthDigits(text);
  const m = normalized.match(
    /([01]?[0-9]|2[0-3])\s*[:：時]\s*([0-5][0-9])?[^0-9]{0,3}[〜～\-~][^0-9]{0,3}([01]?[0-9]|2[0-3])\s*[:：時]\s*([0-5][0-9])?/
  );
  if (!m) return null;
  const h1 = m[1].padStart(2, "0");
  const m1 = (m[2] ?? "00").padStart(2, "0");
  const h2 = m[3].padStart(2, "0");
  const m2 = (m[4] ?? "00").padStart(2, "0");
  return `${h1}:${m1}〜${h2}:${m2}`;
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

// トップページ内から「料金」「利用案内」等を示すリンク（テキストまたは画像alt）を探し、
// 同一オリジンのURLに限定して候補を返す（料金情報は専用サブページにあることが多いため）
function findFeeRelatedLinks(html: string, baseUrl: string): string[] {
  const $ = cheerio.load(html);
  const origin = new URL(baseUrl).origin;
  const urls = new Set<string>();

  $("a[href]").each((_, el) => {
    const $a = $(el);
    const label = `${$a.text()} ${$a.find("img").map((_, img) => $(img).attr("alt") ?? "").get().join(" ")}`.trim();
    if (!FEE_LINK_PATTERN.test(label)) return;

    const href = $a.attr("href");
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;

    try {
      const resolved = new URL(href, baseUrl);
      if (resolved.origin === origin) urls.add(resolved.toString());
    } catch {
      // 不正なURLは無視
    }
  });

  return [...urls].slice(0, MAX_SUBPAGES);
}

function extractTextLines(html: string): string[] {
  const $ = cheerio.load(html);
  $("script, style, noscript, nav, footer, header").remove();

  const lines: string[] = [];
  $("p, li, dt, dd, td, th, h1, h2, h3, h4, h5, h6, caption, span").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (text && text.length <= 200) lines.push(text);
  });

  return [...new Set(lines)];
}

// キーワードにマッチする行から値を抽出する。まず「キーワードと値が同じ行にある」ケースを
// 優先して探し（例: 他サイト種別の注意書きの中に単語だけ出てくるような誤検出を避けるため）、
// 見つからない場合のみ次の行まで含めた近傍探索にフォールバックする。
function extractByKeyword<T>(
  lines: string[],
  test: (line: string) => boolean,
  extract: (text: string) => T | null
): T | null {
  for (const line of lines) {
    if (!test(line)) continue;
    const value = extract(line);
    if (value != null) return value;
  }
  for (let i = 0; i < lines.length; i++) {
    if (!test(lines[i])) continue;
    const value = extract(`${lines[i]} ${lines[i + 1] ?? ""}`);
    if (value != null) return value;
  }
  return null;
}

// テキスト行の並びから、キーワード近傍のヒューリスティックで料金・時間情報を抽出する共通ロジック
function extractFeesFromLines(lines: string[]): ExtractedFees {
  const sitePriceAutoYen = extractByKeyword(lines, (l) => /オート(?:キャンプ)?サイト/.test(l), firstYenAmount);
  const sitePriceFreeYen = extractByKeyword(lines, (l) => l.includes("フリーサイト"), firstYenAmount);
  const entranceFee = extractByKeyword(lines, (l) => l.includes("入場料"), firstYenAmount);
  const parkingFee = extractByKeyword(
    lines,
    (l) => l.includes("駐車") && (l.includes("料") || l.includes("代") || /[¥￥]/.test(l)),
    firstYenAmount
  );
  const checkInTime = extractByKeyword(lines, (l) => l.includes("チェックイン"), firstTime);
  const checkOutTime = extractByKeyword(lines, (l) => l.includes("チェックアウト"), firstTime);
  const dayCampPrice = extractByKeyword(lines, (l) => l.includes("デイキャンプ"), firstYenAmount);
  const dayCampHours = extractByKeyword(lines, (l) => l.includes("デイキャンプ"), firstTimeRange);

  const matchedLines = lines.filter((line) =>
    /オートサイト|フリーサイト|入場料|駐車|チェックイン|チェックアウト|デイキャンプ|宿泊料金|利用料金|サイト料金|キャンプ料金/.test(
      line
    )
  );

  return {
    sitePriceAutoYen,
    sitePriceFreeYen,
    entranceFee,
    parkingFee,
    checkInTime,
    checkOutTime,
    dayCampPrice,
    dayCampHours,
    matchedLines,
  };
}

async function scrapeGenericSite(url: string): Promise<{ fees: ExtractedFees } | null> {
  const topHtml = await fetchHtml(url);
  if (topHtml == null) return null;

  const subpageUrls = findFeeRelatedLinks(topHtml, url);
  const subpageHtmls = await Promise.all(subpageUrls.map((u) => fetchHtml(u)));

  const lines = [...extractTextLines(topHtml), ...subpageHtmls.flatMap((html) => (html ? extractTextLines(html) : []))];
  return { fees: extractFeesFromLines(lines) };
}

// --- nap-camp.com専用処理 -------------------------------------------------
// なっぷの施設ページには "campsite":{"id":...,"chargeInfo":"...","priceRange":"...",
// "checkinInfo":"...","checkoutInfo":"..."} という、そのページ自身の施設情報だけを持つ
// オブジェクトが1ページに1回だけ埋め込まれている（施設側がなっぷの登録フォームに入力した
// 公式情報）。汎用の外部公式サイトをヒューリスティックで解析するより、施設ごとに構造が
// 統一されたこのフィールドから直接抽出する方が精度が高いため、これを一次情報源とする。

function isNapCampUrl(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith("nap-camp.com");
  } catch {
    return false;
  }
}

function decodeJsEscapes(s: string): string {
  return s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\\//g, "/");
}

// なっぷページの生HTML（JS文字列としてエスケープされたまま）から、指定フィールド名の
// 値をマーカー検索で抜き出す（座標修正スクリプトと同じ方式）。
// chargeInfo等の値はさらにHTML（style属性のダブルクォート等）を含むJSON文字列であるため、
// 値の内部に「エスケープされたエスケープ」（\\\" = 値内の実際の"文字）が現れる。
// 単純に次の\"を終端とすると、この内部エスケープで途中終了してしまうため、
// 3文字パターン(\\\")・4文字パターン(\\\\)を先読みして本当の終端(\")とを区別する。
function extractRawField(html: string, field: string): string | null {
  const marker = `${field}\\":\\"`;
  const idx = html.indexOf(marker);
  if (idx < 0) return null;
  let i = idx + marker.length;
  const chars: string[] = [];
  while (i < html.length) {
    if (html[i] === "\\" && html[i + 1] === "\\" && html[i + 2] === "\\" && html[i + 3] === "\\") {
      chars.push("\\");
      i += 4;
      continue;
    }
    if (html[i] === "\\" && html[i + 1] === "\\" && html[i + 2] === '"') {
      chars.push('"');
      i += 3;
      continue;
    }
    if (html[i] === "\\" && html[i + 1] === '"') {
      return chars.join("");
    }
    chars.push(html[i]);
    i++;
  }
  return null;
}

// エスケープされたHTML断片（<p>や<br />を含む）を、デコード＆タグ除去してテキスト行に変換する
function htmlFragmentToLines(escapedFragment: string): string[] {
  const html = decodeJsEscapes(escapedFragment);
  const withBreaks = html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n");
  const text = withBreaks.replace(/<[^>]+>/g, "");
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

// chargeInfoは施設ごとに料金項目のみが並ぶテキストであり(ナビ等の無関係な文言が
// 混ざらない)、汎用サイト向けextractFeesFromLinesより緩めのキーワードで拾ってよい。
// 例:「オートキャンプ」(「サイト」が付かない表記)なども対象に含める。
function extractNapCampChargeFields(lines: string[]) {
  const sitePriceAutoYen = extractByKeyword(lines, (l) => l.includes("オート"), firstYenAmount);
  const sitePriceFreeYen = extractByKeyword(
    lines,
    (l) => l.includes("フリー") && !/フリー(wi-?fi|ダイヤル)/i.test(l),
    firstYenAmount
  );
  const entranceFee = extractByKeyword(lines, (l) => l.includes("入場料") || l.includes("施設利用料"), firstYenAmount);
  const parkingFee = extractByKeyword(
    lines,
    (l) => l.includes("駐車") && (l.includes("料") || l.includes("代") || /[¥￥]/.test(l)),
    firstYenAmount
  );
  const dayCampPrice = extractByKeyword(lines, (l) => l.includes("デイキャンプ"), firstYenAmount);
  const dayCampHours = extractByKeyword(lines, (l) => l.includes("デイキャンプ"), firstTimeRange);
  return { sitePriceAutoYen, sitePriceFreeYen, entranceFee, parkingFee, dayCampPrice, dayCampHours };
}

function scrapeNapCampStructured(rawHtml: string, sourceUrl: string): FeeScrapeResult {
  const chargeInfoRaw = extractRawField(rawHtml, "chargeInfo");
  const priceRangeRaw = extractRawField(rawHtml, "priceRange");
  const checkinInfoRaw = extractRawField(rawHtml, "checkinInfo");
  const checkoutInfoRaw = extractRawField(rawHtml, "checkoutInfo");

  const chargeLines = chargeInfoRaw ? htmlFragmentToLines(chargeInfoRaw) : [];
  const fees = extractNapCampChargeFields(chargeLines);

  let pricePerNight: number | null = null;
  if (priceRangeRaw) {
    const m = priceRangeRaw.match(/([0-9]+)/);
    if (m) pricePerNight = Number(m[1]);
  }

  const checkInTime = checkinInfoRaw ? decodeJsEscapes(checkinInfoRaw).trim() || null : null;
  const checkOutTime = checkoutInfoRaw ? decodeJsEscapes(checkoutInfoRaw).trim() || null : null;

  return {
    pricePerNight,
    sitePriceAutoYen: fees.sitePriceAutoYen,
    sitePriceFreeYen: fees.sitePriceFreeYen,
    entranceFee: fees.entranceFee,
    parkingFee: fees.parkingFee,
    checkInTime,
    checkOutTime,
    dayCampPrice: fees.dayCampPrice,
    dayCampHours: fees.dayCampHours,
    feeNotes: chargeLines.length > 0 ? chargeLines.join("\n").slice(0, 3000) : null,
    sourceUrl,
  };
}

export async function scrapeOfficialSiteFees(url: string): Promise<FeeScrapeResult> {
  if (isNapCampUrl(url)) {
    const rawHtml = await fetchHtml(url);
    if (rawHtml == null) {
      throw new FeeScrapeError("なっぷのページ取得に失敗しました");
    }
    return scrapeNapCampStructured(rawHtml, url);
  }

  const result = await scrapeGenericSite(url);
  if (!result) {
    throw new FeeScrapeError("公式サイトへのアクセスに失敗しました（サイト側のブロックやタイムアウトの可能性があります）");
  }

  const feeNotes = result.fees.matchedLines.length > 0 ? result.fees.matchedLines.slice(0, 40).join("\n").slice(0, 3000) : null;

  return {
    pricePerNight: null,
    sitePriceAutoYen: result.fees.sitePriceAutoYen,
    sitePriceFreeYen: result.fees.sitePriceFreeYen,
    entranceFee: result.fees.entranceFee,
    parkingFee: result.fees.parkingFee,
    checkInTime: result.fees.checkInTime,
    checkOutTime: result.fees.checkOutTime,
    dayCampPrice: result.fees.dayCampPrice,
    dayCampHours: result.fees.dayCampHours,
    feeNotes,
    sourceUrl: url,
  };
}
