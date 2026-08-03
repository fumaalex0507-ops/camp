export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_KM = 6371;

// 2点間の直線距離（km）を返す
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = degToRad(b.lat - a.lat);
  const dLng = degToRad(b.lng - a.lng);
  const lat1 = degToRad(a.lat);
  const lat2 = degToRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}
