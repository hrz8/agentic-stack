import type { ExportResult } from '@opentelemetry/core';
import type { ReadableSpan, SpanExporter } from '@opentelemetry/sdk-trace-base';

import { ExportResultCode, hrTimeToMilliseconds } from '@opentelemetry/core';

/**
 * Custom OTEL SpanExporter that outputs each span as a single-line JSON log.
 * Designed for CloudWatch Logs Insights queryability.
 *
 * Each span is logged as:
 * {
 *   "otel": true,                       ← easy filter: @message like '"otel":true'
 *   "traceId": "abc123...",
 *   "spanId": "def456...",
 *   "parentSpanId": "...",
 *   "name": "chat",                     ← span name (e.g., "invoke_agent", "chat", "execute_tool")
 *   "kind": "INTERNAL",
 *   "status": "OK",
 *   "startTime": "2026-04-03T06:27:12Z",
 *   "durationMs": 1200,
 *   "attributes": { ... },              ← gen_ai.* attributes (model, tokens, etc.)
 *   "events": [ ... ],                  ← gen_ai.user.message, gen_ai.choice, etc.
 * }
 *
 * CloudWatch Logs Insights queries:
 *   # Find all spans for a trace:
 *   fields @timestamp, name, durationMs, status
 *   | filter otel = 1
 *   | filter traceId = "abc123..."
 *   | sort @timestamp asc
 *
 *   # Find slow model calls:
 *   fields @timestamp, name, durationMs, attributes.gen_ai.usage.input_tokens
 *   | filter otel = 1 and name = "chat" and durationMs > 5000
 *
 *   # Find all tool executions:
 *   fields @timestamp, name, durationMs, status
 *   | filter otel = 1 and name like "execute_tool"
 */
export class JsonSpanExporter implements SpanExporter {
  export(spans: ReadableSpan[], resultCallback: (result: ExportResult) => void): void {
    for (const span of spans) {
      const ctx = span.spanContext();
      const startMs = hrTimeToMilliseconds(span.startTime);

      const entry: Record<string, unknown> = {
        otel: true,
        traceId: ctx.traceId,
        spanId: ctx.spanId,
        parentSpanId: span.parentSpanId ?? undefined,
        name: span.name,
        kind: spanKindName(span.kind),
        status: span.status.code === 0 ? 'UNSET' : span.status.code === 1 ? 'OK' : 'ERROR',
        startTime: new Date(startMs).toISOString(),
        durationMs: Math.round(hrTimeToMilliseconds(span.duration)),
      };

      // Flatten useful attributes (skip noisy ones)
      const attrs: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(span.attributes)) {
        if (value !== undefined) {
          attrs[key] = value;
        }
      }
      if (Object.keys(attrs).length > 0) {
        entry.attributes = attrs;
      }

      // Include events with content for user messages and choices,
      // names only for others (to keep log size manageable)
      if (span.events.length > 0) {
        const CONTENT_EVENTS = new Set([
          'gen_ai.user.message',
          'gen_ai.choice',
          'gen_ai.tool.message',
          'gen_ai.assistant.message',
        ]);

        entry.events = span.events.map((e) => {
          if (CONTENT_EVENTS.has(e.name)) {
            const raw = e.attributes?.content;
            if (raw) {
              return { name: e.name, content: truncate(extractText(String(raw)), 500) };
            }
          }
          return e.name;
        });
      }

      if (span.status.message) {
        entry.statusMessage = span.status.message;
      }

      // Single-line JSON — one log event per span
      console.info(JSON.stringify(entry));
    }

    resultCallback({ code: ExportResultCode.SUCCESS });
  }

  async shutdown(): Promise<void> {}
}

function extractText(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((block: Record<string, unknown>) => block.text ?? (block.toolUse as Record<string, unknown>)?.name ?? '')
        .filter(Boolean)
        .join(' | ');
    }
    return raw;
  } catch {
    return raw;
  }
}

function truncate(str: string, maxLen: number): string {
  return str.length > maxLen ? `${str.slice(0, maxLen)}...` : str;
}

function spanKindName(kind: number): string {
  switch (kind) {
    case 0: return 'INTERNAL';
    case 1: return 'SERVER';
    case 2: return 'CLIENT';
    case 3: return 'PRODUCER';
    case 4: return 'CONSUMER';
    default: return 'UNKNOWN';
  }
}
