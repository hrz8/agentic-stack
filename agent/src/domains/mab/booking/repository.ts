import type { FlightSearchBody } from '../shared/types.js';
import type {
  CreateCartResponse,
  CreateOrderResponse,
  PassthroughResponse,
  RawFlightSearchResponse,
} from './types.js';

import { mabRequest } from '../../../shared/httpClient/mabHttpClient.js';

// ===========================================================================
// Session
// ===========================================================================

// `initialize_booking_session` returns its session token in the response
// `session-token` header, not in the body. We expose it via `rawHeaders`.
export type SessionInitResponse = {
  sessionToken: string | undefined;
};

export async function initializeSession(body: FlightSearchBody): Promise<SessionInitResponse> {
  const res = await mabRequest<unknown>('booking', {
    method: 'POST',
    url: '/initialisation',
    data: body,
    headers: { 'Content-Type': 'application/json' },
    context: 'Initialize booking session',
  });

  const raw = res.headers['session-token'] ?? res.headers['Session-Token'];
  const sessionToken = typeof raw === 'string' ? raw : undefined;
  return { sessionToken };
}

// ===========================================================================
// Flight search (shared by outbound + inbound)
// ===========================================================================

export async function searchFlights(
  sessionToken: string,
  body: FlightSearchBody,
): Promise<RawFlightSearchResponse> {
  const res = await mabRequest<RawFlightSearchResponse>('booking', {
    method: 'POST',
    url: '/flight-search/flights',
    data: body,
    headers: { 'Content-Type': 'application/json' },
    context: 'Search flights',
  }, { sessionToken });
  return res.data;
}

// ===========================================================================
// Cart
// ===========================================================================

export async function createCart(
  sessionToken: string,
  body: { airBoundIds: string[] },
): Promise<CreateCartResponse> {
  const res = await mabRequest<CreateCartResponse>('booking', {
    method: 'POST',
    url: '/carts',
    data: body,
    headers: { 'Content-Type': 'application/json' },
    context: 'Create cart',
  }, { sessionToken });
  return res.data;
}

export async function getCartDetails(
  sessionToken: string,
  cartId: string,
): Promise<PassthroughResponse> {
  const res = await mabRequest<PassthroughResponse>('booking', {
    method: 'GET',
    url: `/carts/${encodeURIComponent(cartId)}`,
    context: 'Get cart details',
  }, { sessionToken });
  return res.data;
}

export async function getCartTravelers(
  sessionToken: string,
  cartId: string,
): Promise<PassthroughResponse> {
  const res = await mabRequest<PassthroughResponse>('booking', {
    method: 'GET',
    url: `/carts/${encodeURIComponent(cartId)}/travelers`,
    context: 'Get cart travelers',
  }, { sessionToken });
  return res.data;
}

export async function updateCartTraveler(
  sessionToken: string,
  cartId: string,
  travelerId: string,
  body: unknown,
): Promise<PassthroughResponse> {
  const res = await mabRequest<PassthroughResponse>('booking', {
    method: 'PATCH',
    url: `/carts/${encodeURIComponent(cartId)}/travelers/${encodeURIComponent(travelerId)}`,
    data: body,
    headers: { 'Content-Type': 'application/json' },
    context: 'Update cart traveler',
  }, { sessionToken });
  return res.data;
}

export async function getCartContacts(
  sessionToken: string,
  cartId: string,
): Promise<PassthroughResponse> {
  const res = await mabRequest<PassthroughResponse>('booking', {
    method: 'GET',
    url: `/carts/${encodeURIComponent(cartId)}/contacts`,
    context: 'Get cart contacts',
  }, { sessionToken });
  return res.data;
}

export async function addCartContact(
  sessionToken: string,
  cartId: string,
  body: unknown,
): Promise<PassthroughResponse> {
  const res = await mabRequest<PassthroughResponse>('booking', {
    method: 'POST',
    url: `/carts/${encodeURIComponent(cartId)}/contacts`,
    data: body,
    headers: { 'Content-Type': 'application/json' },
    context: 'Add cart contact',
  }, { sessionToken });
  return res.data;
}

export async function updateCartContact(
  sessionToken: string,
  cartId: string,
  body: unknown,
): Promise<PassthroughResponse> {
  const res = await mabRequest<PassthroughResponse>('booking', {
    method: 'PATCH',
    url: `/carts/${encodeURIComponent(cartId)}/contacts`,
    data: body,
    headers: { 'Content-Type': 'application/json' },
    context: 'Update cart contact',
  }, { sessionToken });
  return res.data;
}

// ===========================================================================
// Orders
// ===========================================================================

export async function createOrder(
  sessionToken: string,
  body: unknown,
): Promise<CreateOrderResponse> {
  const res = await mabRequest<CreateOrderResponse>('booking', {
    method: 'POST',
    url: '/orders',
    data: body,
    headers: { 'Content-Type': 'application/json' },
    context: 'Create order',
  }, { sessionToken });
  return res.data;
}

export async function getOrderDetails(
  orderId: string,
  lastName: string,
  currencyCode?: string,
): Promise<PassthroughResponse> {
  const params = new URLSearchParams({ lastName });
  if (currencyCode) {
    params.set('currencyCode', currencyCode);
  }
  const res = await mabRequest<PassthroughResponse>('booking', {
    method: 'GET',
    url: `/orders/${encodeURIComponent(orderId)}?${params.toString()}`,
    context: 'Get order details',
  });
  return res.data;
}
