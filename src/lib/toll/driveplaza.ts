// NEXCO東日本「ドラぷら」のルート・料金検索結果ページをスクレイピングし、
// アプリ内計算(マスタ/距離フォールバック)の答え合わせに使う検証用データを取得する。
// 検証モードの「検証」ボタン押下時のみ呼び出す想定（オンデマンド・低頻度）。

const DRIVEPLAZA_BASE_URL = "https://www.driveplaza.com/dp/SearchQuick";

export type DriveplazaRoute = {
  routeLabel: string;
  normalFareYen: number | null;
  etcFareYen: number | null;
  etc2FareYen: number | null;
  durationMinutes: number | null;
  distanceKm: number | null;
};

export type DriveplazaResult =
  | { ok: true; startIc: string; arriveIc: string; routes: DriveplazaRoute[]; sourceUrl: string }
  | { ok: false; message: string; sourceUrl: string };

export class DriveplazaError extends Error {}

// IcMasterの名称("〇〇IC")はドラぷらの検索欄では末尾の"IC"を除いた形でないと解決できない
function stripIcSuffix(name: string): string {
  return name.replace(/(インターチェンジ|ＩＣ|IC)$/i, "").trim();
}

export async function fetchDriveplazaToll(
  fromIcName: string,
  toIcName: string,
  date: Date = new Date()
): Promise<DriveplazaResult> {
  const params = new URLSearchParams({
    startPlaceKana: stripIcSuffix(fromIcName),
    arrivePlaceKana: stripIcSuffix(toIcName),
    kind: "1", // IC to IC 検索
    priority: "2", // おすすめ順
    searchYear: String(date.getFullYear()),
    searchMonth: String(date.getMonth() + 1),
    searchDay: String(date.getDate()),
  });
  const url = `${DRIVEPLAZA_BASE_URL}?${params.toString()}`;

  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; personal-camp-app/1.0)" },
  });
  if (!res.ok) {
    throw new DriveplazaError(`ドラぷらへのリクエストに失敗しました (status: ${res.status})`);
  }
  const html = await res.text();

  if (
    html.includes("出発ICの読みに該当するICが存在しません") ||
    html.includes("到着ICの読みに該当するICが存在しません")
  ) {
    return {
      ok: false,
      message: "出発ICまたは到着ICがドラぷら上で見つかりませんでした（IC名の表記が異なる可能性があります）。",
      sourceUrl: url,
    };
  }

  const startMatch = html.match(/id="startPlaceArea">([^<]*)</);
  const arriveMatch = html.match(/id="arrivePlaceArea">([^<]*)</);

  if (!startMatch || !arriveMatch) {
    return {
      ok: false,
      message: "ドラぷらの検索結果を解析できませんでした（サイト側の仕様変更の可能性があります）。",
      sourceUrl: url,
    };
  }

  // ルートi ブロックを順番に抽出（サマリーテーブル部分）
  const routeBlocks = [...html.matchAll(/<!--ルートi-->([\s\S]*?)<!--\/ルートi-->/g)];
  const routes: DriveplazaRoute[] = routeBlocks.map((block, i) => {
    const body = block[1];
    const fareMatch = body.match(
      /<em>([\d,]+)<\/em>円<\/span>\s*<span class="cell"><em>([\d,]+)<\/em>円<\/span>\s*<span class="cell"><em>([\d,]+)<\/em>円<\/span>/
    );
    const timeMatch = body.match(
      /<span class="cell">(\d+)時間(\d+)分<\/span>\s*<span class="cell">\d+時間\d+分<\/span>\s*<span class="cell distance">([\d.]+)km<\/span>/
    );

    return {
      routeLabel: `ルート${i + 1}`,
      normalFareYen: fareMatch ? Number(fareMatch[1].replace(/,/g, "")) : null,
      etcFareYen: fareMatch ? Number(fareMatch[2].replace(/,/g, "")) : null,
      etc2FareYen: fareMatch ? Number(fareMatch[3].replace(/,/g, "")) : null,
      durationMinutes: timeMatch ? Number(timeMatch[1]) * 60 + Number(timeMatch[2]) : null,
      distanceKm: timeMatch ? Number(timeMatch[3]) : null,
    };
  });

  return {
    ok: true,
    startIc: startMatch[1],
    arriveIc: arriveMatch[1],
    routes,
    sourceUrl: url,
  };
}
