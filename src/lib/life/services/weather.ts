export type WeatherSnapshot = {
  place: string;
  degrees: number;
  sky: string;
};

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const GEO_TTL_MS = 24 * 60 * 60 * 1000;
const FORECAST_TTL_MS = 30 * 60 * 1000;
const TIMEOUT_MS = 1200;
const MAX_CACHE_ENTRIES = 50;

const geoCache = new Map<string, CacheEntry<{ name: string; latitude: number; longitude: number } | null>>();
const forecastCache = new Map<string, CacheEntry<WeatherSnapshot | null>>();

function setBoundedCache<T>(cache: Map<string, CacheEntry<T>>, key: string, entry: CacheEntry<T>): void {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, entry);
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export function clearWeatherCache(): void {
  geoCache.clear();
  forecastCache.clear();
}

function classifySky(code: number): string {
  if (code < 2) return 'Сонячно';
  if (code < 4) return 'Хмарно';
  if (code < 50) return 'Туман';
  if (code >= 95) return 'Гроза';
  if (code >= 71 && code <= 77) return 'Сніг';
  return 'Опади';
}

async function fetchJson(url: string, revalidate: number): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    next: { revalidate },
  } as RequestInit);
  if (!response.ok) {
    throw new Error(`Weather upstream returned ${response.status}`);
  }
  return (await response.json()) as Record<string, unknown>;
}

export async function fetchUkraineWeather(city: string): Promise<WeatherSnapshot | null> {
  const normalized = city.trim().toLowerCase();
  if (!normalized) return null;

  const now = Date.now();
  const cachedForecast = forecastCache.get(normalized);
  if (cachedForecast && cachedForecast.expiresAt > now) {
    return cachedForecast.value;
  }

  try {
    let place: { name: string; latitude: number; longitude: number } | null = null;
    const cachedGeo = geoCache.get(normalized);
    if (cachedGeo && cachedGeo.expiresAt > now) {
      place = cachedGeo.value;
    } else {
      const geoUrl =
        'https://geocoding-api.open-meteo.com/v1/search?countryCode=UA&language=uk&count=1&name=' +
        encodeURIComponent(city.trim());
      const geo = await fetchJson(geoUrl, 86400);
      const results = Array.isArray(geo.results) ? geo.results : [];
      const first = results[0] as { name?: unknown; latitude?: unknown; longitude?: unknown } | undefined;
      if (
        first &&
        typeof first.name === 'string' &&
        Number.isFinite(Number(first.latitude)) &&
        Number.isFinite(Number(first.longitude))
      ) {
        place = {
          name: first.name,
          latitude: Number(first.latitude),
          longitude: Number(first.longitude),
        };
      }
      setBoundedCache(geoCache, normalized, { value: place, expiresAt: now + GEO_TTL_MS });
    }

    if (!place) return null;

    const forecastUrl =
      'https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code&latitude=' +
      place.latitude +
      '&longitude=' +
      place.longitude;
    const data = await fetchJson(forecastUrl, 1800);
    const current = data.current as { temperature_2m?: unknown; weather_code?: unknown } | undefined;
    const temp = Number(current?.temperature_2m);
    if (!Number.isFinite(temp)) return null;

    const code = Number(current?.weather_code ?? 0);
    const snapshot: WeatherSnapshot = {
      place: place.name,
      degrees: Math.round(temp),
      sky: classifySky(Number.isFinite(code) ? code : 0),
    };
    setBoundedCache(forecastCache, normalized, { value: snapshot, expiresAt: now + FORECAST_TTL_MS });
    return snapshot;
  } catch {
    return null;
  }
}
