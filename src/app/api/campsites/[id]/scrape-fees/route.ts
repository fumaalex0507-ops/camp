import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { scrapeOfficialSiteFees, FeeScrapeError } from "@/lib/scraping/officialSiteFeeScraper";

type Params = { params: Promise<{ id: string }> };

// 詳細ページの「料金情報を取得」ボタンから呼ばれる。
// なっぷURLの場合はなっぷ自体の構造化データ、それ以外は公式サイトをスクレイピングし、
// まだ未入力の項目だけを埋める（手入力済みの値は上書きしない）。
export async function POST(_req: NextRequest, { params }: Params) {
  const { id } = await params;

  const campSite = await prisma.campSite.findUnique({ where: { id } });
  if (!campSite) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  if (!campSite.website) {
    return NextResponse.json({ error: "公式サイトのURLが登録されていません" }, { status: 400 });
  }

  try {
    const result = await scrapeOfficialSiteFees(campSite.website);

    const updated = await prisma.campSite.update({
      where: { id },
      data: {
        pricePerNight: campSite.pricePerNight ?? result.pricePerNight,
        sitePriceAutoYen: campSite.sitePriceAutoYen ?? result.sitePriceAutoYen,
        sitePriceFreeYen: campSite.sitePriceFreeYen ?? result.sitePriceFreeYen,
        entranceFee: campSite.entranceFee ?? result.entranceFee,
        parkingFee: campSite.parkingFee ?? result.parkingFee,
        checkInTime: campSite.checkInTime ?? result.checkInTime,
        checkOutTime: campSite.checkOutTime ?? result.checkOutTime,
        dayCampPrice: campSite.dayCampPrice ?? result.dayCampPrice,
        dayCampHours: campSite.dayCampHours ?? result.dayCampHours,
        feeNotes: campSite.feeNotes ?? result.feeNotes,
        feeScrapedAt: new Date(),
      },
    });

    return NextResponse.json(updated);
  } catch (e) {
    const message = e instanceof FeeScrapeError ? e.message : "公式サイトからの料金情報取得に失敗しました";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
