/** Titik GeoJSON standar WGS84 (SRID 4326). Urutan koordinat selalu [lng, lat]. */
export interface GeoPoint {
  type: "Point";
  coordinates: [number, number];
}

export interface LngLat {
  lng: number;
  lat: number;
}

export function toGeoPoint({ lng, lat }: LngLat): GeoPoint {
  return { type: "Point", coordinates: [roundCoord(lng), roundCoord(lat)] };
}

/** Enam desimal setara presisi kurang lebih 11 cm, cukup untuk lokasi toko. */
export function roundCoord(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export function isValidLngLat({ lng, lat }: LngLat): boolean {
  return (
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

const EARTH_RADIUS_KM = 6371.0088;

/** Jarak permukaan bumi (Haversine), setara ST_Distance pada geography untuk jarak pendek. */
export function haversineKm(a: LngLat, b: LngLat): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  if (km < 10) return `${km.toLocaleString("id-ID", { maximumFractionDigits: 1 })} km`;
  return `${Math.round(km).toLocaleString("id-ID")} km`;
}

export function formatCoordinates({ lng, lat }: LngLat): string {
  const latLabel = `${Math.abs(lat).toFixed(5)}° ${lat < 0 ? "LS" : "LU"}`;
  const lngLabel = `${Math.abs(lng).toFixed(5)}° ${lng < 0 ? "BB" : "BT"}`;
  return `${latLabel}, ${lngLabel}`;
}
