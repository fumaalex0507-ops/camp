import { NextRequest, NextResponse } from "next/server";
import { fetchWeathernewsWeather, WeathernewsError } from "@/lib/weather/weathernewsScrape";

// 「天気を確認」ボタン押下時のみ呼ばれる。ウェザーニュースを実際に検索・取得する。
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { address } = body;

  if (!address || typeof address !== "string" || !address.trim()) {
    return NextResponse.json({ error: "address は必須です" }, { status: 400 });
  }

  try {
    const result = await fetchWeathernewsWeather(address);
    return NextResponse.json(result);
  } catch (e) {
    const message = e instanceof WeathernewsError ? e.message : "ウェザーニュースの取得に失敗しました";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
