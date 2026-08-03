import { prisma } from "@/lib/prisma";
import { haversineKm, type LatLng } from "@/lib/toll/haversine";
import {
  FALLBACK_BASE_FARE_YEN,
  FALLBACK_YEN_PER_KM,
  HOLIDAY_DISCOUNT_RATE,
  MAX_IC_SEARCH_RADIUS_KM,
  ROUTE_IC_MATCH_THRESHOLD_KM,
} from "@/lib/toll/constants";

export type TollIcInfo = {
  id: string;
  name: string;
  routeName: string;
  distanceFromPointKm: number;
  /** ルート形状(geometry)上でこのICに最も近い地点のインデックス。実ルート判定できた場合のみ設定 */
  routeIndex?: number;
};

export type TollCalcSource =
  | "master" // NEXCOマスタに区間が存在し、そのまま採用
  | "fallback-distance" // マスタに区間がなく、距離単価で概算
  | "no-highway" // ユーザーが高速不使用を選択
  | "no-ic-found"; // 近隣にICが見つからない

export type TollCalcResult = {
  tollYen: number;
  useHighway: boolean;
  fromIc: TollIcInfo | null;
  toIc: TollIcInfo | null;
  source: TollCalcSource;
  basis: string; // 検証モード用: 計算根拠の説明文
};

export type TollCalcOptions = {
  origin: LatLng;
  destination: LatLng;
  useHighway?: boolean;
  useHolidayDiscount?: boolean;
  /** 手動でICを指定して上書きする場合に使用 */
  manualFromIcId?: string;
  manualToIcId?: string;
  /** OSRM等から得た実走行距離(km)。フォールバック概算の精度向上に使う */
  routeDistanceKm?: number;
  /** OSRMの実ルート形状([lat,lng]の配列)。ルート沿いのIC自動判定に使う */
  routeGeometry?: [number, number][];
};

type IcRow = { id: string; name: string; routeName: string; lat: number; lng: number };

export async function calculateToll(
  options: TollCalcOptions
): Promise<TollCalcResult> {
  const {
    origin,
    destination,
    useHighway = true,
    useHolidayDiscount = false,
    manualFromIcId,
    manualToIcId,
    routeDistanceKm,
    routeGeometry,
  } = options;

  if (!useHighway) {
    return {
      tollYen: 0,
      useHighway: false,
      fromIc: null,
      toIc: null,
      source: "no-highway",
      basis: "「高速不使用」が選択されているため、高速代は0円として計算しています。",
    };
  }

  const allIcs = await prisma.icMaster.findMany();

  const { entryIc, exitIc, icSelectionNote, entryRouteIndex, exitRouteIndex } = selectIcs({
    allIcs,
    origin,
    destination,
    manualFromIcId,
    manualToIcId,
    routeGeometry,
  });

  if (!entryIc || !exitIc) {
    return {
      tollYen: 0,
      useHighway: true,
      fromIc: null,
      toIc: null,
      source: "no-ic-found",
      basis: `出発地または目的地から半径${MAX_IC_SEARCH_RADIUS_KM}km以内、およびルート沿い${ROUTE_IC_MATCH_THRESHOLD_KM}km以内にICマスタのデータが見つかりませんでした。手動でICを指定するか、マスタにICを追加してください。`,
    };
  }

  const fromIcInfo: TollIcInfo = {
    id: entryIc.id,
    name: entryIc.name,
    routeName: entryIc.routeName,
    distanceFromPointKm: round1(haversineKm(origin, entryIc)),
    routeIndex: entryRouteIndex,
  };
  const toIcInfo: TollIcInfo = {
    id: exitIc.id,
    name: exitIc.name,
    routeName: exitIc.routeName,
    distanceFromPointKm: round1(haversineKm(destination, exitIc)),
    routeIndex: exitRouteIndex,
  };

  const fare =
    (await prisma.tollFare.findUnique({
      where: { fromIcId_toIcId: { fromIcId: entryIc.id, toIcId: exitIc.id } },
    })) ??
    (await prisma.tollFare.findUnique({
      where: { fromIcId_toIcId: { fromIcId: exitIc.id, toIcId: entryIc.id } },
    }));

  if (fare) {
    const baseYen =
      useHolidayDiscount && fare.holidayFare != null
        ? fare.holidayFare
        : fare.normalFare;
    return {
      tollYen: baseYen,
      useHighway: true,
      fromIc: fromIcInfo,
      toIc: toIcInfo,
      source: "master",
      basis: `${icSelectionNote}IC間料金マスタ「${entryIc.name} → ${exitIc.name}」(出所: ${fare.source}) を適用。${
        useHolidayDiscount && fare.holidayFare != null
          ? `休日割引料金 ${fare.holidayFare}円を採用。`
          : `通常料金 ${fare.normalFare}円を採用。`
      }`,
    };
  }

  // フォールバック: マスタに区間がない場合は距離単価で概算する
  const distanceKm = routeDistanceKm ?? haversineKm(entryIc, exitIc);
  const rawYen = FALLBACK_BASE_FARE_YEN + distanceKm * FALLBACK_YEN_PER_KM;
  const discountedYen = useHolidayDiscount
    ? rawYen * (1 - HOLIDAY_DISCOUNT_RATE)
    : rawYen;
  const tollYen = Math.round(discountedYen / 50) * 50;

  return {
    tollYen,
    useHighway: true,
    fromIc: fromIcInfo,
    toIc: toIcInfo,
    source: "fallback-distance",
    basis: `${icSelectionNote}「${entryIc.name} → ${exitIc.name}」間はマスタに該当区間がないため、距離単価計算で概算しました（距離${round1(
      distanceKm
    )}km × ${FALLBACK_YEN_PER_KM}円/km + 基本料金${FALLBACK_BASE_FARE_YEN}円${
      useHolidayDiscount ? `、休日割引${HOLIDAY_DISCOUNT_RATE * 100}%適用` : ""
    }）。実際の料金と異なる場合があります。`,
  };
}

// 出発地/目的地に手動指定がなければ、まずOSRMの実ルート形状に沿ってICを探す。
// 見つからない場合のみ、出発地・目的地からの直線距離が最も近いICにフォールバックする
// （このフォールバックは高速を使わない実ルート等で不正確なICを示す原因になり得るため、あくまで最終手段）。
function selectIcs({
  allIcs,
  origin,
  destination,
  manualFromIcId,
  manualToIcId,
  routeGeometry,
}: {
  allIcs: IcRow[];
  origin: LatLng;
  destination: LatLng;
  manualFromIcId?: string;
  manualToIcId?: string;
  routeGeometry?: [number, number][];
}): {
  entryIc: IcRow | undefined;
  exitIc: IcRow | undefined;
  icSelectionNote: string;
  entryRouteIndex: number | undefined;
  exitRouteIndex: number | undefined;
} {
  let entryIc = manualFromIcId ? allIcs.find((ic) => ic.id === manualFromIcId) : undefined;
  let exitIc = manualToIcId ? allIcs.find((ic) => ic.id === manualToIcId) : undefined;
  let entryRouteIndex: number | undefined;
  let exitRouteIndex: number | undefined;

  let icSelectionNote = "";
  const needsAutoEntry = !entryIc;
  const needsAutoExit = !exitIc;

  if ((needsAutoEntry || needsAutoExit) && routeGeometry && routeGeometry.length > 1) {
    const matches = icsAlongRoute(routeGeometry, allIcs, ROUTE_IC_MATCH_THRESHOLD_KM);
    if (matches.length >= 2) {
      // ルート沿いの候補ICの中から、出発地に最も近いものを入口、目的地に最も近いものを
      // 出口として選ぶ（ルート上での通過順の早さではなく、実際の乗り降りICとしての
      // 妥当性を優先する）。ただし進行方向が逆転してしまう場合（出発地に近いICが
      // ルート上で出口候補より後ろにある等）は、従来通りルート通過順での判定にフォールバックする。
      const byOriginDist = [...matches].sort((a, b) => haversineKm(origin, a.ic) - haversineKm(origin, b.ic));
      const byDestDist = [...matches].sort((a, b) => haversineKm(destination, a.ic) - haversineKm(destination, b.ic));
      const nearestToOrigin = byOriginDist[0];
      const nearestToDest = byDestDist[0];

      if (nearestToOrigin.routeIndex < nearestToDest.routeIndex) {
        if (needsAutoEntry) {
          entryIc = nearestToOrigin.ic;
          entryRouteIndex = nearestToOrigin.routeIndex;
        }
        if (needsAutoExit) {
          exitIc = nearestToDest.ic;
          exitRouteIndex = nearestToDest.routeIndex;
        }
        icSelectionNote = "実ルート沿いの候補ICのうち、出発地・目的地に最も近いものを自動判定。";
      } else {
        if (needsAutoEntry) {
          entryIc = matches[0].ic;
          entryRouteIndex = matches[0].routeIndex;
        }
        if (needsAutoExit) {
          exitIc = matches[matches.length - 1].ic;
          exitRouteIndex = matches[matches.length - 1].routeIndex;
        }
        icSelectionNote = "出発地・目的地に近いICの通過順が前後したため、実ルート沿いの通過順から自動判定。";
      }
    } else if (matches.length === 1) {
      if (needsAutoEntry) {
        entryIc = matches[0].ic;
        entryRouteIndex = matches[0].routeIndex;
      }
      if (needsAutoExit) {
        exitIc = matches[0].ic;
        exitRouteIndex = matches[0].routeIndex;
      }
      icSelectionNote = "実ルート沿いで検出できたICが1件のみのため、同一ICを入口・出口としています。";
    }
  }

  if (needsAutoEntry && !entryIc) {
    entryIc = nearestIc(origin, allIcs);
    icSelectionNote = "ルート沿いにICが見つからなかったため、出発地からの直線距離が最も近いICを使用（実際に通過するICと異なる場合があります）。";
  }
  if (needsAutoExit && !exitIc) {
    exitIc = nearestIc(destination, allIcs);
    if (!icSelectionNote) {
      icSelectionNote = "ルート沿いにICが見つからなかったため、目的地からの直線距離が最も近いICを使用（実際に通過するICと異なる場合があります）。";
    }
  }

  return { entryIc, exitIc, icSelectionNote, entryRouteIndex, exitRouteIndex };
}

// ICマスタの各ICについて、ルート形状(OSRMのgeometry)上で最も近い地点までの距離を求め、
// 閾値以内のものだけをルート上の通過順（出発地側→目的地側）に並べて返す
function icsAlongRoute(
  geometry: [number, number][],
  ics: IcRow[],
  thresholdKm: number
): { ic: IcRow; routeIndex: number; distanceKm: number }[] {
  const matches: { ic: IcRow; routeIndex: number; distanceKm: number }[] = [];

  for (const ic of ics) {
    let minDist = Infinity;
    let minIndex = -1;
    for (let i = 0; i < geometry.length; i++) {
      const [lat, lng] = geometry[i];
      const d = haversineKm(ic, { lat, lng });
      if (d < minDist) {
        minDist = d;
        minIndex = i;
      }
    }
    if (minDist <= thresholdKm) {
      matches.push({ ic, routeIndex: minIndex, distanceKm: minDist });
    }
  }

  matches.sort((a, b) => a.routeIndex - b.routeIndex);
  return matches;
}

function nearestIc<T extends LatLng>(
  point: LatLng,
  ics: T[]
): T | undefined {
  let best: T | undefined;
  let bestDist = Infinity;
  for (const ic of ics) {
    const d = haversineKm(point, ic);
    if (d < bestDist) {
      bestDist = d;
      best = ic;
    }
  }
  return bestDist <= MAX_IC_SEARCH_RADIUS_KM ? best : undefined;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
