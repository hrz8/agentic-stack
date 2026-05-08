import type { GeoLocation, OpenMeteoCurrentRaw, OpenMeteoHourlyRaw, Period, WeatherData, WeatherForecast } from './types.js';

import { AppError, ERROR_CODE, HTTP_STATUS } from '../../../shared/errors.js';
import { PERIOD_HOURS, WMO_WEATHER_CODES, ZIP_CODE_PATTERN } from './constants.js';
import {
  fetchForecast,
  fetchGeocodingByName,
  fetchGeocodingByZip,
} from './repository.js';

function describeWeatherCode(code: number): string {
  return WMO_WEATHER_CODES[code] ?? 'Unknown';
}

function mapCurrentToWeatherData(raw: OpenMeteoCurrentRaw): WeatherData {
  return {
    time: raw.time,
    temperature: raw.temperature_2m,
    apparentTemperature: raw.apparent_temperature,
    humidity: raw.relative_humidity_2m,
    weatherDescription: describeWeatherCode(raw.weather_code),
    windSpeed: raw.wind_speed_10m,
    windDirection: raw.wind_direction_10m,
  };
}

function mapHourlyToWeatherData(raw: OpenMeteoHourlyRaw): WeatherData[] {
  return raw.time.map((time, i) => ({
    time,
    temperature: raw.temperature_2m[i] ?? 0,
    apparentTemperature: raw.apparent_temperature[i] ?? 0,
    humidity: raw.relative_humidity_2m[i] ?? 0,
    weatherDescription: describeWeatherCode(raw.weather_code[i] ?? 0),
    windSpeed: raw.wind_speed_10m[i] ?? 0,
    windDirection: raw.wind_direction_10m[i] ?? 0,
  }));
}

function filterByPeriod(hourly: WeatherData[], period: Period): WeatherData[] {
  const [start, end] = PERIOD_HOURS[period];
  return hourly.filter((entry) => {
    const hour = new Date(entry.time).getHours();
    return hour >= start && hour < end;
  });
}

export async function geocode(query: string): Promise<GeoLocation> {
  if (ZIP_CODE_PATTERN.test(query.trim())) {
    try {
      const raw = await fetchGeocodingByZip(query);
      const place = raw.places?.[0];
      if (!place) {
        throw new AppError(
          ERROR_CODE.WEATHER_GEOCODING_NOT_FOUND,
          `No location found for zip code: ${query}`,
          HTTP_STATUS.NOT_FOUND,
        );
      }
      return {
        name: `${place['place name']}, ${place['state abbreviation']}`,
        country: raw['country abbreviation'],
        latitude: Number.parseFloat(place.latitude),
        longitude: Number.parseFloat(place.longitude),
        timezone: 'auto',
      };
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(
        ERROR_CODE.WEATHER_ZIP_LOOKUP_FAILED,
        err instanceof Error ? err.message : String(err),
        HTTP_STATUS.BAD_GATEWAY,
      );
    }
  }

  try {
    const result = await fetchGeocodingByName(query);
    if (!result) {
      throw new AppError(
        ERROR_CODE.WEATHER_GEOCODING_NOT_FOUND,
        `No location found for: ${query}`,
        HTTP_STATUS.NOT_FOUND,
      );
    }

    return {
      name: result.admin1
        ? `${result.name}, ${result.admin1}, ${result.country}`
        : `${result.name}, ${result.country}`,
      country: result.country_code,
      latitude: result.latitude,
      longitude: result.longitude,
      timezone: result.timezone ?? 'auto',
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(
      ERROR_CODE.WEATHER_GEOCODING_FETCH_FAILED,
      err instanceof Error ? err.message : String(err),
      HTTP_STATUS.BAD_GATEWAY,
    );
  }
}

export async function getWeatherForecast(
  location: GeoLocation,
  period?: Period,
  date?: string,
): Promise<WeatherForecast> {
  const forecastDays = date ? computeForecastDays(date) : 1;

  let raw;
  try {
    raw = await fetchForecast(location.latitude, location.longitude, location.timezone, forecastDays);
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(
      ERROR_CODE.WEATHER_FORECAST_FETCH_FAILED,
      err instanceof Error ? err.message : String(err),
      HTTP_STATUS.BAD_GATEWAY,
    );
  }

  const current = mapCurrentToWeatherData(raw.current);
  let hourly = mapHourlyToWeatherData(raw.hourly);

  if (date) {
    hourly = hourly.filter(entry => entry.time.startsWith(date));
  }

  if (period) {
    hourly = filterByPeriod(hourly, period);
  }

  return { location, current, hourly };
}

function computeForecastDays(date: string): number {
  const target = new Date(`${date}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffMs = target.getTime() - today.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(1, Math.min(diffDays + 1, 16));
}
