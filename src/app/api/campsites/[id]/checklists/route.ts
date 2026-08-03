import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const checklists = await prisma.checklist.findMany({
    where: { campSiteId: id },
    include: { items: { orderBy: { sortOrder: "asc" } } },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(checklists);
}

export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json();

  const items: string[] = Array.isArray(body.items) ? body.items : [];

  const checklist = await prisma.checklist.create({
    data: {
      campSiteId: id,
      name: body.name ?? "持ち物チェックリスト",
      items: {
        create: items.map((label, i) => ({ label, sortOrder: i })),
      },
    },
    include: { items: true },
  });

  return NextResponse.json(checklist, { status: 201 });
}
