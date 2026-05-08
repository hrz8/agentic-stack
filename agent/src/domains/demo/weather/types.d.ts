export type GeocodingNameResult = {
  name: string;
  admin1?: string;
  country: string;
  country_code: string;
  latitude: number;
  longitude: number;
  timezone?: string;
};

export type GeocodingZipResult = {
  'country abbreviation': string;
  'places': Array<{
    'place name': string;
    'state abbreviation': string;
    'latitude': string;
    'longitude': string;
  }>;
};

export type OpenMeteoCurrentRaw = {
  time: string;
  temperature_2m: number;
  relative_humidity_2m: number;
  apparent_temperature: number;
  weather_code: number;
  wind_speed_10m: number;
  wind_direction_10m: number;
};

export type OpenMeteoHourlyRaw = {
  time: string[];
  temperature_2m: number[];
  relative_humidity_2m: number[];
  apparent_temperature: number[];
  weather_code: number[];
  wind_speed_10m: number[];
  wind_direction_10m: number[];
};

export type OpenMeteoForecastRaw = {
  current: OpenMeteoCurrentRaw;
  hourly: OpenMeteoHourlyRaw;
};

export type GeoLocation = {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
};

export type WeatherData = {
  time: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  weatherDescription: string;
  windSpeed: number;
  windDirection: number;
};

export type WeatherForecast = {
  location: GeoLocation;
  current: WeatherData;
  hourly: WeatherData[];
};

export type Period = 'morning' | 'afternoon' | 'evening' | 'night';
