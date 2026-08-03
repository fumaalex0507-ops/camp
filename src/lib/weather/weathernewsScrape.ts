import * as cheerio from "cheerio";

// ウェザーニュース(https://weathernews.jp/)の地点検索・天気ページをスクレイピングする。
// 「天気を確認」ボタン押下時のみ呼び出すオンデマンド機能（自動実行はしない）。
const WEATHERNEWS_BASE = "https://weathernews.jp";
const UA = "Mozilla/5.0 (compatible; personal-camp-app/1.0)";

export class WeathernewsError extends Error {}

export type WeathernewsDayCard = {
  label: string; // "今日の天気" 等
  dateLabel: string; // "8月2日 (日)"
  statusText: string; // "猛暑のち雨" 等
  iconUrl: string;
  highC: number | null;
  lowC: number | null;
  precipProbAmPercent: number | null;
  precipProbPmPercent: number | null;
};

export type WeathernewsWeekDay = {
  day: string;
  dow: string;
  iconUrl: string;
  highC: number | null;
  lowC: number | null;
  rainMm: number | null;
};

export type WeathernewsHour = {
  dateLabel: string;
  hour: string;
  iconUrl: string;
  rainMm: number | null;
  tempC: number | null;
  windSpeedMs: number | null;
  windIconUrl: string | null;
};

export type WeathernewsResult = {
  locationName: string;
  sourceUrl: string;
  cards: WeathernewsDayCard[];
  week: WeathernewsWeekDay[];
  hourly: WeathernewsHour[];
};

function absUrl(src: string | undefined): string {
  if (!src) return "";
  return src.startsWith("//") ? `https:${src}` : src;
}

function firstNumber(text: string): number | null {
  const m = text.match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

// 「（旧：〜）」「(施設名)」等の注記や、番地に施設名が直接続いた表記があると
// ウェザーニュースの地点検索がヒットしないため、検索用に段階的に単純化する
function buildSearchCandidates(address: string): string[] {
  const noParens = address.replace(/[（(][^）)]*[）)]/g, "").trim();
  // 最初の数字（番地など）より前の「都道府県市区町村＋地名」部分だけを取り出したもの
  const cityLevel = noParens.replace(/[0-9０-９].*$/, "").trim();

  return [...new Set([noParens, cityLevel, address].filter(Boolean))];
}

async function searchLocationOnce(address: string): Promise<{ loc: string; url: string } | null> {
  const params = new URLSearchParams({ query: address, lang: "ja" });
  const res = await fetch(`${WEATHERNEWS_BASE}/onebox/api_search.cgi?callback=&${params.toString()}`, {
    headers: { "User-Agent": UA },
  });
  if (!res.ok) {
    throw new WeathernewsError(`ウェザーニュースの地点検索に失敗しました (status: ${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data) && data.length > 0 ? data[0] : null;
}

async function searchLocation(address: string): Promise<{ loc: string; url: string }> {
  for (const candidate of buildSearchCandidates(address)) {
    const result = await searchLocationOnce(candidate);
    if (result) return result;
  }
  throw new WeathernewsError(`ウェザーニュースで「${address}」に該当する地点が見つかりませんでした`);
}

export async function fetchWeathernewsWeather(address: string): Promise<WeathernewsResult> {
  const location = await searchLocation(address);
  const pageUrl = `${WEATHERNEWS_BASE}${location.url}&temp=c&lang=ja`;

  const res = await fetch(pageUrl, { headers: { "User-Agent": UA } });
  if (!res.ok) {
    throw new WeathernewsError(`ウェザーニュースの天気ページ取得に失敗しました (status: ${res.status})`);
  }
  const html = await res.text();
  const $ = cheerio.load(html);

  // 今日・明日の天気カード
  const cards: WeathernewsDayCard[] = [];
  const todayCard = $("#now__day");
  const dayCards = todayCard.length ? todayCard.add(todayCard.nextAll(".card").first()) : $();
  dayCards.each((_, el) => {
    const $card = $(el);
    const h3 = $card.find("h3").first();
    const label = h3.clone().children().remove().end().text().trim();
    const dateLabel = h3.find("span").first().text().trim();
    const statusText = $card.find(".status.pc").first().text().trim();
    const iconUrl = absUrl($card.find(".wx__icon").first().attr("src"));
    const highC = firstNumber($card.find(".temp .high dd").first().text());
    const lowC = firstNumber($card.find(".temp .low dd").first().text());
    const precipCells = $card.find(".precipitation tbody td");
    const precipProbAmPercent = precipCells.length > 0 ? firstNumber($(precipCells[0]).text()) : null;
    const precipProbPmPercent = precipCells.length > 1 ? firstNumber($(precipCells[1]).text()) : null;

    if (label) {
      cards.push({ label, dateLabel, statusText, iconUrl, highC, lowC, precipProbAmPercent, precipProbPmPercent });
    }
  });

  // 週間予報（当日以降。pastクラスの過去分は除外）
  const week: WeathernewsWeekDay[] = [];
  $(".wxweek_content").each((_, el) => {
    const $row = $(el);
    if ((($row.attr("class") ?? "") as string).includes("past")) return;
    const day = $row.find(".date .day").first().text().trim();
    const dow = $row.find(".date .dow").first().text().trim();
    const iconUrl = absUrl($row.find(".weather img").first().attr("src"));
    const highC = firstNumber($row.find(".high p").first().text());
    const lowC = firstNumber($row.find(".low p").first().text());
    const rainMm = firstNumber($row.find(".rain p").first().text());
    if (day) week.push({ day, dow, iconUrl, highC, lowC, rainMm });
  });

  // 時間別予報（id="wx__1hourN" が付いているものが現在時刻以降＝未来分）
  const hourly: WeathernewsHour[] = [];
  $('ul[id^="wx__1hour"]').each((_, el) => {
    const $row = $(el);
    const dateLabel = $row.closest(".group").find(".date p").first().text().trim();
    const hour = $row.find(".time p").first().text().trim();
    const iconUrl = absUrl($row.find(".weather img").first().attr("src"));
    const rainMm = firstNumber($row.find(".rain p").first().text());
    const tempC = firstNumber($row.find(".temp p").first().text());
    const windSpeedMs = firstNumber($row.find(".wind p").first().text());
    const windIconSrc = $row.find(".wind img").first().attr("src");
    const windIconUrl = windIconSrc ? absUrl(windIconSrc) : null;
    hourly.push({ dateLabel, hour, iconUrl, rainMm, tempC, windSpeedMs, windIconUrl });
  });

  return {
    locationName: location.loc,
    sourceUrl: pageUrl,
    cards,
    week,
    hourly,
  };
}
