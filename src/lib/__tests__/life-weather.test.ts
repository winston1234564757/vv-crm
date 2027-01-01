import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearWeatherCache, fetchUkraineWeather } from '@/lib/life/services/weather';

describe('fetchUkraineWeather (cached weather service)', () => {
  afterEach(() => {
    clearWeatherCache();
    vi.restoreAllMocks();
  });

  it('caches geocoding and forecast for repeated calls within TTL', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ results: [{ name: 'Київ', latitude: 50.45, longitude: 30.52 }] }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ current: { temperature_2m: 4.6, weather_code: 1 } }), {
          status: 200,
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const first = await fetchUkraineWeather('Київ');
    const second = await fetchUkraineWeather('  київ  ');

    expect(first).toEqual({ place: 'Київ', degrees: 5, sky: 'Сонячно' });
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns null gracefully when city is empty or external API fails', async () => {
    expect(await fetchUkraineWeather('   ')).toBeNull();

    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new Error('timeout'));
    vi.stubGlobal('fetch', fetchMock);
    expect(await fetchUkraineWeather('Львів')).toBeNull();
  });
});
