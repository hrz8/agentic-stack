import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { ulid } from 'ulid';

import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import type { TenantsRepository } from './repository';
import type {
  CreateTenantInput,
  TenantRecord,
  UpdateTenantPatch,
} from './types';

export type DynamoTenantsRepositoryProps = {
  tableName: string;
  client?: DynamoDBDocumentClient;
};

export class DynamoTenantsRepository implements TenantsRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor({ tableName, client }: DynamoTenantsRepositoryProps) {
    this.tableName = tableName;
    this.client = client ?? DynamoDBDocumentClient.from(new DynamoDBClient({}));
  }

  async create(input: CreateTenantInput): Promise<TenantRecord> {
    // Slug uniqueness lives in a separate reservation table — this repo only guards tenantId collisions.
    const record: TenantRecord = {
      tenantId: ulid(),
      name: input.name,
      slug: input.slug,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      createdBy: input.createdBy,
    };
    try {
      await this.client.send(new PutCommand({
        TableName: this.tableName,
        Item: record,
        ConditionExpression: 'attribute_not_exists(tenantId)',
      }));
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        throw new AppError(ERROR_CODE.TENANT_DUPLICATE, 'Tenant id collision', 409, { cause: err });
      }
      throw err;
    }
    return record;
  }

  async get(tenantId: string): Promise<TenantRecord | null> {
    const out = await this.client.send(new GetCommand({
      TableName: this.tableName,
      Key: { tenantId },
      ConsistentRead: true,
    }));
    return (out.Item as TenantRecord | undefined) ?? null;
  }

  async getBySlug(slug: string): Promise<TenantRecord | null> {
    // TODO(slug-gsi): add a slug GSI; scan-with-filter is fine while tenant
    // count stays small but is O(N). Do NOT add `Limit: 1` — DDB applies
    // Limit to SCANNED items, not FILTERED items, so it silently misses
    // matches when the first scanned row isn't the target.
    let exclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const out = await this.client.send(new ScanCommand({
        TableName: this.tableName,
        FilterExpression: '#slug = :slug',
        ExpressionAttributeNames: { '#slug': 'slug' },
        ExpressionAttributeValues: { ':slug': slug },
        ExclusiveStartKey: exclusiveStartKey,
      }));
      if (out.Items && out.Items.length > 0) {
        return out.Items[0] as TenantRecord;
      }
      exclusiveStartKey = out.LastEvaluatedKey;
    } while (exclusiveStartKey);
    return null;
  }

  async list(): Promise<TenantRecord[]> {
    const out = await this.client.send(new ScanCommand({ TableName: this.tableName }));
    return ((out.Items ?? []) as TenantRecord[]).sort((a, b) => a.tenantId.localeCompare(b.tenantId));
  }

  async update(tenantId: string, patch: UpdateTenantPatch): Promise<TenantRecord> {
    const sets: string[] = [];
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    if (patch.name !== undefined) {
      sets.push('#name = :name');
      names['#name'] = 'name';
      values[':name'] = patch.name;
    }
    if (sets.length === 0) {
      const existing = await this.get(tenantId);
      if (!existing) {
        throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, `Tenant not found: ${tenantId}`, 404);
      }
      return existing;
    }
    try {
      const out = await this.client.send(new UpdateCommand({
        TableName: this.tableName,
        Key: { tenantId },
        UpdateExpression: `SET ${sets.join(', ')}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ConditionExpression: 'attribute_exists(tenantId)',
        ReturnValues: 'ALL_NEW',
      }));
      return out.Attributes as TenantRecord;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        throw new AppError(ERROR_CODE.TENANT_NOT_FOUND, `Tenant not found: ${tenantId}`, 404, { cause: err });
      }
      throw err;
    }
  }

  async archive(tenantId: string): Promise<void> {
    try {
      await this.client.send(new UpdateCommand({
        TableName: this.tableName,
        Key: { tenantId },
        UpdateExpression: 'SET #status = :archived',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':archived': 'ARCHIVED' },
        ConditionExpression: 'attribute_exists(tenantId)',
      }));
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        return;
      }
      throw err;
    }
  }
}
