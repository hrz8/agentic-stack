import { z } from 'zod';

import { AGENT_ID } from '../../../shared/config/common.js';

const demoWeatherSchema = z.object({
  WEATHER_GEOCODING_BASE_URL: z.url().default('https://geocoding-api.open-meteo.com/v1'),
  WEATHER_FORECAST_BASE_URL: z.url().default('https://api.open-meteo.com/v1'),
  WEATHER_ZIP_BASE_URL: z.url().default('https://api.zippopotam.us'),
});

export type DemoWeatherConfig = z.infer<typeof demoWeatherSchema>;

export const demoWeatherConfig: DemoWeatherConfig | null = AGENT_ID === 'demo/weather'
  ? Object.freeze(demoWeatherSchema.parse(process.env))
  : null;
