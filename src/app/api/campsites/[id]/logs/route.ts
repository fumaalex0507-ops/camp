import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const logs = await prisma.visitLog.findMany({
    where: { campSiteId: id },
    orderBy: { visitDate: "desc" },
  });
  return NextResponse.json(logs);
}

export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();

  if (!body.visitDate) {
    return NextResponse.json({ error: "visitDate は必須です" }, { status: 400 });
  }

  const log = await prisma.visitLog.create({
    data: {
      campSiteId: id,
      visitDate: new Date(body.visitDate),
      nights: body.nights ?? 1,
      totalCost: body.totalCost ?? null,
      tollCost: body.tollCost ?? null,
      fuelCost: body.fuelCost ?? null,
      weatherNote: body.weatherNote ?? null,
      rating: body.rating ?? null,
      notes: body.notes ?? null,
    },
  });

  return NextResponse.json(log, { status: 201 });
}
