import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// 単一ユーザー想定なので設定レコードは常に1件のみ扱う
async function getOrCreateSettings() {
  const existing = await prisma.settings.findFirst();
  if (existing) return existing;
  return prisma.settings.create({
    data: {
      homeName: "マイホーム",
      homeAddress: "",
      homeLat: 35.681236,
      homeLng: 139.767125,
      fuelEfficiency: 15,
      fuelPrice: 170,
    },
  });
}

export async function GET() {
  const settings = await getOrCreateSettings();
  return NextResponse.json(settings);
}

export async function PUT(req: NextRequest) {
  const body = await req.json();
  const current = await getOrCreateSettings();

  const updated = await prisma.settings.update({
    where: { id: current.id },
    data: {
      homeName: body.homeName ?? current.homeName,
      homeAddress: body.homeAddress ?? current.homeAddress,
      homeLat: body.homeLat ?? current.homeLat,
      homeLng: body.homeLng ?? current.homeLng,
      fuelEfficiency: body.fuelEfficiency ?? current.fuelEfficiency,
      fuelPrice: body.fuelPrice ?? current.fuelPrice,
    },
  });

  return NextResponse.json(updated);
}
