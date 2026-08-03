import { haversineKm, type LatLng } from "@/lib/toll/haversine";
import { FALLBACK_BASE_FARE_YEN, FALLBACK_YEN_PER_KM } from "@/lib/toll/constants";

// 地図上の大量のピンを高速代・ガソリン代を含めて絞り込むための概算値。
// OSRM/IC実ルート計算は行わず直線距離ベースで概算するため、精度は粗い。
// 正確な金額は詳細ページの本計算（ルート検索＋ICマスタ/フォールバック）を参照。
const STRAIGHT_LINE_TO_ROAD_FACTOR = 1.25;

export function estimateRoundTripYen(
  origin: LatLng,
  destination: LatLng,
  fuelEfficiencyKmPerL: number,
  fuelPriceYenPerL: number,
  campSitePriceYen: number
): { oneWayKm: number; totalYen: number } {
  const straightKm = haversineKm(origin, destination);
  const oneWayKm = straightKm * STRAIGHT_LINE_TO_ROAD_FACTOR;
  const roundTripKm = oneWayKm * 2;

  const fuelCost = (roundTripKm / fuelEfficiencyKmPerL) * fuelPriceYenPerL;
  const tollCostOneWay = FALLBACK_BASE_FARE_YEN + oneWayKm * FALLBACK_YEN_PER_KM;
  const tollCost = tollCostOneWay * 2;

  return {
    oneWayKm,
    totalYen: Math.round(fuelCost + tollCost + campSitePriceYen),
  };
}
