import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fetchRoute, cumulativeAt, OsrmError } from "@/lib/routing/osrm";
import { calculateToll } from "@/lib/toll/calculateToll";
import { calculateFuelCostYen, calculateTotalCostYen } from "@/lib/cost/calculateCost";
import type { VerifiedRouteInfo } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

// 出発地〜キャンプ場のルート・高速代・ガソリン代・天気をまとめて算出する
// 検索一覧のサマリー表示、詳細画面のコスト試算の両方で利用する中核API
export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const campSite = await prisma.campSite.findUnique({ where: { id } });
  if (!campSite) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const settings = await prisma.settings.findFirst();
  if (!settings) {
    return NextResponse.json(
      { error: "自宅設定(マイホーム)が未設定です。先に設定画面から登録してください。" },
      { status: 400 }
    );
  }

  const origin = body.origin ?? { lat: settings.homeLat, lng: settings.homeLng };
  const useHighway = body.useHighway ?? true;
  const useHolidayDiscount = body.useHolidayDiscount ?? false;
  const destination = { lat: campSite.lat, lng: campSite.lng };

  let route;
  try {
    route = await fetchRoute(origin, destination);
  } catch (e) {
    const message = e instanceof OsrmError ? e.message : "ルート検索に失敗しました";
    return NextResponse.json({ error: message }, { status: 502 });
  }

  const toll = await calculateToll({
    origin,
    destination,
    useHighway,
    useHolidayDiscount,
    manualFromIcId: body.manualFromIcId,
    manualToIcId: body.manualToIcId,
    routeDistanceKm: route.distanceKm,
    routeGeometry: route.geometry,
  });

  let fuelCostYen = calculateFuelCostYen(
    route.distanceKm,
    settings.fuelEfficiency,
    settings.fuelPrice
  );

  // 高速代は往復分（tollは片道の算出結果なので2倍する）
  let totalCostYen = calculateTotalCostYen({
    campSitePriceYen: campSite.pricePerNight ?? 0,
    tollYen: toll.tollYen * 2,
    fuelCostYen,
  });

  // ドラぷらで検証・登録済みのルートがあり、出発地/IC/高速利用がデフォルト設定のままなら、
  // 計算結果より登録済みの実データを優先する
  let verified: VerifiedRouteInfo | null = null;
  const isDefaultRequest = !body.origin && !body.manualFromIcId && !body.manualToIcId && useHighway;
  if (
    isDefaultRequest &&
    campSite.verifiedTollYen != null &&
    campSite.verifiedDistanceKm != null &&
    campSite.verifiedAt != null
  ) {
    verified = {
      tollYenRoundTrip: campSite.verifiedTollYen,
      distanceKm: campSite.verifiedDistanceKm,
      durationMinutes: campSite.verifiedDurationMinutes,
      routeLabel: campSite.verifiedRouteLabel ?? "",
      fromIcName: campSite.verifiedFromIcName ?? "",
      toIcName: campSite.verifiedToIcName ?? "",
      verifiedAt: campSite.verifiedAt.toISOString(),
    };

    // 登録済みの高速代・距離・時間はIC間(高速区間)のみの値なので、
    // 出発地→入口IC、出口IC→目的地の一般道区間はOSRMの実ルート計算値をそのまま使い、
    // 高速区間だけを検証済みの値に差し替えて合算する（片道の合計が正しくなるように）。
    const entryIndex = toll.fromIc?.routeIndex;
    const exitIndex = toll.toIc?.routeIndex;

    if (entryIndex != null && exitIndex != null && exitIndex >= entryIndex) {
      const beforeHighway = cumulativeAt(route, entryIndex);
      const afterHighwayStart = cumulativeAt(route, exitIndex);
      const localBeforeKm = beforeHighway.distanceKm;
      const localBeforeMin = beforeHighway.durationMinutes;
      const localAfterKm = route.distanceKm - afterHighwayStart.distanceKm;
      const localAfterMin = route.durationMinutes - afterHighwayStart.durationMinutes;
      const originalHighwayMin = afterHighwayStart.durationMinutes - beforeHighway.durationMinutes;

      route.distanceKm = localBeforeKm + verified.distanceKm + localAfterKm;
      route.durationMinutes =
        localBeforeMin + (verified.durationMinutes ?? originalHighwayMin) + localAfterMin;
    } else {
      // ルート上のIC位置が特定できない場合のみ、やむを得ず全区間を登録値で置き換える
      route.distanceKm = verified.distanceKm;
      if (verified.durationMinutes != null) route.durationMinutes = verified.durationMinutes;
    }

    toll.tollYen = verified.tollYenRoundTrip / 2;
    toll.basis = `【検証済みルートを使用中】ドラぷらで検証し登録した${verified.routeLabel}（${verified.fromIcName} → ${verified.toIcName}、ETC料金往復${verified.tollYenRoundTrip.toLocaleString(
      "ja-JP"
    )}円）を採用。登録日時: ${new Date(verified.verifiedAt).toLocaleString("ja-JP")}`;

    fuelCostYen = calculateFuelCostYen(route.distanceKm, settings.fuelEfficiency, settings.fuelPrice);
    totalCostYen = calculateTotalCostYen({
      campSitePriceYen: campSite.pricePerNight ?? 0,
      tollYen: toll.tollYen * 2,
      fuelCostYen,
    });
  }

  const { segmentDistancesM, segmentDurationsS, ...routeForResponse } = route;
  void segmentDistancesM;
  void segmentDurationsS;

  return NextResponse.json({
    campSiteId: campSite.id,
    origin,
    route: routeForResponse,
    toll,
    fuelCostYen,
    totalCostYen,
    calculatedAt: new Date().toISOString(),
    verified,
  });
}
