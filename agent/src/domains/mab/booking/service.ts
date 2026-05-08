import type { FlightSearchBody } from '../shared/types.js';
import type {
  CreateOrderResult,
  FlightSearchFare,
  FlightSearchGroup,
  FlightSearchResult,
  InitializeBookingSessionResult,
  RawAirBound,
  RawAirBoundGroup,
  RawFlightSearchResponse,
} from './types.js';

import { getAgentConfig } from '../../../shared/config/index.js';
import { AppError, ERROR_CODE, HTTP_STATUS } from '../../../shared/errors.js';
import * as repo from './repository.js';

const mabConfig = getAgentConfig('mab/booking');

export async function initializeBookingSession(
  body: FlightSearchBody,
): Promise<InitializeBookingSessionResult> {
  const { sessionToken } = await repo.initializeSession(body);
  if (!sessionToken) {
    throw new AppError(
      ERROR_CODE.MAB_BOOKING_API_FAILED,
      'initialize_booking_session returned no session-token header',
      HTTP_STATUS.BAD_GATEWAY,
    );
  }
  return { sessionToken, status: 'ready' };
}

export async function searchFlightsOutbound(
  sessionToken: string,
  body: FlightSearchBody,
): Promise<FlightSearchResult> {
  if (body.selectedBoundId) {
    throw new AppError(
      ERROR_CODE.VALIDATION_ERROR,
      'search_flights_outbound must not include selectedBoundId — use search_flights_inbound for return legs',
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  const raw = await repo.searchFlights(sessionToken, body);
  return flattenSearchResponse(raw, 'outbound');
}

export async function searchFlightsInbound(
  sessionToken: string,
  body: FlightSearchBody,
): Promise<FlightSearchResult> {
  if (!body.selectedBoundId) {
    throw new AppError(
      ERROR_CODE.VALIDATION_ERROR,
      'search_flights_inbound requires selectedBoundId from the outbound selection',
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  const raw = await repo.searchFlights(sessionToken, body);
  return flattenSearchResponse(raw, 'inbound', body.selectedBoundId);
}

// Cap on flight groups returned to the agent. The agent serializes the
// whole result inline as the selectFlightOption HITL tool's args, so each
// group adds ~600 tokens of streaming time at ~100 tok/s ≈ 6s per group.
// 10 keeps end-to-end render under ~10s for the typical case while
// preserving meaningful choice. DSP usually returns 10–15 anyway; we
// trust DSP's ordering (cheapest / fastest first) and just cap.
const MAX_FLIGHT_GROUPS = 10;

function flattenSearchResponse(
  raw: RawFlightSearchResponse,
  boundKind: 'outbound' | 'inbound',
  selectedBoundId?: string,
): FlightSearchResult {
  const groups = (raw.data.airBoundGroups ?? []).slice(0, MAX_FLIGHT_GROUPS);
  const firstCurrency = groups[0]?.airBounds[0]?.prices.totalPrice.original.currencyCode ?? 'MYR';
  return {
    boundKind,
    currency: firstCurrency,
    ...(selectedBoundId ? { selectedBoundId } : {}),
    groups: groups.map(g => flattenGroup(g, raw)).filter(Boolean) as FlightSearchGroup[],
  };
}

function flattenGroup(
  group: RawAirBoundGroup,
  raw: RawFlightSearchResponse,
): FlightSearchGroup | null {
  const { boundDetails, airBounds } = group;
  const firstSegment = boundDetails.segments[0];
  const lastSegment = boundDetails.segments.at(-1);
  if (!firstSegment || !lastSegment) {
    return null;
  }

  const firstFlight = raw.dictionaries.flight[firstSegment.flightId];
  const lastFlight = raw.dictionaries.flight[lastSegment.flightId];
  if (!firstFlight || !lastFlight) {
    return null;
  }

  const originLoc = raw.dictionaries.location[boundDetails.origin.airportCode];
  const destLoc = raw.dictionaries.location[boundDetails.destination.airportCode];

  return {
    airline: firstFlight.flightDesignator.marketing.airlineCode,
    flightNumber: firstFlight.flightDesignator.marketing.flightNumber,
    origin: {
      code: boundDetails.origin.airportCode,
      ...(originLoc?.cityName ? { city: originLoc.cityName } : {}),
    },
    destination: {
      code: boundDetails.destination.airportCode,
      ...(destLoc?.cityName ? { city: destLoc.cityName } : {}),
    },
    departureTime: firstFlight.departure.dateTime,
    arrivalTime: lastFlight.arrival.dateTime,
    durationMinutes: Math.round(boundDetails.duration / 60),
    stops: Math.max(boundDetails.segments.length - 1, 0),
    isFastest: boundDetails.isFastestBound ?? false,
    fares: airBounds.map(b => flattenFare(b, raw)),
  };
}

function flattenFare(
  bound: RawAirBound,
  raw: RawFlightSearchResponse,
): FlightSearchFare {
  const fareFamily = raw.dictionaries.fareFamilyWithServices[bound.fareFamilyCode];
  const availability = bound.availabilityDetails[0];
  const currencyCode = bound.prices.totalPrice.original.currencyCode;
  // Convert minor units to major using the per-currency decimal places
  // from the response dictionary. JPY (0 decimals) and MYR (2 decimals)
  // both work; the frontend just displays the number with 2-decimal
  // formatting (close enough for our markets).
  const decimals = raw.dictionaries.currency[currencyCode]?.decimalPlaces ?? 2;
  const priceMajor = bound.prices.totalPrice.total / 10 ** decimals;
  return {
    id: bound.airBoundId,
    cabin: fareFamily?.cabin ?? 'unknown',
    fareFamily: bound.fareFamilyCode,
    bookingClass: availability?.bookingClass ?? '',
    price: priceMajor,
    currency: currencyCode,
    ...(availability?.seatLeft !== undefined ? { seatsLeft: availability.seatLeft } : {}),
    ...(bound.isCheapestOffer ? { isCheapest: true } : {}),
    ...(bound.extraProperties?.isRecommended ? { isRecommended: true } : {}),
  };
}

// ===========================================================================
// Order — compose a payment URL when a template is configured.
// ===========================================================================

export async function createOrder(
  sessionToken: string,
  body: unknown,
): Promise<CreateOrderResult> {
  const res = await repo.createOrder(sessionToken, body);
  const { data, warnings } = res;
  return {
    ...data,
    ...(warnings ? { warnings } : {}),
    ...(mabConfig.MAB_BOOKING_PAYMENT_URL
      ? { paymentUrl: renderPaymentUrl(mabConfig.MAB_BOOKING_PAYMENT_URL, data.orderId, data.lastName) }
      : {}),
  };
}

const PAYMENT_URL_VAR = /\{(\w+)\}/g;

function renderPaymentUrl(template: string, orderId: string, lastName: string): string {
  const vars: Record<string, string> = {
    orderid: orderId,
    pnr: orderId,
    lastname: lastName,
  };
  return template.replace(PAYMENT_URL_VAR, (match, varName) =>
    vars[varName.toLowerCase()] ?? match);
}

export function createCart(
  sessionToken: string,
  body: { airBoundIds: string[] },
): ReturnType<typeof repo.createCart> {
  return repo.createCart(sessionToken, body);
}

export function getCartDetails(
  sessionToken: string,
  cartId: string,
): ReturnType<typeof repo.getCartDetails> {
  return repo.getCartDetails(sessionToken, cartId);
}

export function getCartTravelers(
  sessionToken: string,
  cartId: string,
): ReturnType<typeof repo.getCartTravelers> {
  return repo.getCartTravelers(sessionToken, cartId);
}

export async function updateCartTraveler(
  sessionToken: string,
  cartId: string,
  travelerId: string,
  body: Record<string, unknown>,
): ReturnType<typeof repo.updateCartTraveler> {
  // DSP rejects every PATCH that omits `passengerTypeCode`, even though
  // a true PATCH would only carry the changed fields. The value never
  // changes between calls — it's fixed when the cart is created — so we
  // resolve it from the cart's existing traveler and inject it. This
  // hides the DSP quirk from the agent: it can send only the fields it
  // actually wants to change and trust the call to succeed.
  const enriched: Record<string, unknown> = { ...body };
  if (enriched.passengerTypeCode === undefined) {
    enriched.passengerTypeCode = await resolvePassengerTypeCode(sessionToken, cartId, travelerId);
  }
  return repo.updateCartTraveler(sessionToken, cartId, travelerId, enriched);
}

async function resolvePassengerTypeCode(
  sessionToken: string,
  cartId: string,
  travelerId: string,
): Promise<string> {
  const res = await repo.getCartTravelers(sessionToken, cartId);
  const travelers = (res.data as { travelers?: Array<{ id: string; passengerTypeCode?: string }> })
    ?.travelers ?? [];
  const match = travelers.find(t => t.id === travelerId);
  if (!match?.passengerTypeCode) {
    throw new AppError(
      ERROR_CODE.MAB_BOOKING_API_FAILED,
      `traveler ${travelerId} not found in cart ${cartId} — call get_cart_travelers to verify the travelerId`,
      HTTP_STATUS.NOT_FOUND,
    );
  }
  return match.passengerTypeCode;
}

export function getCartContacts(
  sessionToken: string,
  cartId: string,
): ReturnType<typeof repo.getCartContacts> {
  return repo.getCartContacts(sessionToken, cartId);
}

export function addCartContact(
  sessionToken: string,
  cartId: string,
  body: unknown,
): ReturnType<typeof repo.addCartContact> {
  return repo.addCartContact(sessionToken, cartId, body);
}

export function updateCartContact(
  sessionToken: string,
  cartId: string,
  body: unknown,
): ReturnType<typeof repo.updateCartContact> {
  return repo.updateCartContact(sessionToken, cartId, body);
}

export function getOrderDetails(
  orderId: string,
  lastName: string,
  currencyCode?: string,
): ReturnType<typeof repo.getOrderDetails> {
  return repo.getOrderDetails(orderId, lastName, currencyCode);
}
