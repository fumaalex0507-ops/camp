import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();

  if (!body.label) {
    return NextResponse.json({ error: "label は必須です" }, { status: 400 });
  }

  const count = await prisma.checklistItem.count({ where: { checklistId: id } });

  const item = await prisma.checklistItem.create({
    data: { checklistId: id, label: body.label, sortOrder: count },
  });

  return NextResponse.json(item, { status: 201 });
}
