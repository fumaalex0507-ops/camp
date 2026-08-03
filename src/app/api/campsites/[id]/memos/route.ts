import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const memos = await prisma.memo.findMany({
    where: { campSiteId: id },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(memos);
}

export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();

  if (!body.body) {
    return NextResponse.json({ error: "body は必須です" }, { status: 400 });
  }

  const memo = await prisma.memo.create({
    data: { campSiteId: id, body: body.body },
  });

  return NextResponse.json(memo, { status: 201 });
}
