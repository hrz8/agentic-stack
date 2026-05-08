import type { JSONValue } from '@strands-agents/sdk';

import { tool } from '@strands-agents/sdk';
import { z } from 'zod';

import * as bookingService from '../../../domains/mab/booking/service.js';
import { AppError } from '../../../shared/errors.js';
import {
  AirBoundId,
  CartId,
  FlightSearchBody,
  OrderId,
  SessionToken,
  TravelerId,
} from './schemas.js';

function errorString(err: unknown): string {
  if (err instanceof AppError) {
    return `[${err.code}] ${err.message}`;
  }
  return `Failed: ${err instanceof Error ? err.message : String(err)}`;
}

async function jsonResult<T>(promise: Promise<T>): Promise<JSONValue | string> {
  try {
    return (await promise) as JSONValue;
  } catch (err) {
    return errorString(err);
  }
}

export const initializeBookingSessionTool = tool({
  name: 'initialize_booking_session',
  description: 'STEP 1 of booking. Establish a session with MAB DSP and return a session-token that MUST be passed to all subsequent booking tools (search_flights_outbound, create_cart, etc.). Provide the same itineraries/travelers you intend to search for.',
  inputSchema: z.object({
    requestBody: FlightSearchBody
      .describe('Initial search intent used to establish the session.'),
  }),
  callback: input => jsonResult(bookingService.initializeBookingSession(input.requestBody)),
});

export const searchFlightsOutboundTool = tool({
  name: 'search_flights_outbound',
  description: 'STEP 2 of booking. Search for the OUTBOUND leg (or the only leg, for one-way). Requires session-token from initialize_booking_session. IMPORTANT: pass commercialFareFamilies as a SINGLE entry matching the user\'s cabin choice — "CFFECO" (economy), "CFFBUS" (business), or "CFFFIR" (first). Never pass multiple unless the user explicitly asks to compare classes — extra fare families bloat the response and slow the UI. Returns structured flight options (capped at 10) with airBoundIds. When the user picks an option, pass that airBoundId as selectedBoundId to search_flights_inbound (for round trips) or directly to create_cart (for one-way).',
  inputSchema: z.object({
    'session-token': SessionToken,
    'requestBody': FlightSearchBody,
  }),
  callback: input => jsonResult(bookingService.searchFlightsOutbound(
    input['session-token'],
    input.requestBody,
  )),
});

export const searchFlightsInboundTool = tool({
  name: 'search_flights_inbound',
  description: 'STEP 2b for round-trips. Search for the RETURN leg after the user picked an outbound option. Call this only for round-trips. Must include selectedBoundId (the airBoundId chosen from search_flights_outbound) and an itinerary with isRequestedBound=true for the return leg. Use the SAME single commercialFareFamilies entry as the outbound search (matching the user\'s cabin choice). Returns structured return options (capped at 10).',
  inputSchema: z.object({
    'session-token': SessionToken,
    'requestBody': FlightSearchBody.extend({
      selectedBoundId: AirBoundId
        .describe('airBoundId of the selected outbound flight from search_flights_outbound.'),
    }),
  }),
  callback: input => jsonResult(bookingService.searchFlightsInbound(
    input['session-token'],
    input.requestBody,
  )),
});

export const createCartTool = tool({
  name: 'create_cart',
  description: 'STEP 3 of booking. Create a cart with selected flight options. For one-way: pass one airBoundId. For round-trip: pass two (outbound + inbound). Returns cartId used by all cart/order tools.',
  inputSchema: z.object({
    'session-token': SessionToken,
    'requestBody': z.object({
      airBoundIds: z.array(AirBoundId).min(1).max(10).describe('airBoundIds from the most recent search_flights results, in travel order.'),
    }),
  }),
  callback: input => jsonResult(bookingService.createCart(
    input['session-token'],
    input.requestBody,
  )),
});

export const getCartDetailsTool = tool({
  name: 'get_cart_details',
  description: 'Retrieve comprehensive cart state (travelers, flight offers, pricing, contacts). Use before payment to verify correctness.',
  inputSchema: z.object({
    'session-token': SessionToken,
    'cartId': CartId,
  }),
  callback: input => jsonResult(bookingService.getCartDetails(input['session-token'], input.cartId)),
});

export const getCartTravelersTool = tool({
  name: 'get_cart_travelers',
  description: 'List all travelers in a cart with their IDs, personal info, passports, and frequent flyer cards. Use to fetch travelerId before update_cart_traveler.',
  inputSchema: z.object({
    'session-token': SessionToken,
    'cartId': CartId,
  }),
  callback: input => jsonResult(bookingService.getCartTravelers(input['session-token'], input.cartId)),
});

// Shared update-traveler body schema.
const UpdateTravelerBody = z.object({
  name: z.object({
    firstName: z.string().optional(),
    middleName: z.string().optional(),
    lastName: z.string().optional(),
    title: z.string().optional(),
  }).strict().optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  gender: z.enum(['male', 'female', 'unspecified', 'unknown']).optional(),
  nationalityCode: z.string().regex(/^[A-Z]{2}$/).optional(),
  passport: z.object({
    documentNumber: z.string().optional(),
    expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    issuanceCountryCode: z.string().regex(/^[A-Z]{2}$/).optional(),
    nationalityCode: z.string().regex(/^[A-Z]{2}$/).optional(),
    dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    documentType: z.literal('passport').default('passport'),
  }).strict().optional(),
  frequentFlyerCard: z.object({
    companyCode: z.string().optional(),
    cardNumber: z.string().optional(),
  }).strict().optional(),
}).strict().describe('Top-level keys: name {firstName, middleName, lastName, title}, dateOfBirth (YYYY-MM-DD), gender (lowercase), nationalityCode (2-letter ISO), passport {documentNumber, expiryDate, issuanceCountryCode, nationalityCode}, frequentFlyerCard {companyCode, cardNumber}. Do NOT flatten — sub-fields must be nested under their parent.');

export const updateCartTravelerTool = tool({
  name: 'update_cart_traveler',
  description: 'Update a single traveler in the cart. Use get_cart_travelers first to get the travelerId. For ONE international traveler send everything in a SINGLE call: name (firstName, lastName, title), dateOfBirth, gender, nationalityCode, and passport (documentNumber, expiryDate, issuanceCountryCode, nationalityCode). NEVER send flat fields — wrap name fields under `name` and passport fields under `passport`. The schema is strict; unknown top-level keys are rejected. For multi-passenger bookings, call this tool ONCE per traveler with their respective travelerId.',
  inputSchema: z.object({
    'session-token': SessionToken,
    'cartId': CartId,
    'travelerId': TravelerId,
    'requestBody': UpdateTravelerBody,
  }),
  callback: input => jsonResult(bookingService.updateCartTraveler(
    input['session-token'],
    input.cartId,
    input.travelerId,
    input.requestBody,
  )),
});

const ContactsBody = z.object({
  travelerId: TravelerId.optional(),
  mainContact: z.object({
    phone: z.object({
      countryPhoneExtension: z.string().optional(),
      number: z.string().optional(),
      purpose: z.string().optional(),
    }).optional(),
    email: z.object({
      address: z.email().optional(),
      purpose: z.string().optional(),
    }).optional(),
  }).optional(),
  alternateContact: z.object({
    email: z.object({
      address: z.email().optional(),
    }).optional(),
  }).optional(),
  emergencyContact: z.object({
    countryPhoneExtension: z.string().optional(),
    number: z.string().optional(),
    addresseeName: z.string().optional(),
    countryCode: z.string().regex(/^[A-Z]{2}$/).optional(),
  }).optional(),
});

export const getCartContactsTool = tool({
  name: 'get_cart_contacts',
  description: 'Retrieve contact info (main email/phone, alternate, emergency) stored on a cart. Use to verify before payment or to fetch contactIds for updates.',
  inputSchema: z.object({
    'session-token': SessionToken,
    'cartId': CartId,
  }),
  callback: input => jsonResult(bookingService.getCartContacts(input['session-token'], input.cartId)),
});

export const addCartContactTool = tool({
  name: 'add_cart_contact',
  description: 'Add contact info (email and/or phone) to a cart. Required before payment. At least one of mainContact.email or mainContact.phone must be present.',
  inputSchema: z.object({
    'session-token': SessionToken,
    'cartId': CartId,
    'requestBody': ContactsBody,
  }),
  callback: input => jsonResult(bookingService.addCartContact(
    input['session-token'],
    input.cartId,
    input.requestBody,
  )),
});

export const updateCartContactTool = tool({
  name: 'update_cart_contact',
  description: 'PATCH existing cart contacts. Use get_cart_contacts first to fetch current contactIds, then include only the fields to change.',
  inputSchema: z.object({
    'session-token': SessionToken,
    'cartId': CartId,
    'requestBody': ContactsBody,
  }),
  callback: input => jsonResult(bookingService.updateCartContact(
    input['session-token'],
    input.cartId,
    input.requestBody,
  )),
});

export const createOrderTool = tool({
  name: 'create_order',
  description: 'STEP 4 of booking. Convert a fully-populated cart into a confirmed order. All travelers must have names/DOB/passport (for international) and contacts must be added. Returns orderId (6-char PNR), lastName, paymentTimeLimit, and paymentUrl when configured.',
  inputSchema: z.object({
    'session-token': SessionToken,
    'requestBody': z.object({
      cartId: CartId,
      newsletterSubscription: z.boolean().optional(),
      checkInFlow2faConsent: z.boolean().optional(),
      quickSignupOptIn: z.boolean().optional(),
      previousOrderId: OrderId.optional(),
      lastName: z.string().optional(),
    }).describe('Order creation request. cartId is required.'),
  }),
  callback: input => jsonResult(bookingService.createOrder(
    input['session-token'],
    input.requestBody,
  )),
});

export const getOrderDetailsTool = tool({
  name: 'get_order_details',
  description: 'Retrieve full order/booking details by orderId + lastName (security check). No session-token needed — works anytime. Optionally convert prices with currencyCode.',
  inputSchema: z.object({
    orderId: OrderId,
    lastName: z.string().min(1).describe('Last name of one traveler, exactly as entered during booking.'),
    currencyCode: z.string().regex(/^[A-Z]{3}$/).optional().describe('Optional ISO currency code (e.g. "MYR", "USD") for price display.'),
  }),
  callback: input => jsonResult(bookingService.getOrderDetails(
    input.orderId,
    input.lastName,
    input.currencyCode,
  )),
});
