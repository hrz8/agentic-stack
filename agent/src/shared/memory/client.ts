import type {
  CreateEventInput,
  CreateEventOutput,
  Event as MemoryEvent,
  MemoryRecordSummary,
  PayloadType,
} from '@aws-sdk/client-bedrock-agentcore';
import type { EventMetadataFilterExpression } from './filters.js';

import {
  BedrockAgentCoreClient,
  CreateEventCommand,
  DeleteEventCommand,
  ListEventsCommand,
  RetrieveMemoryRecordsCommand,
} from '@aws-sdk/client-bedrock-agentcore';

import { MAX_FETCH_ALL_RESULTS } from './constants.js';

export type MemoryClientConfig = {
  region: string;
};

export class MemoryClient {
  private readonly _client: BedrockAgentCoreClient;

  constructor(config: MemoryClientConfig) {
    this._client = new BedrockAgentCoreClient({ region: config.region });
  }

  async createEvent(params: {
    memoryId: string;
    actorId: string;
    sessionId: string;
    eventTimestamp: Date;
    payload: PayloadType[];
    metadata?: Record<string, { stringValue: string }>;
  }): Promise<CreateEventOutput> {
    const input: CreateEventInput = {
      memoryId: params.memoryId,
      actorId: params.actorId,
      sessionId: params.sessionId,
      eventTimestamp: params.eventTimestamp,
      payload: params.payload,
      metadata: params.metadata,
    };
    return this._client.send(new CreateEventCommand(input));
  }

  /**
   * List events with auto-pagination up to maxResults.
   */
  async listEvents(params: {
    memoryId: string;
    actorId: string;
    sessionId: string;
    eventMetadata?: EventMetadataFilterExpression[];
    maxResults?: number;
    includePayloads?: boolean;
  }): Promise<MemoryEvent[]> {
    const limit = params.maxResults ?? MAX_FETCH_ALL_RESULTS;
    const allEvents: MemoryEvent[] = [];
    let nextToken: string | undefined;

    do {
      const response = await this._client.send(new ListEventsCommand({
        memoryId: params.memoryId,
        actorId: params.actorId,
        sessionId: params.sessionId,
        includePayloads: params.includePayloads ?? true,
        filter: params.eventMetadata
          ? { eventMetadata: params.eventMetadata }
          : undefined,
        maxResults: Math.min(limit - allEvents.length, 100),
        nextToken,
      }));

      if (response.events) {
        allEvents.push(...response.events);
      }
      nextToken = response.nextToken;
    } while (nextToken && allEvents.length < limit);

    return allEvents;
  }

  /**
   * Retrieve LTM memory records via semantic search.
   */
  async retrieveMemoryRecords(params: {
    memoryId: string;
    namespace: string;
    searchQuery: string;
    topK?: number;
    memoryStrategyId?: string;
  }): Promise<MemoryRecordSummary[]> {
    const response = await this._client.send(new RetrieveMemoryRecordsCommand({
      memoryId: params.memoryId,
      namespace: params.namespace,
      searchCriteria: {
        searchQuery: params.searchQuery,
        topK: params.topK,
        memoryStrategyId: params.memoryStrategyId,
      },
    }));

    return response.memoryRecordSummaries ?? [];
  }

  async deleteEvent(params: {
    memoryId: string;
    actorId: string;
    sessionId: string;
    eventId: string;
  }): Promise<void> {
    await this._client.send(new DeleteEventCommand(params));
  }
}
