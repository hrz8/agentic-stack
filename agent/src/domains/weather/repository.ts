import type { GeocodingNameResult, GeocodingZipResult, OpenMeteoForecastRaw } from './types.js';
import axios, { AxiosError } from 'axios';
import { httpClient } from '../../shared/httpClient.js';
import { WEATHER_FIELDS } from './constants.js';

const defaults = httpClient.defaults;

export const geocodingClient = axios.create({
  ...defaults,
  baseURL: 'https://geocoding-api.open-meteo.com/v1',
});

export const forecastClient = axios.create({
  ...defaults,
  baseURL: 'https://api.open-meteo.com/v1',
});

export const zipClient = axios.create({
  ...defaults,
  baseURL: 'https://api.zippopotam.us',
});

function formatAxiosError(err: unknown, context: string): Error {
  if (err instanceof AxiosError) {
    const status = err.response?.status;
    if (status) {
      return new Error(`${context}: HTTP ${status} ${err.response?.statusText}`);
    }
    if (err.code === 'ECONNABORTED') {
      return new Error(`${context}: request timed out`);
    }
    if (err.code === 'ERR_NETWORK') {
      return new Error(`${context}: network error`);
    }
    return new Error(`${context}: ${err.message}`);
  }
  return new Error(`${context}: ${err instanceof Error ? err.message : String(err)}`);
}

export async function fetchGeocodingByName(query: string): Promise<GeocodingNameResult | null> {
  try {
    const { data } = await geocodingClient.get<{ results?: GeocodingNameResult[] }>('/search', {
      params: { name: query, count: 1, language: 'en', format: 'json' },
    });
    return data.results?.[0] ?? null;
  } catch (err) {
    throw formatAxiosError(err, `Geocoding lookup failed for "${query}"`);
  }
}

export async function fetchGeocodingByZip(zip: string): Promise<GeocodingZipResult> {
  try {
    const { data } = await zipClient.get<GeocodingZipResult>(`/us/${zip.trim()}`);
    return data;
  } catch (err) {
    throw formatAxiosError(err, `Zip code lookup failed for "${zip}"`);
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
    throw formatAxiosError(err, `Forecast fetch failed for [${latitude}, ${longitude}]`);
  }
}
