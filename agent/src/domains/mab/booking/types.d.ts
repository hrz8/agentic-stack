import type { MabApiEnvelope, MoneyAmount, PriceBreakdown } from '../shared/types.js';

export type FlightDesignator = {
  airlineCode: string;
  airlineName?: string;
  flightNumber: string;
};

export type FlightDesignatorPair = {
  marketing: FlightDesignator;
  operating: FlightDesignator;
};

export type FlightEndpoint = {
  locationCode: string;
  dateTime: string;
  terminal?: string;
};

export type RawFlight = {
  flightDesignator: FlightDesignatorPair;
  departure: FlightEndpoint;
  arrival: FlightEndpoint;
  aircraftCode: string;
  aircraftName: string;
  duration: number;
};

export type RawLocation = {
  type: string;
  cityCode: string;
  cityName: string;
  airportName: string;
  countryCode: string;
};

export type RawFareFamily = {
  hierarchy: number;
  commercialFareFamily: string;
  cabin: string;
};

export type RawCurrency = {
  name: string;
  decimalPlaces: number;
};

export type RawSegment = {
  flightId: string;
  arrivalDaysDifference?: number;
};

export type RawBoundDetails = {
  origin: { airportCode: string };
  destination: { airportCode: string };
  duration: number;
  segments: RawSegment[];
  isFastestBound?: boolean;
};

export type RawAvailabilityDetail = {
  flightId: string;
  cabin: string;
  bookingClass: string;
  seatLeft?: number;
};

export type RawAirBound = {
  airBoundId: string;
  fareFamilyCode: string;
  prices: { unitPrice: PriceBreakdown; totalPrice: PriceBreakdown };
  availabilityDetails: RawAvailabilityDetail[];
  isCheapestOffer?: boolean;
  extraProperties?: {
    isRecommended?: boolean;
    isPreSelect?: boolean;
  };
};

export type RawAirBoundGroup = {
  boundDetails: RawBoundDetails;
  airBounds: RawAirBound[];
};

export type RawFlightSearchResponse = {
  data: { airBoundGroups: RawAirBoundGroup[] };
  dictionaries: {
    fareFamilyWithServices: Record<string, RawFareFamily>;
    airline: Record<string, string>;
    flight: Record<string, RawFlight>;
    location: Record<string, RawLocation>;
    currency: Record<string, RawCurrency>;
    aircraft: Record<string, string>;
  };
};

// Compact UI-facing shape. Only fields the carousel actually renders are
// kept — segment-level airline/aircraft, terminals, price breakdowns, and
// airport names are deliberately stripped because they roughly DOUBLE the
// JSON size with no UI benefit. The agent serializes this whole object
// inline as the `selectFlightOption` HITL tool's args, so payload size
// directly determines whether the model can finish emitting the args
// within its output token budget.
//
// Prices are converted to MAJOR currency units server-side using the
// dictionary's `decimalPlaces` per currency, so the frontend just
// displays the number. (Old shape returned minor units and required the
// frontend to know to divide by 100 — wrong for JPY etc.)
export type FlightSearchResult = {
  currency: string;
  boundKind: 'outbound' | 'inbound';
  selectedBoundId?: string;
  groups: FlightSearchGroup[];
};

export type FlightSearchGroup = {
  airline: string; // marketing airline code
  flightNumber: string;
  origin: { code: string; city?: string };
  destination: { code: string; city?: string };
  departureTime: string; // ISO
  arrivalTime: string; // ISO
  durationMinutes: number;
  stops: number; // segments.length - 1
  isFastest: boolean;
  fares: FlightSearchFare[];
};

export type FlightSearchFare = {
  id: string; // airBoundId
  cabin: string;
  fareFamily: string;
  bookingClass: string;
  price: number; // major units
  currency: string;
  seatsLeft?: number;
  isCheapest?: boolean;
  isRecommended?: boolean;
};

export type CreateCartResponseData = { cartId: string };
export type CreateCartResponse = MabApiEnvelope<CreateCartResponseData>;

export type InitializeBookingSessionResult = {
  sessionToken: string;
  status: 'ready';
};

export type CreateOrderResponseData = {
  orderId: string;
  lastName: string;
  creationDateTime?: string;
  expirationDateTime?: string;
  paymentTimeLimit?: string;
};
export type CreateOrderResponse = MabApiEnvelope<CreateOrderResponseData>;

export type CreateOrderResult = CreateOrderResponseData & {
  paymentUrl?: string;
  warnings?: MabApiEnvelope<unknown>['warnings'];
};

export type PassthroughResponse = MabApiEnvelope<unknown>;

export type { MoneyAmount, PriceBreakdown };
