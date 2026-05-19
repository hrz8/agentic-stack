import { InMemoryTenantsRepository } from './in-memory-repository';
import type { TenantsRepository } from './repository';
import { TenantsService } from './service';

let tenantsRepoSingleton: TenantsRepository | undefined;
let tenantsServiceSingleton: TenantsService | undefined;

export function getTenantsRepository(): TenantsRepository {
  if (tenantsRepoSingleton) {
    return tenantsRepoSingleton;
  }
  tenantsRepoSingleton = new InMemoryTenantsRepository();
  return tenantsRepoSingleton;
}

export function getTenantsService(): TenantsService {
  if (tenantsServiceSingleton) {
    return tenantsServiceSingleton;
  }
  tenantsServiceSingleton = new TenantsService(getTenantsRepository());
  return tenantsServiceSingleton;
}

/** Test-only — swap singletons. */
export function __setTenantsRepository(repo: TenantsRepository | undefined): void {
  tenantsRepoSingleton = repo;
  tenantsServiceSingleton = undefined;
}

export function __setTenantsService(service: TenantsService | undefined): void {
  tenantsServiceSingleton = service;
}
