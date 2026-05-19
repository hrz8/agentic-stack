import { DYNAMODB_DEMO_TABLE } from '#/server/_lib/config';

import { DynamoCounterRepository } from './dynamo-repository';
import type { CounterRepository } from './repository';
import { PlaygroundService } from './service';

let counterRepoSingleton: CounterRepository | undefined;
let playgroundServiceSingleton: PlaygroundService | undefined;

export function getCounterRepository(): CounterRepository {
  if (counterRepoSingleton) {
    return counterRepoSingleton;
  }
  counterRepoSingleton = new DynamoCounterRepository({ tableName: DYNAMODB_DEMO_TABLE });
  return counterRepoSingleton;
}

export function getPlaygroundService(): PlaygroundService {
  if (playgroundServiceSingleton) {
    return playgroundServiceSingleton;
  }
  playgroundServiceSingleton = new PlaygroundService(getCounterRepository());
  return playgroundServiceSingleton;
}

/** Test-only — swap singletons. */
export function __setCounterRepository(repo: CounterRepository | undefined): void {
  counterRepoSingleton = repo;
  playgroundServiceSingleton = undefined;
}

export function __setPlaygroundService(service: PlaygroundService | undefined): void {
  playgroundServiceSingleton = service;
}
