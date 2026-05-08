import type { JSONValue } from '@strands-agents/sdk';

import { tool } from '@strands-agents/sdk';
import { z } from 'zod';

import * as checkinService from '../../../domains/mab/checkin/service.js';
import { AppError } from '../../../shared/errors.js';
import { JourneyId, TravelerId } from './schemas.js';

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

export const retrieveJourneyTool = tool({
  name: 'retrieve_journey',
  description: 'STEP 1 of check-in. Look up journeys eligible for check-in using the booking reference (PNR, 6 chars) and passenger last name. Returns journeyId (long alphanumeric string — NOT the PNR) and travelerIds required by subsequent check-in tools.',
  inputSchema: z.object({
    requestBody: z.object({
      orderLocator: z.string().min(1).describe('Booking reference / PNR, 6 chars (e.g. "DY9YIA").'),
      lastName: z.string().min(1).describe('Last name of a passenger, must match the booking exactly.'),
      firstName: z.string().optional().describe('Optional first name for disambiguation.'),
    }),
  }),
  callback: input => jsonResult(checkinService.retrieveJourney(input.requestBody)),
});

export const getJourneyDetailsTool = tool({
  name: 'get_journey_details',
  description: 'Retrieve comprehensive journey info (flights, travelers, eligibility). Useful after retrieve_journey to show the user a full summary.',
  inputSchema: z.object({
    journeyId: JourneyId,
  }),
  callback: input => jsonResult(checkinService.getJourneyDetails(input.journeyId)),
});

export const getRegulatoryConfigTool = tool({
  name: 'get_regulatory_config',
  description: 'Get the schema/rules for regulatory details for a traveler (what fields are possible and their validation rules). Optional — usually you can start with get_regulatory_details.',
  inputSchema: z.object({
    journeyId: JourneyId,
    travelerId: TravelerId,
    lastJourneyId: z.string().optional().describe('Optional ID of the last journey in the trip (affects expiry rules).'),
  }),
  callback: input => jsonResult(checkinService.getRegulatoryConfig(
    input.journeyId,
    input.travelerId,
    input.lastJourneyId,
  )),
});

export const getRegulatoryDetailsTool = tool({
  name: 'get_regulatory_details',
  description: 'Check which regulatory fields (passport, visa, address, etc.) are complete or missing for a traveler. Fields without a "value" property are MISSING and must be filled before accept_checkin.',
  inputSchema: z.object({
    journeyId: JourneyId,
    travelerId: TravelerId,
  }),
  callback: input => jsonResult(checkinService.getRegulatoryDetails(input.journeyId, input.travelerId)),
});

const RegulatorySection = z.record(z.string(), z.any())
  .describe('Section payload — MUST include "detailsType" plus all required fields for that section.');

export const updateRegulatoryDetailsTool = tool({
  name: 'update_regulatory_details',
  description: 'Fill or update regulatory details for a traveler. Each section must include detailsType. Valid purposeOfVisit: "business", "immigration", "studies", "tourist" (NOT "tourism"), "work". US destinations require stateCode. Dates YYYY-MM-DD. Gender lowercase.',
  inputSchema: z.object({
    journeyId: JourneyId,
    travelerId: TravelerId,
    requestBody: z.object({
      nationalityInformation: RegulatorySection.optional(),
      countryInformation: RegulatorySection.optional(),
      personalDetails: RegulatorySection.optional(),
      travelDocument: RegulatorySection.optional(),
      destinationAddress: RegulatorySection.optional(),
      securityInformation: RegulatorySection.optional(),
      additionalInformation: RegulatorySection.optional(),
      visaInformation: RegulatorySection.optional(),
      greenCard: RegulatorySection.optional(),
      detailsToDecline: z.array(z.string()).optional(),
    }),
  }),
  callback: input => jsonResult(checkinService.updateRegulatoryDetails(
    input.journeyId,
    input.travelerId,
    input.requestBody,
  )),
});

export const acceptCheckinTool = tool({
  name: 'accept_checkin',
  description: 'Perform the actual check-in. MUST be called after all regulatory details are complete (statusCleared=true for every traveler). Uses PATCH. Common errors: 27868 (duplicate passport), 17832 (manual check required at airport).',
  inputSchema: z.object({
    journeyId: JourneyId,
  }),
  callback: input => jsonResult(checkinService.acceptCheckin(input.journeyId)),
});

export const generateBoardingPassTool = tool({
  name: 'generate_boarding_pass',
  description: 'Generate boarding passes for all passengers on a journey. Prerequisite: accept_checkin must have succeeded (isAccepted=true).',
  inputSchema: z.object({
    journeyId: JourneyId,
  }),
  callback: input => jsonResult(checkinService.generateBoardingPass(input.journeyId)),
});

export const sendBoardingPassEmailTool = tool({
  name: 'send_boarding_pass_email',
  description: 'Email all boarding passes for a journey to a specified address. Call after generate_boarding_pass.',
  inputSchema: z.object({
    journeyId: JourneyId,
    requestBody: z.object({
      email: z.email()
        .describe('Recipient email address.'),
    }),
  }),
  callback: input => jsonResult(checkinService.sendBoardingPassEmail(
    input.journeyId,
    input.requestBody.email,
  )),
});
