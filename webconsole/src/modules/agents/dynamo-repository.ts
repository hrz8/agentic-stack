import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { ulid } from 'ulid';

import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import type { AgentsRepository } from './repository';
import type { AgentRecord, CreateAgentInput, UpdateAgentPatch } from './types';

export type DynamoAgentsRepositoryProps = {
  tableName: string;
  tenantIdIndexName?: string;
  client?: DynamoDBDocumentClient;
};

export class DynamoAgentsRepository implements AgentsRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;
  private readonly tenantIdIndex: string;

  constructor({ tableName, tenantIdIndexName, client }: DynamoAgentsRepositoryProps) {
    this.tableName = tableName;
    this.tenantIdIndex = tenantIdIndexName ?? 'TenantId';
    this.client = client ?? DynamoDBDocumentClient.from(new DynamoDBClient({}));
  }

  async create(input: CreateAgentInput): Promise<AgentRecord> {
    // (tenantId, slug) uniqueness lives in a separate reservation table — this repo only guards agentId collisions.
    const duplicate = await this.getBySlug(input.tenantId, input.slug);
    if (duplicate) {
      throw new AppError(
        ERROR_CODE.AGENT_DUPLICATE,
        `Agent slug already used in tenant: ${input.slug}`,
        409,
      );
    }
    const record: AgentRecord = {
      agentId: ulid(),
      tenantId: input.tenantId,
      name: input.name,
      slug: input.slug,
      agentRuntimeArn: input.agentRuntimeArn,
      agentRuntimeUrl: input.agentRuntimeUrl,
      kbId: input.kbId,
      docsBucket: input.docsBucket,
      docsPrefix: input.docsPrefix ?? '',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      createdBy: input.createdBy,
    };
    try {
      await this.client.send(new PutCommand({
        TableName: this.tableName,
        Item: record,
        ConditionExpression: 'attribute_not_exists(agentId)',
      }));
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        throw new AppError(ERROR_CODE.AGENT_DUPLICATE, 'Agent id collision', 409, { cause: err });
      }
      throw err;
    }
    return record;
  }

  async get(agentId: string): Promise<AgentRecord | null> {
    const out = await this.client.send(new GetCommand({
      TableName: this.tableName,
      Key: { agentId },
      ConsistentRead: true,
    }));
    return (out.Item as AgentRecord | undefined) ?? null;
  }

  async listForTenant(tenantId: string): Promise<AgentRecord[]> {
    const out = await this.client.send(new QueryCommand({
      TableName: this.tableName,
      IndexName: this.tenantIdIndex,
      KeyConditionExpression: 'tenantId = :tenantId',
      ExpressionAttributeValues: { ':tenantId': tenantId },
    }));
    return (out.Items ?? []) as AgentRecord[];
  }

  async getBySlug(tenantId: string, slug: string): Promise<AgentRecord | null> {
    // TODO(slug-gsi): add a (tenantId, slug) GSI; client-side filter is fine
    // while per-tenant agent count stays small. Do NOT add `Limit: 1` — DDB
    // applies Limit to items READ from the index BEFORE FilterExpression
    // runs, so it silently misses matches when the first row isn't the target.
    let exclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const out = await this.client.send(new QueryCommand({
        TableName: this.tableName,
        IndexName: this.tenantIdIndex,
        KeyConditionExpression: 'tenantId = :tenantId',
        FilterExpression: '#slug = :slug',
        ExpressionAttributeNames: { '#slug': 'slug' },
        ExpressionAttributeValues: { ':tenantId': tenantId, ':slug': slug },
        ExclusiveStartKey: exclusiveStartKey,
      }));
      if (out.Items && out.Items.length > 0) {
        return out.Items[0] as AgentRecord;
      }
      exclusiveStartKey = out.LastEvaluatedKey;
    } while (exclusiveStartKey);
    return null;
  }

  async update(agentId: string, patch: UpdateAgentPatch): Promise<AgentRecord> {
    const sets: string[] = [];
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    if (patch.name !== undefined) {
      sets.push('#name = :name');
      names['#name'] = 'name';
      values[':name'] = patch.name;
    }
    if (patch.agentRuntimeArn !== undefined) {
      sets.push('agentRuntimeArn = :agentRuntimeArn');
      values[':agentRuntimeArn'] = patch.agentRuntimeArn;
    }
    if (patch.agentRuntimeUrl !== undefined) {
      sets.push('agentRuntimeUrl = :agentRuntimeUrl');
      values[':agentRuntimeUrl'] = patch.agentRuntimeUrl;
    }
    if (patch.kbId !== undefined) {
      sets.push('kbId = :kbId');
      values[':kbId'] = patch.kbId;
    }
    if (patch.docsBucket !== undefined) {
      sets.push('docsBucket = :docsBucket');
      values[':docsBucket'] = patch.docsBucket;
    }
    if (patch.docsPrefix !== undefined) {
      sets.push('docsPrefix = :docsPrefix');
      values[':docsPrefix'] = patch.docsPrefix;
    }
    if (sets.length === 0) {
      const existing = await this.get(agentId);
      if (!existing) {
        throw new AppError(ERROR_CODE.AGENT_NOT_FOUND, `Agent not found: ${agentId}`, 404);
      }
      return existing;
    }
    try {
      const out = await this.client.send(new UpdateCommand({
        TableName: this.tableName,
        Key: { agentId },
        UpdateExpression: `SET ${sets.join(', ')}`,
        ExpressionAttributeNames: Object.keys(names).length > 0 ? names : undefined,
        ExpressionAttributeValues: values,
        ConditionExpression: 'attribute_exists(agentId)',
        ReturnValues: 'ALL_NEW',
      }));
      return out.Attributes as AgentRecord;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        throw new AppError(ERROR_CODE.AGENT_NOT_FOUND, `Agent not found: ${agentId}`, 404, { cause: err });
      }
      throw err;
    }
  }

  async archive(agentId: string): Promise<void> {
    try {
      await this.client.send(new UpdateCommand({
        TableName: this.tableName,
        Key: { agentId },
        UpdateExpression: 'SET #status = :archived',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':archived': 'ARCHIVED' },
        ConditionExpression: 'attribute_exists(agentId)',
      }));
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        return;
      }
      throw err;
    }
  }
}
