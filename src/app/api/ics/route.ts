import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// IC手動上書きのドロップダウン候補などに使う一覧取得API
export async function GET() {
  const ics = await prisma.icMaster.findMany({ orderBy: { routeName: "asc" } });
  return NextResponse.json(ics);
}
