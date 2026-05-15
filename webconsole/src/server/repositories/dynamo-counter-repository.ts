import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';

import type { CounterRepository } from './counter-repository';

export type DynamoCounterRepositoryProps = {
  tableName: string;
  client?: DynamoDBDocumentClient;
};

export class DynamoCounterRepository implements CounterRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor({ tableName, client }: DynamoCounterRepositoryProps) {
    this.tableName = tableName;
    this.client = client ?? DynamoDBDocumentClient.from(new DynamoDBClient({}));
  }

  async get(id: string): Promise<number> {
    const out = await this.client.send(new GetCommand({
      TableName: this.tableName,
      Key: { id },
      ConsistentRead: true,
    }));
    const count = out.Item?.count;
    return typeof count === 'number' ? count : 0;
  }

  async bump(id: string, delta: number): Promise<number> {
    const out = await this.client.send(new UpdateCommand({
      TableName: this.tableName,
      Key: { id },
      UpdateExpression: 'ADD #count :delta SET #updatedAt = :now',
      ExpressionAttributeNames: {
        '#count': 'count',
        '#updatedAt': 'updatedAt',
      },
      ExpressionAttributeValues: {
        ':delta': delta,
        ':now': new Date().toISOString(),
      },
      ReturnValues: 'UPDATED_NEW',
    }));
    const next = out.Attributes?.count;
    if (typeof next !== 'number') {
      throw new Error('UpdateCommand did not return a numeric count');
    }
    return next;
  }
}
