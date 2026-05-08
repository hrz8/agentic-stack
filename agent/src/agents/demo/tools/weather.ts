import type { ConvertTemperatureResult, LocationResult, WeatherForecastResult } from './weatherTypes.js';

import { tool } from '@strands-agents/sdk';
import { z } from 'zod';

import { geocode, getWeatherForecast } from '../../../domains/demo/weather/service.js';
import { AppError } from '../../../shared/errors.js';

export const getLocationTool = tool({
  name: 'get_location',
  description: 'Resolve a location query into geographic coordinates. Accepts city names (e.g. "Kuala Lumpur", "California"), US zip codes (e.g. "90210"), or any place name. Returns coordinates needed by the get_weather_forecast tool.',
  inputSchema: z.object({
    query: z.string().describe('Location to resolve — city name, state, country, or US zip code'),
  }),
  callback: async (input): Promise<LocationResult | string> => {
    try {
      const location = await geocode(input.query);
      const result: LocationResult = {
        name: location.name,
        country: location.country,
        latitude: location.latitude,
        longitude: location.longitude,
        timezone: location.timezone,
      };
      return result;
    } catch (err) {
      if (err instanceof AppError) {
        return `[${err.code}] ${err.message}`;
      }
      return `Failed to resolve location: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});

export const convertTemperatureTool = tool({
  name: 'convert_temperature',
  description: 'Convert a temperature value between Celsius and Fahrenheit.',
  inputSchema: z.object({
    value: z.number().describe('The temperature value to convert'),
    from: z.enum(['celsius', 'fahrenheit']).describe('The source unit'),
  }),
  callback: (input): ConvertTemperatureResult => {
    if (input.from === 'celsius') {
      const fahrenheit = Math.round((input.value * 9 / 5 + 32) * 100) / 100;
      const result: ConvertTemperatureResult = {
        input: input.value,
        from: input.from,
        result: fahrenheit,
        to: 'fahrenheit',
      };
      return result;
    }
    const celsius = Math.round(((input.value - 32) * 5 / 9) * 100) / 100;
    const result: ConvertTemperatureResult = {
      input: input.value,
      from: input.from,
      result: celsius,
      to: 'celsius',
    };
    return result;
  },
});

export const getWeatherForecastTool = tool({
  name: 'get_weather_forecast',
  description: 'Get the weather forecast for a resolved location. Requires latitude, longitude, and timezone from the get_location tool. Supports forecasts up to 16 days ahead. Optionally filter by date and/or time of day.',
  inputSchema: z.object({
    name: z.string().describe('Display name of the location'),
    country: z.string().describe('Country code of the location'),
    latitude: z.number().describe('Latitude of the location'),
    longitude: z.number().describe('Longitude of the location'),
    timezone: z.string().describe('Timezone of the location'),
    date: z.string().optional().describe('Date to fetch the forecast for in YYYY-MM-DD format (e.g. "2026-03-30"). Omit for today.'),
    period: z.enum(['morning', 'afternoon', 'evening', 'night']).optional().describe('Time of day to filter the forecast (morning 6-12, afternoon 12-18, evening 18-24, night 0-6). Omit for full day.'),
  }),
  callback: async (input): Promise<WeatherForecastResult | string> => {
    try {
      const { period, date, ...location } = input;
      const forecast = await getWeatherForecast(location, period, date);

      const result: WeatherForecastResult = {
        location: forecast.location.name,
        coordinates: {
          latitude: forecast.location.latitude,
          longitude: forecast.location.longitude,
        },
        current: { ...forecast.current },
        hourly: forecast.hourly.map(h => ({ ...h })),
        ...(period ? { period } : {}),
      };
      return result;
    } catch (err) {
      if (err instanceof AppError) {
        return `[${err.code}] ${err.message}`;
      }
      return `Failed to get weather: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});
