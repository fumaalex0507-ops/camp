import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

// ドラぷらで照合した結果の「このルートを登録」ボタンから呼ばれる。
// 以後このキャンプ場のプラン計算では、この値を計算結果より優先して使用する。
export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();

  const { tollYenRoundTrip, distanceKm, durationMinutes, routeLabel, fromIcName, toIcName } = body;

  if (typeof tollYenRoundTrip !== "number" || typeof distanceKm !== "number") {
    return NextResponse.json({ error: "tollYenRoundTrip, distanceKm は必須です" }, { status: 400 });
  }

  const campSite = await prisma.campSite.update({
    where: { id },
    data: {
      verifiedTollYen: tollYenRoundTrip,
      verifiedDistanceKm: distanceKm,
      verifiedDurationMinutes: durationMinutes ?? null,
      verifiedRouteLabel: routeLabel ?? null,
      verifiedFromIcName: fromIcName ?? null,
      verifiedToIcName: toIcName ?? null,
      verifiedAt: new Date(),
    },
  });

  return NextResponse.json(campSite);
}

// 登録解除（自動計算に戻す）
export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params;

  const campSite = await prisma.campSite.update({
    where: { id },
    data: {
      verifiedTollYen: null,
      verifiedDistanceKm: null,
      verifiedDurationMinutes: null,
      verifiedRouteLabel: null,
      verifiedFromIcName: null,
      verifiedToIcName: null,
      verifiedAt: null,
    },
  });

  return NextResponse.json(campSite);
}
