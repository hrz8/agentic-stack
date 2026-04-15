import type { AbstractAgent, BaseEvent, RunAgentInput, RunStartedEvent } from '@ag-ui/client';

import type {
  AgentRunnerConnectRequest,
  AgentRunnerIsRunningRequest,
  AgentRunnerRunRequest,
  AgentRunnerStopRequest,
} from '@copilotkit/runtime/v2';
import type { Observable } from 'rxjs';
import { compactEvents, EventType } from '@ag-ui/client';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { AgentRunner, finalizeRunEvents } from '@copilotkit/runtime/v2';
import { ReplaySubject } from 'rxjs';

type ActiveConnection = {
  subject: ReplaySubject<BaseEvent>;
  agent?: AbstractAgent;
  runSubject?: ReplaySubject<BaseEvent>;
  currentEvents?: BaseEvent[];
  stopRequested?: boolean;
};

const ACTIVE_CONNECTIONS = new Map<string, ActiveConnection>();

export type DynamoDbRunnerOptions = {
  tableName: string;
  region?: string;
};

/**
 * DynamoDB-backed AgentRunner for serverless (Lambda) deployments.
 *
 * Table schema (single-table):
 *   PK: threadId (String)
 *   SK: "RUN#<runId>" or "STATE" (String)
 *
 * RUN item: { threadId, SK, runId, parentRunId, events (JSON), input (JSON), createdAt }
 * STATE item: { threadId, SK: "STATE", isRunning, currentRunId, updatedAt }
 */
export class DynamoDbRunner extends AgentRunner {
  private client: DynamoDBDocumentClient;
  private tableName: string;

  constructor(options: DynamoDbRunnerOptions) {
    super();
    this.tableName = options.tableName;
    this.client = DynamoDBDocumentClient.from(
      new DynamoDBClient({ region: options.region }),
      { marshallOptions: { removeUndefinedValues: true } },
    );
  }

  private async storeRun(threadId: string, runId: string, events: BaseEvent[], input: RunAgentInput, parentRunId?: string | null): Promise<void> {
    const compacted = compactEvents(events);
    await this.client.send(new PutCommand({
      TableName: this.tableName,
      Item: {
        threadId,
        SK: `RUN#${runId}`,
        runId,
        parentRunId: parentRunId ?? null,
        events: JSON.stringify(compacted),
        input: JSON.stringify(input),
        createdAt: Date.now(),
      },
    }));
  }

  private async getHistoricRuns(threadId: string): Promise<Array<{ runId: string; events: BaseEvent[]; createdAt: number }>> {
    const result = await this.client.send(new QueryCommand({
      TableName: this.tableName,
      KeyConditionExpression: 'threadId = :tid AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: {
        ':tid': threadId,
        ':prefix': 'RUN#',
      },
    }));

    return (result.Items ?? [])
      .map(item => ({
        runId: item.runId as string,
        events: JSON.parse(item.events as string) as BaseEvent[],
        createdAt: item.createdAt as number,
      }))
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  private async getLatestRunId(threadId: string): Promise<string | null> {
    const runs = await this.getHistoricRuns(threadId);
    return runs.length > 0 ? runs.at(-1)!.runId : null;
  }

  private async setRunState(threadId: string, isRunning: boolean, runId?: string): Promise<void> {
    await this.client.send(new PutCommand({
      TableName: this.tableName,
      Item: {
        threadId,
        SK: 'STATE',
        isRunning,
        currentRunId: runId ?? null,
        updatedAt: Date.now(),
      },
    }));
  }

  private async getRunState(threadId: string): Promise<{ isRunning: boolean; currentRunId: string | null }> {
    const result = await this.client.send(new QueryCommand({
      TableName: this.tableName,
      KeyConditionExpression: 'threadId = :tid AND SK = :sk',
      ExpressionAttributeValues: {
        ':tid': threadId,
        ':sk': 'STATE',
      },
    }));

    const item = result.Items?.[0];
    return {
      isRunning: item?.isRunning === true,
      currentRunId: (item?.currentRunId as string) ?? null,
    };
  }

  private async collectHistoricMessageIds(threadId: string): Promise<Set<string>> {
    const ids = new Set<string>();
    for (const run of await this.getHistoricRuns(threadId)) {
      for (const event of run.events) {
        if ('messageId' in event && typeof event.messageId === 'string') {
          ids.add(event.messageId);
        }
        if (event.type === EventType.RUN_STARTED) {
          for (const msg of (event as RunStartedEvent).input?.messages ?? []) {
            ids.add(msg.id);
          }
        }
      }
    }
    return ids;
  }

  run(request: AgentRunnerRunRequest): Observable<BaseEvent> {
    const { threadId, agent, input } = request;

    const runSubject = new ReplaySubject<BaseEvent>(Infinity);
    const nextSubject = new ReplaySubject<BaseEvent>(Infinity);
    const currentRunEvents: BaseEvent[] = [];

    const emit = (event: BaseEvent) => {
      runSubject.next(event);
      nextSubject.next(event);
      currentRunEvents.push(event);
    };

    const runAgent = async () => {
      const runState = await this.getRunState(threadId);
      if (runState.isRunning) {
        throw new Error('Thread already running');
      }

      await this.setRunState(threadId, true, input.runId);

      const historicMessageIds = await this.collectHistoricMessageIds(threadId);
      const parentRunId = await this.getLatestRunId(threadId);

      const prevConnection = ACTIVE_CONNECTIONS.get(threadId);
      ACTIVE_CONNECTIONS.set(threadId, {
        subject: nextSubject,
        agent,
        runSubject,
        currentEvents: currentRunEvents,
        stopRequested: false,
      });

      if (prevConnection?.subject) {
        prevConnection.subject.subscribe({ next: e => nextSubject.next(e) });
      }

      const doFinalize = async (stopRequested: boolean) => {
        const appended = finalizeRunEvents(currentRunEvents, { stopRequested });
        for (const e of appended) {
          runSubject.next(e);
          nextSubject.next(e);
        }

        if (currentRunEvents.length > 0) {
          await this.storeRun(threadId, input.runId, currentRunEvents, input, parentRunId);
        }

        await this.setRunState(threadId, false);
        ACTIVE_CONNECTIONS.delete(threadId);
        runSubject.complete();
        nextSubject.complete();
      };

      try {
        await agent.runAgent(input, {
          onEvent: ({ event }: { event: BaseEvent }) => {
            let processed = event;
            if (event.type === EventType.RUN_STARTED && !(event as RunStartedEvent).input) {
              const sanitized = input.messages?.filter(m => !historicMessageIds.has(m.id));
              processed = { ...event, input: { ...input, ...(sanitized ? { messages: sanitized } : {}) } } as BaseEvent;
            }
            emit(processed);
          },
          onRunStartedEvent: () => {
            for (const msg of input.messages ?? []) {
              historicMessageIds.add(msg.id);
            }
          },
        });
        await doFinalize(ACTIVE_CONNECTIONS.get(threadId)?.stopRequested ?? false);
      } catch {
        await doFinalize(ACTIVE_CONNECTIONS.get(threadId)?.stopRequested ?? false);
      }
    };

    runAgent();
    return runSubject.asObservable();
  }

  connect(request: AgentRunnerConnectRequest): Observable<BaseEvent> {
    const connectionSubject = new ReplaySubject<BaseEvent>(Infinity);

    const loadAndEmit = async () => {
      const allEvents: BaseEvent[] = [];
      for (const run of await this.getHistoricRuns(request.threadId)) {
        allEvents.push(...run.events);
      }

      const compacted = compactEvents(allEvents);
      const emittedIds = new Set<string>();

      for (const event of compacted) {
        connectionSubject.next(event);
        if ('messageId' in event && typeof event.messageId === 'string') {
          emittedIds.add(event.messageId);
        }
      }

      const active = ACTIVE_CONNECTIONS.get(request.threadId);
      if (active && active.stopRequested !== undefined) {
        active.subject.subscribe({
          next: (event) => {
            if ('messageId' in event && typeof event.messageId === 'string' && emittedIds.has(event.messageId)) {
              return;
            }
            connectionSubject.next(event);
          },
          complete: () => connectionSubject.complete(),
          error: err => connectionSubject.error(err),
        });
      } else {
        connectionSubject.complete();
      }
    };

    loadAndEmit();
    return connectionSubject.asObservable();
  }

  isRunning(request: AgentRunnerIsRunningRequest): Promise<boolean> {
    return this.getRunState(request.threadId).then(s => s.isRunning);
  }

  stop(request: AgentRunnerStopRequest): Promise<boolean | undefined> {
    const connection = ACTIVE_CONNECTIONS.get(request.threadId);
    if (!connection?.agent || connection.stopRequested) {
      return Promise.resolve(false);
    }

    connection.stopRequested = true;

    return this.setRunState(request.threadId, false).then(() => {
      try {
        connection.agent!.abortRun();
        return true;
      } catch {
        connection.stopRequested = false;
        return false;
      }
    });
  }
}
