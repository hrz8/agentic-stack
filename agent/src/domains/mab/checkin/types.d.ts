import type { MabApiEnvelope, MabApiErrorDetail, MabApiWarning } from '../shared/types.js';

export type CheckinPassthrough = MabApiEnvelope<unknown>;

export type JourneyTravelerSummary = {
  travelerId: string;
  passengerTypeCode?: string;
  name?: {
    title?: string;
    firstName?: string;
    lastName?: string;
  };
  email?: string;
};

export type JourneyFlightSummary = {
  airlineCode: string;
  flightNumber: string;
  origin: { airportCode?: string; cityName?: string };
  destination: { airportCode?: string; cityName?: string };
  departure: { dateTime?: string; terminal?: string };
  arrival: { dateTime?: string; terminal?: string };
  status?: string;
  flightStatus?: string;
};

export type CheckinIneligibleReason = {
  code: number;
  name?: string;
  message?: string;
  acceptanceInhibited: boolean;
};

export type CheckinEligibility = {
  canCheckIn: boolean;
  status?: string;
  isBlocked: boolean;
  checkInWindow?: { open?: string; close?: string };
  ineligibleReasons: CheckinIneligibleReason[];
};

export type CheckinAcceptanceSummary = {
  isAccepted: boolean;
  isPartial: boolean;
  checkedInTravelerIds: string[];
  notCheckedInTravelerIds: string[];
};

export type JourneyRetrievalResult = {
  journeyId: string;
  travelers: JourneyTravelerSummary[];
  flights: JourneyFlightSummary[];
  eligibility: CheckinEligibility;
  acceptance: CheckinAcceptanceSummary;
};

export type CheckinErrorKind
  = | 'duplicate_passport' // 27868 — passport already in another booking
    | 'manual_check_required' // 17832 — system blocks online check-in, airport counter required
    | 'unknown';

export type CheckinAcceptanceError = {
  kind: CheckinErrorKind;
  code: string | number;
  message: string;
};

export type CheckinOutcome = 'accepted' | 'partial' | 'rejected';

export type CheckinAcceptanceResult = {
  outcome: CheckinOutcome;
  acceptance: CheckinAcceptanceSummary;
  errors: CheckinAcceptanceError[];
};

export type { MabApiErrorDetail, MabApiWarning };
