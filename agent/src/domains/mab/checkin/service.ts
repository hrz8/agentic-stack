import type {
  CheckinAcceptanceError,
  CheckinAcceptanceResult,
  CheckinAcceptanceSummary,
  CheckinEligibility,
  CheckinErrorKind,
  CheckinIneligibleReason,
  CheckinOutcome,
  CheckinPassthrough,
  JourneyFlightSummary,
  JourneyRetrievalResult,
  JourneyTravelerSummary,
} from './types.js';

import * as repo from './repository.js';

const DSP_ERROR_CODES = {
  duplicatePassport: '27868',
  manualCheckRequired: '17832',
} as const;

export async function retrieveJourney(body: {
  orderLocator: string;
  lastName: string;
  firstName?: string;
}): Promise<JourneyRetrievalResult | null> {
  const raw = await repo.retrieveJourney(body);
  const list = Array.isArray((raw as { data?: unknown }).data)
    ? (raw as { data: unknown[] }).data
    : [];
  const journey = list[0] as Record<string, unknown> | undefined;
  if (!journey) {
    return null;
  }
  return flattenJourney(journey);
}

function flattenJourney(journey: Record<string, unknown>): JourneyRetrievalResult {
  const eligibility = flattenEligibility(
    journey.acceptanceEligibility as Record<string, unknown> | undefined,
    journey.isAcceptanceBlocked === true,
  );
  const acceptance = flattenAcceptance(
    journey.acceptance as Record<string, unknown> | undefined,
  );

  return {
    journeyId: String(journey.id ?? ''),
    travelers: toArray(journey.travelers).map(flattenTraveler),
    flights: toArray(journey.flights).map(flattenFlight),
    eligibility,
    acceptance,
  };
}

function flattenTraveler(traveler: unknown): JourneyTravelerSummary {
  const t = (traveler ?? {}) as Record<string, unknown>;
  const name = (t.name ?? {}) as Record<string, string | undefined>;
  const contacts = (t.contacts ?? {}) as Record<string, string | undefined>;
  return {
    travelerId: String(t.id ?? ''),
    ...(t.passengerTypeCode ? { passengerTypeCode: String(t.passengerTypeCode) } : {}),
    ...(name.firstName || name.lastName || name.title
      ? {
          name: {
            ...(name.title ? { title: name.title } : {}),
            ...(name.firstName ? { firstName: name.firstName } : {}),
            ...(name.lastName ? { lastName: name.lastName } : {}),
          },
        }
      : {}),
    ...(contacts.email ? { email: contacts.email } : {}),
  };
}

function flattenFlight(flight: unknown): JourneyFlightSummary {
  const f = (flight ?? {}) as Record<string, unknown>;
  const designator = ((f.flightDesignator ?? {}) as { marketing?: Record<string, string> }).marketing ?? {};
  const dep = (f.departure ?? {}) as Record<string, string | undefined>;
  const arr = (f.arrival ?? {}) as Record<string, string | undefined>;
  return {
    airlineCode: String(designator.airlineCode ?? ''),
    flightNumber: String(designator.flightNumber ?? ''),
    origin: {
      ...(dep.airportCode ? { airportCode: dep.airportCode } : {}),
      ...(dep.cityName ? { cityName: dep.cityName } : {}),
    },
    destination: {
      ...(arr.airportCode ? { airportCode: arr.airportCode } : {}),
      ...(arr.cityName ? { cityName: arr.cityName } : {}),
    },
    departure: {
      ...(dep.dateTime ? { dateTime: dep.dateTime } : {}),
      ...(dep.terminal ? { terminal: dep.terminal } : {}),
    },
    arrival: {
      ...(arr.dateTime ? { dateTime: arr.dateTime } : {}),
      ...(arr.terminal ? { terminal: arr.terminal } : {}),
    },
    ...(f.status ? { status: String(f.status) } : {}),
    ...(f.flightStatus ? { flightStatus: String(f.flightStatus) } : {}),
  };
}

function flattenEligibility(
  raw: Record<string, unknown> | undefined,
  isBlocked: boolean,
): CheckinEligibility {
  const status = raw?.status as string | undefined;
  const rawReasons = toArray(raw?.ineligibleReasons);
  const reasons: CheckinIneligibleReason[] = rawReasons.map((r) => {
    const reason = (r ?? {}) as Record<string, unknown>;
    return {
      code: Number(reason.code ?? 0),
      ...(reason.name ? { name: String(reason.name) } : {}),
      ...(reason.message ? { message: String(reason.message) } : {}),
      acceptanceInhibited: reason.acceptanceInhibited === true,
    };
  });
  const window = raw?.checkInTimeWindow as Record<string, string | undefined> | undefined;
  return {
    canCheckIn: status === 'eligible' && !isBlocked && !reasons.some(r => r.acceptanceInhibited),
    ...(status ? { status } : {}),
    isBlocked,
    ...(window?.open || window?.close
      ? {
          checkInWindow: {
            ...(window.open ? { open: window.open } : {}),
            ...(window.close ? { close: window.close } : {}),
          },
        }
      : {}),
    ineligibleReasons: reasons,
  };
}

function flattenAcceptance(raw: Record<string, unknown> | undefined): CheckinAcceptanceSummary {
  return {
    isAccepted: raw?.isAccepted === true,
    isPartial: raw?.isPartial === true,
    checkedInTravelerIds: toStringArray(raw?.checkedIn),
    notCheckedInTravelerIds: toStringArray(raw?.nonCheckedIn),
  };
}

export function getJourneyDetails(journeyId: string): Promise<CheckinPassthrough> {
  return repo.getJourneyDetails(journeyId);
}

export function getRegulatoryConfig(
  journeyId: string,
  travelerId: string,
  lastJourneyId?: string,
): Promise<CheckinPassthrough> {
  return repo.getRegulatoryConfig(journeyId, travelerId, lastJourneyId);
}

export function getRegulatoryDetails(
  journeyId: string,
  travelerId: string,
): Promise<CheckinPassthrough> {
  return repo.getRegulatoryDetails(journeyId, travelerId);
}

export function updateRegulatoryDetails(
  journeyId: string,
  travelerId: string,
  body: unknown,
): Promise<CheckinPassthrough> {
  return repo.updateRegulatoryDetails(journeyId, travelerId, body);
}

export async function acceptCheckin(journeyId: string): Promise<CheckinAcceptanceResult> {
  const raw = await repo.acceptCheckin(journeyId) as Record<string, unknown>;

  const topLevelErrors = toArray(raw.errors);
  if (topLevelErrors.length > 0) {
    return {
      outcome: 'rejected',
      acceptance: { isAccepted: false, isPartial: false, checkedInTravelerIds: [], notCheckedInTravelerIds: [] },
      errors: extractCheckinErrors(topLevelErrors),
    };
  }

  const acceptance = flattenAcceptance(raw.data as Record<string, unknown> | undefined);
  const outcome: CheckinOutcome = acceptance.isAccepted
    ? 'accepted'
    : acceptance.isPartial ? 'partial' : 'rejected';
  return { outcome, acceptance, errors: [] };
}

function extractCheckinErrors(topLevelErrors: unknown[]): CheckinAcceptanceError[] {
  const out: CheckinAcceptanceError[] = [];
  for (const e of topLevelErrors) {
    const err = (e ?? {}) as Record<string, unknown>;
    const debug = toArray(err.debug)[0] as Record<string, unknown> | undefined;
    const upstream = debug?.upstreamResponse as Record<string, Record<string, { errors?: unknown[] }>> | undefined;
    const upstreamBody = upstream?.['201']?.['application/json'] ?? upstream?.['200']?.['application/json'];
    const upstreamErrors = toArray(upstreamBody?.errors);

    if (upstreamErrors.length === 0) {
      out.push({
        kind: 'unknown',
        code: (err.code as string | number) ?? 'unknown',
        message: String(err.message ?? 'Check-in failed'),
      });
      continue;
    }

    for (const ue of upstreamErrors) {
      const upErr = (ue ?? {}) as Record<string, unknown>;
      const title = String(upErr.title ?? upErr.message ?? '');
      out.push({
        kind: classifyErrorKind(title),
        code: (upErr.code as string | number) ?? 'unknown',
        message: title || 'Check-in failed',
      });
    }
  }
  return out;
}

function classifyErrorKind(title: string): CheckinErrorKind {
  if (title.includes(`errorCode ${DSP_ERROR_CODES.duplicatePassport}`)) {
    return 'duplicate_passport';
  }
  if (title.includes(`errorCode ${DSP_ERROR_CODES.manualCheckRequired}`)) {
    return 'manual_check_required';
  }
  return 'unknown';
}

export function generateBoardingPass(journeyId: string): Promise<CheckinPassthrough> {
  return repo.generateBoardingPass(journeyId);
}

export function sendBoardingPassEmail(journeyId: string, email: string): Promise<CheckinPassthrough> {
  return repo.sendBoardingPassEmail(journeyId, email);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function toStringArray(value: unknown): string[] {
  return toArray(value).map(v => String(v));
}
