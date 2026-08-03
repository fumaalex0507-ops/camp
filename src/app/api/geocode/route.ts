import { NextRequest, NextResponse } from "next/server";

// 無料のOpenStreetMap Nominatimジオコーダー。オンデマンド・低頻度利用のみ想定。
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

export type GeocodeResult = {
  lat: number;
  lng: number;
  displayName: string;
};

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q");
  if (!q || !q.trim()) {
    return NextResponse.json({ error: "q(住所)は必須です" }, { status: 400 });
  }

  const params = new URLSearchParams({
    q,
    format: "json",
    countrycodes: "jp",
    limit: "1",
  });

  const res = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
    headers: {
      "User-Agent": "personal-camp-app/1.0 (individual, non-commercial use)",
    },
  });

  if (!res.ok) {
    return NextResponse.json({ error: `ジオコーディングに失敗しました (status: ${res.status})` }, { status: 502 });
  }

  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) {
    return NextResponse.json({ error: `住所が見つかりませんでした: 「${q}」` }, { status: 404 });
  }

  const result: GeocodeResult = {
    lat: Number(data[0].lat),
    lng: Number(data[0].lon),
    displayName: data[0].display_name,
  };

  return NextResponse.json(result);
}
