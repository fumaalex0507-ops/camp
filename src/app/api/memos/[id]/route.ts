import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();

  const memo = await prisma.memo.update({
    where: { id },
    data: { body: body.body },
  });

  return NextResponse.json(memo);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  await prisma.memo.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
