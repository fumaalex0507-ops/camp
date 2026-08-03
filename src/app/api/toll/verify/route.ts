import { NextRequest, NextResponse } from "next/server";
import { fetchDriveplazaToll, DriveplazaError } from "@/lib/toll/driveplaza";

// 検証モードの「検証」ボタンから呼ばれる。ドラぷら(NEXCO東日本)を実際に検索し、
// アプリ内計算(マスタ/距離フォールバック)との答え合わせ用データを返す。
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { fromIcName, toIcName } = body;

  if (!fromIcName || !toIcName) {
    return NextResponse.json({ error: "fromIcName, toIcName は必須です" }, { status: 400 });
  }

  try {
    const result = await fetchDriveplazaToll(fromIcName, toIcName);
    return NextResponse.json(result);
  } catch (e) {
    const message = e instanceof DriveplazaError ? e.message : "ドラぷらの検証に失敗しました";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
