import type { LatLng } from "@/lib/toll/haversine";

// 無料のOSRM公開デモサーバ。個人の低頻度利用を想定。
// 将来的に利用量が増える場合はセルフホストのOSRMに切り替え、
// OSRM_BASE_URL環境変数を差し替えるだけで移行できるようにしている。
const OSRM_BASE_URL = process.env.OSRM_BASE_URL ?? "https://router.project-osrm.org";

export type RouteResult = {
  distanceKm: number;
  durationMinutes: number;
  /** [lat, lng] の配列。Leafletでそのまま描画できる形式 */
  geometry: [number, number][];
  /** geometryの隣接点間ごとの距離(m)。長さは geometry.length - 1 */
  segmentDistancesM: number[];
  /** geometryの隣接点間ごとの所要時間(秒)。長さは geometry.length - 1 */
  segmentDurationsS: number[];
};

export class OsrmError extends Error {}

export async function fetchRoute(
  origin: LatLng,
  destination: LatLng
): Promise<RouteResult> {
  const coords = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
  const url = `${OSRM_BASE_URL}/route/v1/driving/${coords}?overview=full&geometries=geojson&annotations=distance,duration`;

  const res = await fetch(url, { next: { revalidate: 0 } });
  if (!res.ok) {
    throw new OsrmError(`OSRMリクエストに失敗しました (status: ${res.status})`);
  }

  const data = await res.json();
  if (data.code !== "Ok" || !data.routes?.length) {
    throw new OsrmError(`OSRMがルートを返しませんでした (code: ${data.code})`);
  }

  const route = data.routes[0];
  const geometry: [number, number][] = route.geometry.coordinates.map(
    ([lng, lat]: [number, number]) => [lat, lng]
  );
  const annotation = route.legs?.[0]?.annotation;

  return {
    distanceKm: route.distance / 1000,
    durationMinutes: route.duration / 60,
    geometry,
    segmentDistancesM: annotation?.distance ?? [],
    segmentDurationsS: annotation?.duration ?? [],
  };
}

// geometry上のindex地点までの累積距離(km)・累積所要時間(分)を計算する
export function cumulativeAt(
  route: Pick<RouteResult, "segmentDistancesM" | "segmentDurationsS">,
  index: number
): { distanceKm: number; durationMinutes: number } {
  const end = Math.max(0, Math.min(index, route.segmentDistancesM.length));
  let distanceM = 0;
  let durationS = 0;
  for (let i = 0; i < end; i++) {
    distanceM += route.segmentDistancesM[i] ?? 0;
    durationS += route.segmentDurationsS[i] ?? 0;
  }
  return { distanceKm: distanceM / 1000, durationMinutes: durationS / 60 };
}
