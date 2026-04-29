import type { CheckinPassthrough } from './types.js';

import { mabRequest } from '../../../shared/httpClient/mabHttpClient.js';

export async function retrieveJourney(body: {
  orderLocator: string;
  lastName: string;
  firstName?: string;
}): Promise<CheckinPassthrough> {
  const res = await mabRequest<CheckinPassthrough>('checkin', {
    method: 'POST',
    url: '/journey',
    data: body,
    headers: { 'Content-Type': 'application/json' },
    context: 'Retrieve journey',
  });
  return res.data;
}

export async function getJourneyDetails(journeyId: string): Promise<CheckinPassthrough> {
  const res = await mabRequest<CheckinPassthrough>('checkin', {
    method: 'GET',
    url: `/journey/${encodeURIComponent(journeyId)}/details`,
    context: 'Get journey details',
  });
  return res.data;
}

export async function getRegulatoryConfig(
  journeyId: string,
  travelerId: string,
  lastJourneyId?: string,
): Promise<CheckinPassthrough> {
  const params = lastJourneyId ? `?lastJourneyId=${encodeURIComponent(lastJourneyId)}` : '';
  const res = await mabRequest<CheckinPassthrough>('checkin', {
    method: 'GET',
    url: `/journey/${encodeURIComponent(journeyId)}/regulatory-details-config/${encodeURIComponent(travelerId)}${params}`,
    context: 'Get regulatory config',
  });
  return res.data;
}

export async function getRegulatoryDetails(
  journeyId: string,
  travelerId: string,
): Promise<CheckinPassthrough> {
  const res = await mabRequest<CheckinPassthrough>('checkin', {
    method: 'GET',
    url: `/journey/${encodeURIComponent(journeyId)}/regulatory-details/${encodeURIComponent(travelerId)}?isDynamic=true`,
    context: 'Get regulatory details',
  });
  return res.data;
}

export async function updateRegulatoryDetails(
  journeyId: string,
  travelerId: string,
  body: unknown,
): Promise<CheckinPassthrough> {
  const res = await mabRequest<CheckinPassthrough>('checkin', {
    method: 'PUT',
    url: `/journey/${encodeURIComponent(journeyId)}/regulatory-details/${encodeURIComponent(travelerId)}?isDynamic=true`,
    data: body,
    headers: { 'Content-Type': 'application/json' },
    context: 'Update regulatory details',
  });
  return res.data;
}

export async function acceptCheckin(journeyId: string): Promise<CheckinPassthrough> {
  const res = await mabRequest<CheckinPassthrough>('checkin', {
    method: 'PATCH',
    url: `/journey/${encodeURIComponent(journeyId)}/acceptance`,
    context: 'Accept check-in',
  });
  return res.data;
}

export async function generateBoardingPass(journeyId: string): Promise<CheckinPassthrough> {
  const res = await mabRequest<CheckinPassthrough>('checkin', {
    method: 'POST',
    url: `/journey/${encodeURIComponent(journeyId)}/boarding-pass`,
    context: 'Generate boarding pass',
  });
  return res.data;
}

export async function sendBoardingPassEmail(
  journeyId: string,
  email: string,
): Promise<CheckinPassthrough> {
  const res = await mabRequest<CheckinPassthrough>('checkin', {
    method: 'POST',
    url: `/journey/${encodeURIComponent(journeyId)}/boarding-pass/email`,
    data: { email },
    headers: { 'Content-Type': 'application/json' },
    context: 'Send boarding pass email',
  });
  return res.data;
}
