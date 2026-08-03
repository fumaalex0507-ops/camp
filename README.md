# 🏕️ 自分専用キャンプ場検索・管理アプリ

自宅からの移動時間・高速代・ガソリン代・天候を考慮してキャンプ場を検索・記録する、単一ユーザー向けの個人アプリ。ランニングコスト0円（無料OSS・無料APIのみ）で構成しています。

## 技術スタック

- Next.js (App Router, TypeScript) — フロント/バックエンド一体
- Prisma + SQLite（`@prisma/adapter-better-sqlite3`）— ローカルDB
- Leaflet.js + OpenStreetMap — 地図描画
- OSRM 公開デモサーバ (`router.project-osrm.org`) — ルート・距離・所要時間
- NEXCO IC間料金マスタ（`prisma/seed.ts` にモックデータ） + 距離単価フォールバック — 高速料金概算
- Open-Meteo API — 天気予報（登録不要・無料）

## セットアップ

```bash
npm install
npx prisma migrate dev   # 初回のみ: DBスキーマ作成
npx prisma db seed       # モックデータ投入（IC/料金マスタ/キャンプ場/チェックリスト）
npm run dev
```

http://localhost:3000 を開く。初回起動時は必ず「設定」画面でマイホーム（自宅住所・緯度経度）、燃費、ガソリン単価を実際の値に更新してください（seedでは仮の東京都庁付近が入っています）。

## ディレクトリ構成のポイント

- `src/lib/toll/` — 高速料金計算ロジック。`calculateToll.ts` がIC間料金マスタ（`IcMaster`/`TollFare`テーブル）を優先し、区間が無い場合は距離単価（`constants.ts`のFALLBACK_YEN_PER_KM等）でフォールバック概算します。
- `src/lib/routing/osrm.ts` — OSRM公開デモサーバへのルート検索ラッパー。将来セルフホストに切り替える場合は環境変数 `OSRM_BASE_URL` を変更するだけでOK。
- `src/lib/weather/openMeteo.ts` — Open-Meteo天気APIラッパー。
- `src/app/api/campsites/[id]/plan/route.ts` — ルート・高速代・ガソリン代・トータルコスト・天気をまとめて算出する中核API。
- `prisma/seed.ts` — IC/高速料金マスタとキャンプ場のモックデータ。**料金・座標は概算値なので、実運用前にNEXCO公式PDFで検証・修正してください。**

## 検証モード

キャンプ場詳細ページの「検証モード（計算根拠を表示）」をONにすると、どのICを経由し、マスタ料金と距離フォールバックのどちらが適用されたかを確認できます。料金精度のチューニングは主に `prisma/seed.ts` のICマスタ・料金マスタを実データに置き換えることで行います。

## 主な機能

- 検索一覧: 全キャンプ場の所要時間・高速代目安・利用IC・トータルコストを一覧比較（地図付き）
- 詳細ページ: 出発地の一時変更、IC手動上書き、高速不使用切替、休日割引、天気予報、コスト内訳
- 記録・管理: 訪問ログ、持ち物チェックリスト、キャンプ場ごとのメモ
- 設定: マイホーム位置（地図クリックで設定可）、燃費、ガソリン単価
