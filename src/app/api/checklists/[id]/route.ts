import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const checklist = await prisma.checklist.findUnique({
    where: { id },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });
  if (!checklist) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  return NextResponse.json(checklist);
}

export async function PUT(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();
  const checklist = await prisma.checklist.update({
    where: { id },
    data: { name: body.name },
  });
  return NextResponse.json(checklist);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  await prisma.checklist.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
