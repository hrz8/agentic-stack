import { useDefaultRenderTool, useHumanInTheLoop, useRenderTool, ToolCallStatus } from '@copilotkit/react-core/v2';
import { useEffect, useId } from 'react';
import { z } from 'zod';

import { selectFlightOptionParams } from '../lib/flightSelector';
import { FlightSelectorCarousel } from './FlightSelectorCarousel';
import { LoadingWeatherCard, WeatherCard, type WeatherForecastData } from './WeatherCard';
import { WeatherForm } from './WeatherForm';

const toolDisplayNames: Record<string, string> = {
  get_location: 'Resolving location',
  get_weather_forecast: 'Fetching forecast',
  convert_temperature: 'Converting temperature',
  get_current_datetime: 'Checking date & time',
  collectWeatherDetails: 'Collecting weather details',
  selectFlightOption: 'Awaiting flight selection',
  search_flights_outbound: 'Searching outbound flights',
  search_flights_inbound: 'Searching return flights',
};

let activeHitlId: string | null = null;

const collectWeatherDetailsParams = z.object({
  city: z.string().default('').describe('City name if the user already mentioned it, otherwise empty string'),
  date: z.string().default('').describe('Date if already mentioned (YYYY-MM-DD), otherwise empty string'),
  period: z.enum(['morning', 'afternoon', 'evening', 'night']).optional().describe('Time of day if already mentioned'),
});

const getWeatherForecastParams = z.object({
  name: z.string().describe('Display name of the location'),
  country: z.string().describe('Country code of the location'),
  latitude: z.number().describe('Latitude of the location'),
  longitude: z.number().describe('Longitude of the location'),
  timezone: z.string().describe('Timezone of the location'),
  date: z.string().optional().describe('Date to fetch the forecast for in YYYY-MM-DD format (e.g. "2026-03-30"). Omit for today.'),
  period: z.enum(['morning', 'afternoon', 'evening', 'night']).optional().describe('Time of day to filter the forecast (morning 6-12, afternoon 12-18, evening 18-24, night 0-6). Omit for full day.'),
});

const convertTemperatureParams = z.object({
  value: z.number().describe('The temperature value to convert'),
  from: z.enum(['celsius', 'fahrenheit']).describe('The source unit'),
});

function tryParseJson(value: unknown): unknown {
  if (typeof value !== 'string') {return null;}
  try { return JSON.parse(value); } catch { return null; }
}

interface ConvertTemperatureData {
  input: number;
  from: 'celsius' | 'fahrenheit';
  result: number;
  to: 'celsius' | 'fahrenheit';
}

interface ChatToolRenderersProps {
  onHitlStateChange?: (waiting: boolean) => void;
}

export function ChatToolRenderers({ onHitlStateChange }: ChatToolRenderersProps) {
  useDefaultRenderTool({
    render: ({ name, status, result }) => {
      const label = toolDisplayNames[name] ?? name;
      if (status !== 'complete') {
        return (
          <div className="flex items-center gap-2 text-xs text-gray-500 py-1">
            <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-gray-300 border-t-blue-500" />
            {label}...
          </div>
        );
      }
      return (
        <div className="flex items-center gap-2 text-xs text-gray-400 py-1">
          <span>✓</span>
          {label}
          {result && (() => {
            const parsed = tryParseJson(result);
            return (
              <details className="inline">
                <summary className="cursor-pointer text-gray-400 hover:text-gray-600">result</summary>
                <pre className="mt-1 text-[10px] max-h-24 overflow-auto bg-gray-50 rounded p-1">
                  {parsed ? JSON.stringify(parsed, null, 2) : result}
                </pre>
              </details>
            );
          })()}
        </div>
      );
    },
  });

  useHumanInTheLoop({
    name: 'collectWeatherDetails',
    description:
      'Collect weather query details (city, date, time of day) from the user via a form. ' +
      'Call this when the user asks about weather but has NOT provided ALL THREE of: city, date, and time of day. ' +
      'Pass any details the user already mentioned as arguments so the form pre-fills them.',
    parameters: collectWeatherDetailsParams,
    render: function HitlRender({ args, status, respond, result }) {
      const id = useId();

      if (status !== ToolCallStatus.Complete) {
        if (activeHitlId === null) {activeHitlId = id;}
      }
      const suppressed = activeHitlId !== null && activeHitlId !== id && status !== ToolCallStatus.Complete;

      useEffect(() => {
        if (!suppressed) {onHitlStateChange?.(status === ToolCallStatus.Executing);}
        return () => {
          if (activeHitlId === id) {activeHitlId = null;}
          onHitlStateChange?.(false);
        };
      }, [status, id, suppressed]);

      if (suppressed) {return null;}

      if (status === ToolCallStatus.InProgress) {
        return (
          <div className="flex items-center gap-2 text-xs text-gray-500 py-1">
            <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-gray-300 border-t-blue-500" />
            Preparing weather form...
          </div>
        );
      }

      if (status === ToolCallStatus.Executing && respond) {
        return (
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
              Waiting for your input — please fill in the form below
            </div>
            <WeatherForm
              initial={{
                city: args.city,
                date: args.date,
                period: args.period,
              }}
              onSubmit={(data) => respond(data)}
            />
          </div>
        );
      }

      if (status === ToolCallStatus.Complete && result) {
        const parsed = tryParseJson(result) as Record<string, string> | null;
        return (
          <div className="flex items-center gap-2 text-xs text-gray-400 py-1">
            <span>✓</span>
            Weather details collected{parsed?.city ? ` for ${parsed.city}` : ''}
          </div>
        );
      }

      return null;
    },
  }, [onHitlStateChange]);

  useHumanInTheLoop({
    name: 'selectFlightOption',
    description:
      'Present flight search results to the user and wait for them to pick a fare. '
      + 'Call this right after a flight search returns. Pass the search result\'s '
      + '`groups`, `currency`, and `boundKind` ("outbound" for the first/only leg, '
      + '"inbound" for the return). Returns `{ airBoundId }` — use that as '
      + '`selectedBoundId` for the inbound search (round-trip) or as the airBoundId '
      + 'for create_cart (one-way / final leg).',
    parameters: selectFlightOptionParams,
    render: function FlightHitlRender({ args, status, respond, result }) {
      const id = useId();

      if (status !== ToolCallStatus.Complete) {
        if (activeHitlId === null) { activeHitlId = id; }
      }
      const suppressed = activeHitlId !== null && activeHitlId !== id && status !== ToolCallStatus.Complete;

      useEffect(() => {
        if (!suppressed) { onHitlStateChange?.(status === ToolCallStatus.Executing); }
        return () => {
          if (activeHitlId === id) { activeHitlId = null; }
          onHitlStateChange?.(false);
        };
      }, [status, id, suppressed]);

      if (suppressed) { return null; }

      if (status === ToolCallStatus.InProgress) {
        return (
          <div className="flex items-center gap-2 text-xs text-gray-500 py-1">
            <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-gray-300 border-t-blue-500" />
            Preparing flight options...
          </div>
        );
      }

      // Defensive: Strands can deliver partial/undefined args when the
      // upstream JSON stream errors mid-tool-call. Treat anything missing
      // as "no options" rather than crashing the chat.
      const safeGroups = Array.isArray(args?.groups) ? args.groups : [];
      const safeBoundKind = args?.boundKind === 'inbound' ? 'inbound' : 'outbound';
      const safeCurrency = typeof args?.currency === 'string' ? args.currency : 'MYR';

      if (status === ToolCallStatus.Executing && respond) {
        if (safeGroups.length === 0) {
          return (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              Couldn't load flight options (the agent's tool call was malformed). Ask the assistant to retry the search.
            </div>
          );
        }
        return (
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-700">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
              Pick a flight to continue
            </div>
            <FlightSelectorCarousel
              boundKind={safeBoundKind}
              groups={safeGroups}
              currency={safeCurrency}
              disabled={false}
              onSelect={(airBoundId) => respond({ airBoundId })}
            />
          </div>
        );
      }

      if (status === ToolCallStatus.Complete) {
        if (safeGroups.length === 0) {
          // Tool call ended without usable args — most likely an upstream
          // parse error. Stay silent rather than render a broken card.
          return null;
        }
        const parsed = tryParseJson(result) as { airBoundId?: string } | null;
        return (
          <FlightSelectorCarousel
            boundKind={safeBoundKind}
            groups={safeGroups}
            currency={safeCurrency}
            disabled={true}
            selectedAirBoundId={parsed?.airBoundId}
            onSelect={() => {}}
          />
        );
      }

      return null;
    },
  }, [onHitlStateChange]);

  useRenderTool({
    name: 'get_weather_forecast',
    parameters: getWeatherForecastParams,
    render: ({ status, parameters, result }) => {
      if (status !== 'complete') {
        return (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-gray-500 py-1">
              <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-gray-300 border-t-blue-500" />
              Fetching forecast...
            </div>
            <LoadingWeatherCard location={parameters?.name} />
          </div>
        );
      }
      const data = tryParseJson(result);
      if (!data || typeof data !== 'object') {
        return (
          <div className="flex items-center gap-2 text-xs text-red-400 py-1">
            <span>✗</span> Failed to load forecast
          </div>
        );
      }
      return (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-gray-400 py-1">
            <span>✓</span> Fetching forecast
          </div>
          <WeatherCard data={data as WeatherForecastData} />
        </div>
      );
    },
  });

  useRenderTool({
    name: 'convert_temperature',
    parameters: convertTemperatureParams,
    render: ({ status, parameters, result }) => {
      if (status !== 'complete') {
        return (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-gray-500 py-1">
              <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-gray-300 border-t-blue-500" />
              Converting {parameters?.value}° {parameters?.from}...
            </div>
          </div>
        );
      }
      const data = tryParseJson(result) as ConvertTemperatureData | null;
      if (!data) {
        return (
          <div className="flex items-center gap-2 text-xs text-red-400 py-1">
            <span>✗</span> Conversion failed
          </div>
        );
      }
      const fromSymbol = data.from === 'celsius' ? '°C' : '°F';
      const toSymbol = data.to === 'celsius' ? '°C' : '°F';
      return (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-gray-400 py-1">
            <span>✓</span> Converting temperature
          </div>
          <div className="rounded-xl border border-gray-200 bg-gradient-to-br from-orange-50 to-amber-50 p-4 shadow-sm max-w-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1">Temperature Conversion</p>
                <p className="text-2xl font-bold text-gray-900">
                  {data.input}{fromSymbol}
                  <span className="mx-2 text-gray-400">=</span>
                  {data.result}{toSymbol}
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    },
  });

  return null;
}
