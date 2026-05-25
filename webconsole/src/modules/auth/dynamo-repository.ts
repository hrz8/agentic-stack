import { ConditionalCheckFailedException, DynamoDBClient, TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
} from '@aws-sdk/lib-dynamodb';
import { ulid } from 'ulid';

import type { UserRecord } from '#/modules/users/types';
import { AppError } from '#/shared/errors/app-error';
import { ERROR_CODE } from '#/shared/errors/error-codes';

import type {
  FindByExternalResult,
  LinkExternalIdentityCreatingUserInput,
  LinkIdentityInput,
  UserIdentitiesRepository,
  UserIdentityRecord,
} from './repository';

export type DynamoUserIdentitiesRepositoryProps = {
  identitiesTableName: string;
  usersTableName: string;
  providerExternalIdIndexName?: string;
  client?: DynamoDBDocumentClient;
};

export class DynamoUserIdentitiesRepository implements UserIdentitiesRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly identitiesTable: string;
  private readonly usersTable: string;
  private readonly providerExternalIdIndex: string;

  constructor(props: DynamoUserIdentitiesRepositoryProps) {
    this.identitiesTable = props.identitiesTableName;
    this.usersTable = props.usersTableName;
    this.providerExternalIdIndex = props.providerExternalIdIndexName ?? 'ProviderExternalId';
    this.client = props.client ?? DynamoDBDocumentClient.from(new DynamoDBClient({}));
  }

  async findByExternal({
    provider,
    externalId,
  }: {
    provider: string;
    externalId: string;
  }): Promise<FindByExternalResult | null> {
    const query = await this.client.send(new QueryCommand({
      TableName: this.identitiesTable,
      IndexName: this.providerExternalIdIndex,
      KeyConditionExpression: '#provider = :provider AND #externalId = :externalId',
      ExpressionAttributeNames: {
        '#provider': 'provider',
        '#externalId': 'externalId',
      },
      ExpressionAttributeValues: {
        ':provider': provider,
        ':externalId': externalId,
      },
      Limit: 1,
    }));
    const identity = query.Items?.[0] as UserIdentityRecord | undefined;
    if (!identity) {
      return null;
    }
    const userOut = await this.client.send(new QueryCommand({
      TableName: this.usersTable,
      KeyConditionExpression: 'userId = :userId',
      ExpressionAttributeValues: { ':userId': identity.userId },
      Limit: 1,
    }));
    const user = userOut.Items?.[0] as UserRecord | undefined;
    if (!user) {
      return null;
    }
    return { user, identity };
  }

  async linkIdentity(input: LinkIdentityInput): Promise<UserIdentityRecord> {
    const now = new Date().toISOString();
    const record: UserIdentityRecord = {
      userId: input.userId,
      provider: input.provider,
      externalId: input.externalId,
      externalEmail: input.externalEmail,
      linkedAt: now,
      lastSeenAt: now,
    };
    try {
      await this.client.send(new PutCommand({
        TableName: this.identitiesTable,
        Item: record,
        ConditionExpression: 'attribute_not_exists(userId) AND attribute_not_exists(#provider)',
        ExpressionAttributeNames: { '#provider': 'provider' },
      }));
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        throw new AppError(
          ERROR_CODE.USER_IDENTITY_LINKED,
          `Identity already linked: ${input.provider}/${input.externalId}`,
          409,
          { cause: err },
        );
      }
      throw err;
    }
    return record;
  }

  async listForUser(userId: string): Promise<UserIdentityRecord[]> {
    const out = await this.client.send(new QueryCommand({
      TableName: this.identitiesTable,
      KeyConditionExpression: 'userId = :userId',
      ExpressionAttributeValues: { ':userId': userId },
    }));
    return (out.Items ?? []) as UserIdentityRecord[];
  }

  async linkExternalIdentityCreatingUser(
    input: LinkExternalIdentityCreatingUserInput,
  ): Promise<{ user: UserRecord; identity: UserIdentityRecord }> {
    const now = new Date().toISOString();
    const user: UserRecord = {
      userId: ulid(),
      email: input.email,
      displayName: null,
      roleTier: input.roleTier,
      status: 'ACTIVE',
      createdAt: now,
    };
    const identity: UserIdentityRecord = {
      userId: user.userId,
      provider: input.provider,
      externalId: input.externalId,
      externalEmail: input.email,
      linkedAt: now,
      lastSeenAt: now,
    };
    try {
      await this.client.send(new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: this.usersTable,
              Item: user,
              ConditionExpression: 'attribute_not_exists(userId)',
            },
          },
          {
            Put: {
              TableName: this.identitiesTable,
              Item: identity,
              ConditionExpression: 'attribute_not_exists(userId) AND attribute_not_exists(#provider)',
              ExpressionAttributeNames: { '#provider': 'provider' },
            },
          },
        ],
      }));
    } catch (err) {
      if (err instanceof TransactionCanceledException) {
        throw new AppError(
          ERROR_CODE.USER_IDENTITY_LINKED,
          `Failed to atomically create user + identity for ${input.provider}/${input.externalId}`,
          409,
          { cause: err },
        );
      }
      throw err;
    }
    return { user, identity };
  }
}
