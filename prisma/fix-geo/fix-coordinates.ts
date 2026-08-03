import "dotenv/config";
import { PrismaClient } from "../../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

// 埼玉県・千葉県のキャンプ場データは、元のなっぷ一覧ページのスクレイピング時に
// 市区町村レベルの代表座標しか取れず、多数の施設が同一座標に重なってしまっていた。
// なっぷの各施設詳細ページには実際の緯度経度・住所が埋め込まれているため、
// それぞれ再取得して正しい値に更新する。

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./dev.db",
});
const prisma = new PrismaClient({ adapter });

const UA = "Mozilla/5.0 (compatible; personal-camp-app/1.0; geo-fix)";
const TARGET_PREFECTURES = ["埼玉県", "千葉県"];
const CONCURRENCY = 5;

function extractField(html: string, field: string): string | null {
  const marker = `${field}\\":\\"`;
  const idx = html.indexOf(marker);
  if (idx < 0) return null;
  const start = idx + marker.length;
  const end = html.indexOf('\\"', start);
  if (end < 0) return null;
  return html.slice(start, end);
}

async function fetchNapCampGeo(url: string): Promise<{ address: string | null; lat: number | null; lng: number | null; phone: string | null } | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (!res.ok) return null;
    const html = await res.text();
    const address = extractField(html, "address");
    const latStr = extractField(html, "latitude");
    const lngStr = extractField(html, "longitude");
    const phone = extractField(html, "telephone");
    const lat = latStr ? Number(latStr) : null;
    const lng = lngStr ? Number(lngStr) : null;
    return {
      address,
      lat: lat != null && Number.isFinite(lat) ? lat : null,
      lng: lng != null && Number.isFinite(lng) ? lng : null,
      phone,
    };
  } catch {
    return null;
  }
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function main() {
  const campSites = await prisma.campSite.findMany({
    where: {
      prefecture: { in: TARGET_PREFECTURES },
      website: { contains: "nap-camp.com" },
    },
  });

  console.log(`対象: ${campSites.length}件`);

  let updated = 0;
  let failed = 0;

  await mapWithConcurrency(campSites, CONCURRENCY, async (site, i) => {
    const geo = await fetchNapCampGeo(site.website!);
    if (!geo || geo.lat == null || geo.lng == null) {
      failed++;
      return;
    }

    await prisma.campSite.update({
      where: { id: site.id },
      data: {
        lat: geo.lat,
        lng: geo.lng,
        address: geo.address ?? site.address,
        phone: site.phone ?? geo.phone,
      },
    });
    updated++;

    if ((i + 1) % 20 === 0) {
      console.log(`  ${i + 1}/${campSites.length} 処理済み (更新:${updated} 失敗:${failed})`);
    }
  });

  console.log(`完了。更新: ${updated}件、失敗: ${failed}件`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
