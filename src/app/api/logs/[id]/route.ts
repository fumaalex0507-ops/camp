import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();

  const log = await prisma.visitLog.update({
    where: { id },
    data: {
      visitDate: body.visitDate ? new Date(body.visitDate) : undefined,
      nights: body.nights,
      totalCost: body.totalCost,
      tollCost: body.tollCost,
      fuelCost: body.fuelCost,
      weatherNote: body.weatherNote,
      rating: body.rating,
      notes: body.notes,
    },
  });

  return NextResponse.json(log);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  await prisma.visitLog.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
