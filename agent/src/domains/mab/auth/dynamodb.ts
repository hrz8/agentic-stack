import type { CachedToken, TokenStore } from './tokenStore.js';

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';

export class DynamoDBStore implements TokenStore {
  private readonly doc: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(tableName: string, region: string) {
    this.tableName = tableName;
    this.doc = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));
  }

  async get(key: string): Promise<CachedToken | null> {
    const res = await this.doc.send(new GetCommand({
      TableName: this.tableName,
      Key: { tokenKey: key },
    }));
    const item = res.Item;
    if (!item || typeof item.token !== 'string' || typeof item.expiresAt !== 'number') {
      return null;
    }
    return { token: item.token, expiresAt: item.expiresAt * 1000 };
  }

  async set(key: string, value: CachedToken): Promise<void> {
    await this.doc.send(new PutCommand({
      TableName: this.tableName,
      Item: {
        tokenKey: key,
        token: value.token,
        expiresAt: Math.floor(value.expiresAt / 1000),
      },
    }));
  }
}
