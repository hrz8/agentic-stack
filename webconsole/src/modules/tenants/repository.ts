import type {
  CreateTenantInput,
  TenantRecord,
  UpdateTenantPatch,
} from './types';

export interface TenantsRepository {
  create(input: CreateTenantInput): Promise<TenantRecord>;
  get(tenantId: string): Promise<TenantRecord | null>;
  getBySlug(slug: string): Promise<TenantRecord | null>;
  list(): Promise<TenantRecord[]>;
  update(tenantId: string, patch: UpdateTenantPatch): Promise<TenantRecord>;
  archive(tenantId: string): Promise<void>;
}
