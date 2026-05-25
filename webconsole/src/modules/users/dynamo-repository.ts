import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  paginateScan,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { ulid } from 'ulid';

import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import type { UsersRepository } from './repository';
import type {
  CreateUserInput,
  ListUsersOptions,
  ListUsersPage,
  UpdateUserPatch,
  UserRecord,
} from './types';

export type DynamoUsersRepositoryProps = {
  tableName: string;
  emailIndexName?: string;
  client?: DynamoDBDocumentClient;
};

export class DynamoUsersRepository implements UsersRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;
  private readonly emailIndex: string;

  constructor({ tableName, emailIndexName, client }: DynamoUsersRepositoryProps) {
    this.tableName = tableName;
    this.emailIndex = emailIndexName ?? 'EmailIndex';
    this.client = client ?? DynamoDBDocumentClient.from(new DynamoDBClient({}));
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    const record: UserRecord = {
      userId: ulid(),
      email: input.email,
      displayName: input.displayName ?? null,
      roleTier: input.roleTier,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    };
    try {
      await this.client.send(new PutCommand({
        TableName: this.tableName,
        Item: record,
        ConditionExpression: 'attribute_not_exists(userId)',
      }));
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        throw new AppError(ERROR_CODE.USER_EMAIL_TAKEN, 'User id collision', 409, { cause: err });
      }
      throw err;
    }
    return record;
  }

  async get(userId: string): Promise<UserRecord | null> {
    const out = await this.client.send(new GetCommand({
      TableName: this.tableName,
      Key: { userId },
      ConsistentRead: true,
    }));
    return (out.Item as UserRecord | undefined) ?? null;
  }

  async getByEmail(email: string): Promise<UserRecord | null> {
    const out = await this.client.send(new QueryCommand({
      TableName: this.tableName,
      IndexName: this.emailIndex,
      KeyConditionExpression: '#email = :email',
      ExpressionAttributeNames: { '#email': 'email' },
      ExpressionAttributeValues: { ':email': email },
      Limit: 1,
    }));
    const item = out.Items?.[0];
    return (item as UserRecord | undefined) ?? null;
  }

  async list(options?: ListUsersOptions): Promise<ListUsersPage> {
    const limit = options?.limit ?? 100;
    const startKey = options?.cursor ? decodeCursor(options.cursor) : undefined;
    const items: UserRecord[] = [];
    let lastKey: Record<string, unknown> | undefined;
    for await (const page of paginateScan(
      { client: this.client, pageSize: limit },
      {
        TableName: this.tableName,
        ExclusiveStartKey: startKey,
      },
    )) {
      for (const item of page.Items ?? []) {
        items.push(item as UserRecord);
        if (items.length === limit) {
          lastKey = page.LastEvaluatedKey;
          break;
        }
      }
      if (items.length >= limit) {
        break;
      }
      lastKey = page.LastEvaluatedKey;
    }
    return { items, nextCursor: lastKey ? encodeCursor(lastKey) : null };
  }

  async update(userId: string, patch: UpdateUserPatch): Promise<UserRecord> {
    const sets: string[] = [];
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    if (patch.email !== undefined) {
      sets.push('#email = :email');
      names['#email'] = 'email';
      values[':email'] = patch.email;
    }
    if (patch.displayName !== undefined) {
      sets.push('#displayName = :displayName');
      names['#displayName'] = 'displayName';
      values[':displayName'] = patch.displayName;
    }
    if (patch.roleTier !== undefined) {
      sets.push('#roleTier = :roleTier');
      names['#roleTier'] = 'roleTier';
      values[':roleTier'] = patch.roleTier;
    }
    if (sets.length === 0) {
      const existing = await this.get(userId);
      if (!existing) {
        throw new AppError(ERROR_CODE.USER_NOT_FOUND, `User not found: ${userId}`, 404);
      }
      return existing;
    }
    try {
      const out = await this.client.send(new UpdateCommand({
        TableName: this.tableName,
        Key: { userId },
        UpdateExpression: `SET ${sets.join(', ')}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ConditionExpression: 'attribute_exists(userId)',
        ReturnValues: 'ALL_NEW',
      }));
      return out.Attributes as UserRecord;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        throw new AppError(ERROR_CODE.USER_NOT_FOUND, `User not found: ${userId}`, 404, { cause: err });
      }
      throw err;
    }
  }

  async archive(userId: string): Promise<void> {
    try {
      await this.client.send(new UpdateCommand({
        TableName: this.tableName,
        Key: { userId },
        UpdateExpression: 'SET #status = :archived',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':archived': 'ARCHIVED' },
        ConditionExpression: 'attribute_exists(userId)',
      }));
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        return;
      }
      throw err;
    }
  }
}

function encodeCursor(key: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(key), 'utf8').toString('base64url');
}

function decodeCursor(cursor: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as Record<string, unknown>;
}
