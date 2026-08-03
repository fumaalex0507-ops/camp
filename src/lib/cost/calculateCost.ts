export function calculateFuelCostYen(
  oneWayDistanceKm: number,
  fuelEfficiencyKmPerL: number,
  fuelPriceYenPerL: number
): number {
  const roundTripKm = oneWayDistanceKm * 2;
  const litersUsed = roundTripKm / fuelEfficiencyKmPerL;
  return Math.round(litersUsed * fuelPriceYenPerL);
}

export function calculateTotalCostYen(parts: {
  campSitePriceYen: number;
  tollYen: number; // 片道分。往復は呼び出し側で2倍して渡す
  fuelCostYen: number; // 往復分（calculateFuelCostYenの戻り値をそのまま使う）
}): number {
  return Math.round(
    parts.campSitePriceYen + parts.tollYen + parts.fuelCostYen
  );
}
