import { z } from 'zod';

export const PassengerTypeCode = z.enum(['ADT', 'CHD', 'INF'])
  .describe('Passenger type: ADT=Adult (12+), CHD=Child (2-11), INF=Infant (0-23 months)');

export const FlowCode = z.enum(['Revenue', 'Award', 'Upgrade'])
  .describe('Booking flow: Revenue=paid, Award=redemption, Upgrade=cabin upgrade. Default Revenue.');

export const AirportCode = z.string().length(3).regex(/^[A-Z]{3}$/).describe('IATA airport code, 3 uppercase letters (e.g. "KUL" for Kuala Lumpur)');

export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('ISO date, YYYY-MM-DD (e.g. 2026-05-30)');

export const ItinerarySegment = z.object({
  originLocationCode: AirportCode.describe('IATA code for departure city'),
  destinationLocationCode: AirportCode.describe('IATA code for arrival city'),
  departureDate: IsoDate.describe('Departure date, must be in the future'),
  isRequestedBound: z.boolean()
    .describe('true for the primary/outbound leg, false for return legs in round trips'),
});

export const Traveler = z.object({
  passengerTypeCode: PassengerTypeCode,
});

export const FlightSearchBody = z.object({
  commercialFareFamilies: z.array(z.string()).min(1).describe('Fare family codes to filter by. Common: CFFECO (Economy), CFFBUS (Business), CFFFIR (First).'),
  itineraries: z.array(ItinerarySegment).min(1).max(10).describe('Flight legs. 1 = one-way, 2 = round-trip.'),
  flowCode: FlowCode.default('Revenue'),
  travelers: z.array(Traveler).min(1).max(9).describe('Passenger list — max 9 per booking.'),
});

export const SessionToken = z.string().min(1).describe('session-token from initialize_booking_session. Required for every cart/search call.');

export const CartId = z.string().regex(/^[a-z0-9]{16}$/i).describe('16-character alphanumeric cart ID from create_cart.');

export const TravelerId = z.string().regex(/^[a-z0-9-]{1,20}$/i).describe('Traveler ID from get_cart_travelers (alphanumeric + hyphens, max 20 chars).');

export const OrderId = z.string().regex(/^[a-z0-9]{6}$/i).describe('6-character booking reference (PNR) from create_order.');

export const JourneyId = z.string().min(1).describe('Journey ID from retrieve_journey — a long alphanumeric string (not the PNR).');

export const AirBoundId = z.string().min(1).describe('Flight bound ID from search_flights results.');
