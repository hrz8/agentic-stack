import type { TenantsRepository } from './repository';
import type {
  CreateTenantInput,
  TenantRecord,
  UpdateTenantPatch,
} from './types';

export class PostgresTenantsRepository implements TenantsRepository {
  async create(_input: CreateTenantInput): Promise<TenantRecord> {
    throw new Error('not implemented: PostgresTenantsRepository.create — see Epic 15');
  }

  async get(_tenantId: string): Promise<TenantRecord | null> {
    throw new Error('not implemented: PostgresTenantsRepository.get — see Epic 15');
  }

  async getBySlug(_slug: string): Promise<TenantRecord | null> {
    throw new Error('not implemented: PostgresTenantsRepository.getBySlug — see Epic 15');
  }

  async list(): Promise<TenantRecord[]> {
    throw new Error('not implemented: PostgresTenantsRepository.list — see Epic 15');
  }

  async update(_tenantId: string, _patch: UpdateTenantPatch): Promise<TenantRecord> {
    throw new Error('not implemented: PostgresTenantsRepository.update — see Epic 15');
  }

  async archive(_tenantId: string): Promise<void> {
    throw new Error('not implemented: PostgresTenantsRepository.archive — see Epic 15');
  }
}
