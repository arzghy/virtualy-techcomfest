import type { LngLat } from "./spatial";

export interface GeocodeResult extends LngLat {
  label: string;
}

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

function shortenAddress(parts: Array<string | undefined>): string {
  return parts.filter((part): part is string => Boolean(part && part.trim())).join(", ");
}

/**
 * Reverse geocoding: Mapbox Geocoding bila token tersedia, OpenStreetMap Nominatim
 * sebagai cadangan agar pengujian lokal tetap berjalan tanpa token.
 */
export async function reverseGeocode({ lng, lat }: LngLat, signal?: AbortSignal): Promise<string | null> {
  try {
    if (MAPBOX_TOKEN) {
      const url = `https://api.mapbox.com/search/geocode/v6/reverse?longitude=${lng}&latitude=${lat}&language=id&limit=1&access_token=${MAPBOX_TOKEN}`;
      const response = await fetch(url, { signal });
      if (!response.ok) return null;
      const data = (await response.json()) as { features?: Array<{ properties?: { full_address?: string } }> };
      return data.features?.[0]?.properties?.full_address ?? null;
    }

    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=id&zoom=18`;
    const response = await fetch(url, { signal });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      display_name?: string;
      address?: Record<string, string | undefined>;
    };
    const address = data.address;
    if (address) {
      const label = shortenAddress([
        address.road ? `${address.road}${address.house_number ? ` ${address.house_number}` : ""}` : undefined,
        address.suburb ?? address.village ?? address.neighbourhood,
        address.city ?? address.town ?? address.county,
        address.state,
      ]);
      if (label) return label;
    }
    return data.display_name ?? null;
  } catch {
    return null;
  }
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<GeocodeResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];
  try {
    if (MAPBOX_TOKEN) {
      const url = `https://api.mapbox.com/search/geocode/v6/forward?q=${encodeURIComponent(trimmed)}&country=id&language=id&limit=5&access_token=${MAPBOX_TOKEN}`;
      const response = await fetch(url, { signal });
      if (!response.ok) return [];
      const data = (await response.json()) as {
        features?: Array<{ geometry: { coordinates: [number, number] }; properties?: { full_address?: string; name?: string } }>;
      };
      return (data.features ?? []).map((feature) => ({
        lng: feature.geometry.coordinates[0],
        lat: feature.geometry.coordinates[1],
        label: feature.properties?.full_address ?? feature.properties?.name ?? trimmed,
      }));
    }

    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(trimmed)}&countrycodes=id&accept-language=id&limit=5`;
    const response = await fetch(url, { signal });
    if (!response.ok) return [];
    const data = (await response.json()) as Array<{ lat: string; lon: string; display_name: string }>;
    return data.map((item) => ({
      lng: Number(item.lon),
      lat: Number(item.lat),
      label: item.display_name,
    }));
  } catch {
    return [];
  }
}
