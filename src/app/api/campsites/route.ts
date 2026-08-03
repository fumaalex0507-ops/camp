import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const campSites = await prisma.campSite.findMany({
    orderBy: { name: "asc" },
  });
  return NextResponse.json(campSites);
}

export async function POST(req: NextRequest) {
  const body = await req.json();

  if (!body.name || typeof body.lat !== "number" || typeof body.lng !== "number") {
    return NextResponse.json(
      { error: "name, lat, lng は必須です" },
      { status: 400 }
    );
  }

  const campSite = await prisma.campSite.create({
    data: {
      name: body.name,
      prefecture: body.prefecture ?? null,
      address: body.address ?? null,
      lat: body.lat,
      lng: body.lng,
      pricePerNight: body.pricePerNight ?? null,
      sitePriceAutoYen: body.sitePriceAutoYen ?? null,
      sitePriceFreeYen: body.sitePriceFreeYen ?? null,
      entranceFee: body.entranceFee ?? null,
      parkingFee: body.parkingFee ?? null,
      checkInTime: body.checkInTime ?? null,
      checkOutTime: body.checkOutTime ?? null,
      dayCampPrice: body.dayCampPrice ?? null,
      dayCampHours: body.dayCampHours ?? null,
      feeNotes: body.feeNotes ?? null,
      website: body.website ?? null,
      phone: body.phone ?? null,
      description: body.description ?? null,
      tags: body.tags ?? null,
    },
  });

  return NextResponse.json(campSite, { status: 201 });
}
