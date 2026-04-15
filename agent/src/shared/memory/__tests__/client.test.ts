import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryClient } from '../client.js';

const mockSend = vi.fn();

vi.mock('@aws-sdk/client-bedrock-agentcore', () => ({
  BedrockAgentCoreClient: class MockClient {
    send = mockSend;
  },
  CreateEventCommand: class MockCmd { constructor(public input: unknown) {} },
  ListEventsCommand: class MockCmd { constructor(public input: unknown) {} },
  RetrieveMemoryRecordsCommand: class MockCmd { constructor(public input: unknown) {} },
  DeleteEventCommand: class MockCmd { constructor(public input: unknown) {} },
}));

describe('memoryClient', () => {
  let client: MemoryClient;

  beforeEach(() => {
    mockSend.mockReset();
    client = new MemoryClient({ region: 'us-east-1' });
  });

  describe('createEvent', () => {
    it('should send CreateEventCommand', async () => {
      mockSend.mockResolvedValueOnce({ event: { eventId: 'evt-1' } });

      const result = await client.createEvent({
        memoryId: 'mem-1',
        actorId: 'actor-1',
        sessionId: 'session-1',
        eventTimestamp: new Date('2025-01-01'),
        payload: [{ conversational: { content: { text: 'hello' }, role: 'USER' } }],
      });

      expect(mockSend).toHaveBeenCalledOnce();
      expect(result.event?.eventId).toBe('evt-1');
    });
  });

  describe('listEvents', () => {
    it('should return events from single page', async () => {
      mockSend.mockResolvedValueOnce({
        events: [
          { eventId: 'evt-1', payload: [] },
          { eventId: 'evt-2', payload: [] },
        ],
        nextToken: undefined,
      });

      const events = await client.listEvents({
        memoryId: 'mem-1',
        actorId: 'actor-1',
        sessionId: 'session-1',
      });

      expect(events).toHaveLength(2);
      expect(mockSend).toHaveBeenCalledOnce();
    });

    it('should auto-paginate across multiple pages', async () => {
      mockSend
        .mockResolvedValueOnce({
          events: [{ eventId: 'evt-1' }],
          nextToken: 'page2',
        })
        .mockResolvedValueOnce({
          events: [{ eventId: 'evt-2' }],
          nextToken: undefined,
        });

      const events = await client.listEvents({
        memoryId: 'mem-1',
        actorId: 'actor-1',
        sessionId: 'session-1',
      });

      expect(events).toHaveLength(2);
      expect(mockSend).toHaveBeenCalledTimes(2);
    });

    it('should respect maxResults limit', async () => {
      mockSend.mockResolvedValueOnce({
        events: [{ eventId: 'evt-1' }],
        nextToken: 'page2',
      });

      const events = await client.listEvents({
        memoryId: 'mem-1',
        actorId: 'actor-1',
        sessionId: 'session-1',
        maxResults: 1,
      });

      expect(events).toHaveLength(1);
      expect(mockSend).toHaveBeenCalledOnce();
    });
  });

  describe('retrieveMemoryRecords', () => {
    it('should return memory record summaries', async () => {
      mockSend.mockResolvedValueOnce({
        memoryRecordSummaries: [
          { memoryRecordId: 'rec-1', content: { text: 'User prefers metric' }, score: 0.9 },
        ],
      });

      const records = await client.retrieveMemoryRecords({
        memoryId: 'mem-1',
        namespace: 'semantic',
        searchQuery: 'temperature preference',
        topK: 5,
      });

      expect(records).toHaveLength(1);
      expect(records[0]?.content?.text).toBe('User prefers metric');
    });

    it('should return empty array when no results', async () => {
      mockSend.mockResolvedValueOnce({ memoryRecordSummaries: undefined });

      const records = await client.retrieveMemoryRecords({
        memoryId: 'mem-1',
        namespace: 'semantic',
        searchQuery: 'hello',
      });

      expect(records).toEqual([]);
    });
  });

  describe('deleteEvent', () => {
    it('should send DeleteEventCommand', async () => {
      mockSend.mockResolvedValueOnce({});

      await client.deleteEvent({
        memoryId: 'mem-1',
        actorId: 'actor-1',
        sessionId: 'session-1',
        eventId: 'evt-1',
      });

      expect(mockSend).toHaveBeenCalledOnce();
    });
  });
});
