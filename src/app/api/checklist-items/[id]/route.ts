import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();

  const item = await prisma.checklistItem.update({
    where: { id },
    data: { label: body.label, checked: body.checked, sortOrder: body.sortOrder },
  });

  return NextResponse.json(item);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  await prisma.checklistItem.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
