export interface WeatherEntry {
  time: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  weatherDescription: string;
  windSpeed: number;
  windDirection: number;
}

export interface WeatherForecastData {
  location: string;
  coordinates: { latitude: number; longitude: number };
  current: WeatherEntry;
  hourly: WeatherEntry[];
  period?: string;
}

const conditionIcons: Record<string, string> = {
  'Clear sky': '☀️',
  'Mainly clear': '🌤️',
  'Partly cloudy': '⛅',
  'Overcast': '☁️',
  'Foggy': '🌫️',
  'Depositing rime fog': '🌫️',
  'Light drizzle': '🌦️',
  'Moderate drizzle': '🌦️',
  'Dense drizzle': '🌧️',
  'Slight rain': '🌦️',
  'Moderate rain': '🌧️',
  'Heavy rain': '🌧️',
  'Slight snowfall': '🌨️',
  'Moderate snowfall': '🌨️',
  'Heavy snowfall': '❄️',
  'Thunderstorm': '⛈️',
};

const periodLabels: Record<string, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  night: 'Night',
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function windDirectionLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8]!;
}

export function WeatherCard({ data }: { data: WeatherForecastData }) {
  const { current, hourly, location, period } = data;
  const icon = conditionIcons[current.weatherDescription] ?? '🌤️';
  const periodLabel = period ? periodLabels[period] : null;

  return (
    <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-blue-50 to-sky-100 p-4 shadow-sm max-w-sm">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium text-gray-600">{location}</h3>
          <p className="text-3xl font-bold text-gray-900">
            {Math.round(current.temperature)}°C
          </p>
        </div>
        <span className="text-4xl">{icon}</span>
      </div>

      {/* Current details */}
      <div className="mt-2 text-xs text-gray-500 space-y-0.5">
        <p className="capitalize">{current.weatherDescription}</p>
        <div className="flex gap-3">
          <span>Feels like {Math.round(current.apparentTemperature)}°C</span>
          <span>Humidity: {current.humidity}%</span>
        </div>
        <div className="flex gap-3">
          <span>Wind: {current.windSpeed} km/h {windDirectionLabel(current.windDirection)}</span>
        </div>
      </div>

      <div className="mt-2 text-xs text-gray-400">
        {formatDate(current.time)}
        {periodLabel && <span> &middot; {periodLabel}</span>}
      </div>

      {/* Hourly summary */}
      {hourly.length > 0 && (
        <div className="mt-3 border-t border-sky-200 pt-2">
          <p className="text-[10px] font-medium text-gray-500 mb-1">Hourly</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {hourly.slice(0, 8).map((h) => {
              const hIcon = conditionIcons[h.weatherDescription] ?? '🌤️';
              return (
                <div key={h.time} className="flex flex-col items-center min-w-[3rem] text-[10px] text-gray-500">
                  <span>{formatTime(h.time)}</span>
                  <span className="text-sm">{hIcon}</span>
                  <span className="font-medium text-gray-700">{Math.round(h.temperature)}°</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function LoadingWeatherCard({ location }: { location?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-blue-50 to-sky-100 p-4 shadow-sm max-w-sm animate-pulse">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium text-gray-600">{location ?? 'Loading...'}</h3>
          <div className="mt-1 h-8 w-20 rounded bg-gray-200" />
        </div>
        <span className="text-4xl">🔄</span>
      </div>
      <div className="mt-3 h-3 w-32 rounded bg-gray-200" />
    </div>
  );
}
