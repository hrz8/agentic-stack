import { z } from 'zod';

// Zod schemas for the `selectFlightOption` HITL tool's parameters.
// Source-of-truth lives here on the frontend — the backend agent
// receives this shape over the AG-UI runtime when the tool is exposed
// (no system-prompt coupling, no shared types package). Mirrors
// `FlightSearchResult` from agent/src/domains/mab/booking/types.d.ts.
//
// Shape is deliberately compact: the agent serializes the entire
// `groups` array inline as the tool's args, so payload size directly
// determines whether the model finishes emitting valid JSON within its
// output token budget. Anything not actually rendered by the carousel
// must NOT be in this schema.

export const flightFareSchema = z.object({
  id: z.string(), // airBoundId
  cabin: z.string(),
  fareFamily: z.string(),
  bookingClass: z.string(),
  price: z.number(), // already in major units; backend handled the conversion
  currency: z.string(),
  seatsLeft: z.number().optional(),
  isCheapest: z.boolean().optional(),
  isRecommended: z.boolean().optional(),
});

export const flightGroupSchema = z.object({
  airline: z.string(),
  flightNumber: z.string(),
  origin: z.object({
    code: z.string(),
    city: z.string().optional(),
  }),
  destination: z.object({
    code: z.string(),
    city: z.string().optional(),
  }),
  departureTime: z.string(),
  arrivalTime: z.string(),
  durationMinutes: z.number(),
  stops: z.number(),
  isFastest: z.boolean(),
  fares: z.array(flightFareSchema),
});

export const selectFlightOptionParams = z.object({
  boundKind: z.enum(['outbound', 'inbound']).describe('Which leg the user is picking — outbound (first/only leg) or inbound (return).'),
  groups: z.array(flightGroupSchema).describe('Flight groups from the search result, in display order.'),
  currency: z.string().describe('ISO currency code for the displayed prices, e.g. "MYR".'),
});

export type FlightFare = z.infer<typeof flightFareSchema>;
export type FlightGroup = z.infer<typeof flightGroupSchema>;
export type SelectFlightOptionParams = z.infer<typeof selectFlightOptionParams>;
