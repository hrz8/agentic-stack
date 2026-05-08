import type { GeocodingNameResult, GeocodingZipResult, OpenMeteoForecastRaw } from './types.js';

import { getAgentConfig } from '../../../shared/config/index.js';
import { createApiClient, formatAxiosError } from '../../../shared/httpClient/httpClient.js';
import { WEATHER_FIELDS } from './constants.js';

const weatherConfig = getAgentConfig('demo/weather');

const geocodingClient = createApiClient({
  baseURL: weatherConfig.WEATHER_GEOCODING_BASE_URL,
});

const forecastClient = createApiClient({
  baseURL: weatherConfig.WEATHER_FORECAST_BASE_URL,
});

const zipClient = createApiClient({
  baseURL: weatherConfig.WEATHER_ZIP_BASE_URL,
});

export async function fetchGeocodingByName(query: string): Promise<GeocodingNameResult | null> {
  try {
    const { data } = await geocodingClient.get<{ results?: GeocodingNameResult[] }>('/search', {
      params: { name: query, count: 1, language: 'en', format: 'json' },
    });
    return data.results?.[0] ?? null;
  } catch (err) {
    throw new Error(formatAxiosError(err, `Geocoding lookup failed for "${query}"`));
  }
}

export async function fetchGeocodingByZip(zip: string): Promise<GeocodingZipResult> {
  try {
    const { data } = await zipClient.get<GeocodingZipResult>(`/us/${zip.trim()}`);
    return data;
  } catch (err) {
    throw new Error(formatAxiosError(err, `Zip code lookup failed for "${zip}"`));
  }
}

export async function fetchForecast(
  latitude: number,
  longitude: number,
  timezone: string,
  forecastDays = 1,
): Promise<OpenMeteoForecastRaw> {
  try {
    const { data } = await forecastClient.get<OpenMeteoForecastRaw>('/forecast', {
      params: {
        latitude,
        longitude,
        current: WEATHER_FIELDS,
        hourly: WEATHER_FIELDS,
        timezone,
        forecast_days: forecastDays,
      },
    });
    return data;
  } catch (err) {
    throw new Error(formatAxiosError(err, `Forecast fetch failed for [${latitude}, ${longitude}]`));
  }
}
