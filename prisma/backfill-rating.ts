import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

// なっぷの各施設ページのmeta descriptionには「口コミ評価4.4（581件）」のように、
// そのページ自身の評価が埋め込まれている（本文中のJSONには関連施設カルーセル等
// 他施設のratingTotalも混在しており誤検出するため、meta descriptionから抽出する）。
// websiteフィールドがなっぷURLのままの施設について取得し、napCampRating/napCampReviewCountに
// 保存する（1回限りのバックフィル。以後は必要に応じて再実行）。

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./dev.db",
});
const prisma = new PrismaClient({ adapter });

const UA = "Mozilla/5.0 (compatible; personal-camp-app/1.0; rating-check)";
const CONCURRENCY = 5;

function extractRating(html: string): { rating: number | null; reviewCount: number | null } {
  const m = html.match(/口コミ評価([\d.]+)（(\d+)件）/);
  if (!m) return { rating: null, reviewCount: null };
  const rating = Number(m[1]);
  const reviewCount = Number(m[2]);
  return {
    rating: Number.isFinite(rating) ? rating : null,
    reviewCount: Number.isFinite(reviewCount) ? reviewCount : null,
  };
}

async function fetchRating(url: string): Promise<{ rating: number | null; reviewCount: number | null } | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (!res.ok) return null;
    const html = await res.text();
    return extractRating(html);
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
    where: { website: { contains: "nap-camp.com" } },
  });

  console.log(`対象: ${campSites.length}件`);

  let updated = 0;
  let noRating = 0;
  let failed = 0;

  await mapWithConcurrency(campSites, CONCURRENCY, async (site, i) => {
    const result = await fetchRating(site.website!);
    if (!result) {
      failed++;
    } else if (result.rating == null) {
      noRating++;
    } else {
      await prisma.campSite.update({
        where: { id: site.id },
        data: { napCampRating: result.rating, napCampReviewCount: result.reviewCount },
      });
      updated++;
    }

    if ((i + 1) % 50 === 0) {
      console.log(`  ${i + 1}/${campSites.length} 処理済み (更新:${updated} 評価なし:${noRating} 失敗:${failed})`);
    }
  });

  console.log(`完了。更新: ${updated}件、評価なし: ${noRating}件、失敗: ${failed}件`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
