import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const campSite = await prisma.campSite.findUnique({
    where: { id },
    include: { memos: { orderBy: { createdAt: "desc" } }, logs: { orderBy: { visitDate: "desc" } }, checklists: { include: { items: true } } },
  });

  if (!campSite) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json(campSite);
}

export async function PUT(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();

  const campSite = await prisma.campSite.update({
    where: { id },
    data: {
      name: body.name,
      prefecture: body.prefecture,
      address: body.address,
      lat: body.lat,
      lng: body.lng,
      pricePerNight: body.pricePerNight,
      sitePriceAutoYen: body.sitePriceAutoYen,
      sitePriceFreeYen: body.sitePriceFreeYen,
      entranceFee: body.entranceFee,
      parkingFee: body.parkingFee,
      checkInTime: body.checkInTime,
      checkOutTime: body.checkOutTime,
      dayCampPrice: body.dayCampPrice,
      dayCampHours: body.dayCampHours,
      feeNotes: body.feeNotes,
      website: body.website,
      phone: body.phone,
      description: body.description,
      tags: body.tags,
    },
  });

  return NextResponse.json(campSite);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  await prisma.campSite.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
