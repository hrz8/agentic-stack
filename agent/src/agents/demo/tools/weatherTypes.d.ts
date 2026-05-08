import type { Period, WeatherData } from '../domains/weather/types.js';

/** Result shape returned by get_location tool */
export type LocationResult = {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
};

/** Result shape returned by convert_temperature tool */
export type ConvertTemperatureResult = {
  input: number;
  from: 'celsius' | 'fahrenheit';
  result: number;
  to: 'celsius' | 'fahrenheit';
};

/** Result shape returned by get_weather_forecast tool */
export type WeatherForecastResult = {
  location: string;
  coordinates: { latitude: number; longitude: number };
  current: WeatherData;
  hourly: WeatherData[];
  period?: Period;
};
