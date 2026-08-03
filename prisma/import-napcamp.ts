import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { TOKYO_RAW } from "./scraped/tokyo";
import { KANAGAWA_RAW } from "./scraped/kanagawa";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./dev.db",
});
const prisma = new PrismaClient({ adapter });

type RawSite = {
  name: string;
  prefecture: string;
  city?: string;
  address: string;
  lat: number;
  lng: number;
  priceFrom: number | null;
  napCampUrl: string;
  tags: string;
};

const JSON_FILES = [
  "chiba",
  "saitama",
  "ibaraki",
  "tochigi",
  "gunma",
  "yamanashi",
  "shizuoka",
  "nagano",
];

function loadJsonFile(name: string): RawSite[] {
  const filePath = path.join(__dirname, "scraped", `${name}.json`);
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

function cleanText(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function normalizeTags(tags: string): string | null {
  if (!tags) return null;
  return tags
    .split(/[、,]/)
    .map((t) => cleanText(t))
    .filter(Boolean)
    .join(",");
}

// おおよそ日本国内に収まっているかの簡易チェック（明らかな異常値を除外）
function isSaneLatLng(lat: number, lng: number): boolean {
  return lat > 24 && lat < 46 && lng > 122 && lng < 154;
}

async function main() {
  const all: RawSite[] = [
    ...TOKYO_RAW,
    ...KANAGAWA_RAW,
    ...JSON_FILES.flatMap((f) => loadJsonFile(f)),
  ];

  console.log(`読み込んだ生データ件数: ${all.length}`);

  const existingNames = new Set(
    (await prisma.campSite.findMany({ select: { name: true } })).map((s) => s.name)
  );

  const seenInBatch = new Set<string>();
  const toCreate: {
    name: string;
    prefecture: string;
    address: string;
    lat: number;
    lng: number;
    pricePerNight: number | null;
    website: string;
    tags: string | null;
  }[] = [];

  let skippedDuplicate = 0;
  let skippedBadCoords = 0;

  for (const site of all) {
    const name = cleanText(site.name);
    if (existingNames.has(name) || seenInBatch.has(name)) {
      skippedDuplicate++;
      continue;
    }
    if (!isSaneLatLng(site.lat, site.lng)) {
      skippedBadCoords++;
      continue;
    }
    seenInBatch.add(name);
    toCreate.push({
      name,
      prefecture: site.prefecture,
      address: cleanText(site.address),
      lat: site.lat,
      lng: site.lng,
      pricePerNight: site.priceFrom,
      website: site.napCampUrl,
      tags: normalizeTags(site.tags),
    });
  }

  console.log(`新規作成対象: ${toCreate.length}件（重複スキップ: ${skippedDuplicate}件、座標異常スキップ: ${skippedBadCoords}件）`);

  const CHUNK_SIZE = 200;
  let created = 0;
  for (let i = 0; i < toCreate.length; i += CHUNK_SIZE) {
    const chunk = toCreate.slice(i, i + CHUNK_SIZE);
    const result = await prisma.campSite.createMany({ data: chunk });
    created += result.count;
    console.log(`  ${created}/${toCreate.length} 件作成済み...`);
  }

  console.log(`完了。合計 ${created} 件のキャンプ場を新規登録しました。`);

  const totalCount = await prisma.campSite.count();
  console.log(`DB全体のキャンプ場件数: ${totalCount}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
