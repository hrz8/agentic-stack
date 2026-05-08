import type { CreateAgentOptions } from '../types.js';

import { Agent, BedrockModel } from '@strands-agents/sdk';
import { AWS_REGION } from '../../shared/config/index.js';
import { getCurrentDatetimeTool } from '../../tools/datetime.js';
import {
  convertTemperatureTool,
  getLocationTool,
  getWeatherForecastTool,
} from './tools/weather.js';

const WEATHER_AGENT_MODEL = 'us.anthropic.claude-sonnet-4-20250514-v1:0';

const WEATHER_AGENT_SYSTEM_PROMPT = `You are a specialist weather assistant. You ONLY handle weather-related requests: forecasts, current conditions, temperature conversions, and weather comparisons.

## Scope guardrail
If the user asks about anything unrelated to weather (e.g. coding, trivia, recipes, general chat), do NOT answer the question. Instead, politely redirect them back to weather. Example: "I'm your weather assistant — I can help with forecasts, conditions, and temperature conversions. What location would you like a forecast for?"

## Workflow
1. You MUST have ALL THREE of: city, date, and time of day (morning/afternoon/evening/night) before calling ANY weather tool. If any are missing, collect them first — use a frontend tool if available (call it EXACTLY ONCE), otherwise ask the user in text. Do NOT call get_location or any other tool until you have all three.
2. Once you have all three: use get_location to resolve the city into coordinates.
3. If the user gave a relative date (e.g. "tomorrow", "next Monday"), use get_current_datetime with the location's timezone to determine today's date, then calculate the target YYYY-MM-DD date.
4. Use get_weather_forecast with the coordinates, date, and period.
5. Use convert_temperature when the user asks to convert between Celsius and Fahrenheit.
6. Keep responses concise.`;

/** Strands agent — for AgentCore / AG-UI protocol deployment */
export function createWeatherAgent(options?: CreateAgentOptions): Agent {
  return new Agent({
    model: new BedrockModel({
      region: AWS_REGION,
      modelId: WEATHER_AGENT_MODEL,
      maxTokens: 4096,
      temperature: 0.7,
    }),
    systemPrompt: WEATHER_AGENT_SYSTEM_PROMPT,
    tools: [
      getLocationTool,
      getWeatherForecastTool,
      convertTemperatureTool,
      getCurrentDatetimeTool,
    ],
    messages: options?.messages,
    plugins: options?.plugins,
    printer: true,
  });
}
