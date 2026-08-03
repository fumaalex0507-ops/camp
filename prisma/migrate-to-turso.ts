import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaLibSql } from "@prisma/adapter-libsql";

// ローカルのdev.dbに溜まった実データ（キャンプ場・IC/料金マスタ・訪問記録・メモ・
// チェックリスト・なっぷ評価等）を、そのままTursoへコピーする。
// 事前に `prisma migrate deploy` でTurso側にスキーマを作成しておくこと。

if (!process.env.TURSO_DATABASE_URL) {
  throw new Error("TURSO_DATABASE_URL が設定されていません。.envに設定してから実行してください。");
}

const localAdapter = new PrismaBetterSqlite3({ url: "file:./dev.db" });
const local = new PrismaClient({ adapter: localAdapter });

const tursoAdapter = new PrismaLibSql({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});
const turso = new PrismaClient({ adapter: tursoAdapter });

async function main() {
  console.log("Settings...");
  const settings = await local.settings.findMany();
  for (const s of settings) {
    await turso.settings.create({ data: s });
  }

  console.log("IcMaster...");
  const ics = await local.icMaster.findMany();
  if (ics.length) await turso.icMaster.createMany({ data: ics });

  console.log("TollFare...");
  const fares = await local.tollFare.findMany();
  if (fares.length) await turso.tollFare.createMany({ data: fares });

  console.log("CampSite...");
  const campSites = await local.campSite.findMany();
  const chunkSize = 200;
  for (let i = 0; i < campSites.length; i += chunkSize) {
    await turso.campSite.createMany({ data: campSites.slice(i, i + chunkSize) });
    console.log(`  ${Math.min(i + chunkSize, campSites.length)}/${campSites.length}`);
  }

  console.log("VisitLog...");
  const logs = await local.visitLog.findMany();
  if (logs.length) await turso.visitLog.createMany({ data: logs });

  console.log("Memo...");
  const memos = await local.memo.findMany();
  if (memos.length) await turso.memo.createMany({ data: memos });

  console.log("Checklist...");
  const checklists = await local.checklist.findMany();
  if (checklists.length) await turso.checklist.createMany({ data: checklists });

  console.log("ChecklistItem...");
  const items = await local.checklistItem.findMany();
  if (items.length) await turso.checklistItem.createMany({ data: items });

  console.log("完了。");
  console.log({
    settings: settings.length,
    ics: ics.length,
    fares: fares.length,
    campSites: campSites.length,
    logs: logs.length,
    memos: memos.length,
    checklists: checklists.length,
    items: items.length,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await local.$disconnect();
    await turso.$disconnect();
  });
