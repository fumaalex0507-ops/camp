import "dotenv/config";
import { createClient } from "@libsql/client";
import { readFileSync, readdirSync } from "fs";
import { join } from "path";

// Prisma CLIの `migrate deploy` は libsql:// スキームのURLを受け付けないため
// （schema engineがSQLiteをfile:のみ前提としている）、マイグレーションSQLを
// @libsql/client経由で直接Tursoに適用する。

if (!process.env.TURSO_DATABASE_URL) {
  throw new Error("TURSO_DATABASE_URL が設定されていません。");
}

const client = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

async function main() {
  const migrationsDir = join(__dirname, "migrations");
  const folders = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  for (const folder of folders) {
    const sqlPath = join(migrationsDir, folder, "migration.sql");
    const sql = readFileSync(sqlPath, "utf-8");
    console.log(`適用中: ${folder}`);

    const statements = sql
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const stmt of statements) {
      await client.execute(stmt);
    }
  }

  console.log("完了。");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => {
    client.close();
  });
