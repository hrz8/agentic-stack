// Module registries own repo singletons; service singletons live here so
// cross-module wiring doesn't create import cycles between those registries.
import { AWS_REGION } from '#/server/_lib/config';

import { getAgentsRepository } from './agents/registry';
import { AgentsService } from './agents/service';
import { getAuditRepository } from './audit/registry';
import { AuditService } from './audit/service';
import { getDocumentsRepository } from './documents/registry';
import { getMembersRepository } from './members/registry';
import { getTenantsRepository } from './tenants/registry';
import { TenantsService } from './tenants/service';

let tenantsServiceSingleton: TenantsService | undefined;
let agentsServiceSingleton: AgentsService | undefined;
let auditServiceSingleton: AuditService | undefined;

export function getTenantsService(): TenantsService {
  if (tenantsServiceSingleton) {
    return tenantsServiceSingleton;
  }
  tenantsServiceSingleton = new TenantsService({
    tenants: getTenantsRepository(),
    agents: getAgentsRepository(),
    members: getMembersRepository(),
    documents: getDocumentsRepository(),
  });
  return tenantsServiceSingleton;
}

export function getAgentsService(): AgentsService {
  if (agentsServiceSingleton) {
    return agentsServiceSingleton;
  }
  agentsServiceSingleton = new AgentsService({
    tenants: getTenantsRepository(),
    agents: getAgentsRepository(),
    awsRegion: AWS_REGION,
  });
  return agentsServiceSingleton;
}

export function getAuditService(): AuditService {
  if (auditServiceSingleton) {
    return auditServiceSingleton;
  }
  auditServiceSingleton = new AuditService(getAuditRepository(), getTenantsService());
  return auditServiceSingleton;
}

export function __setTenantsService(svc: TenantsService | undefined): void {
  tenantsServiceSingleton = svc;
}

export function __setAgentsService(svc: AgentsService | undefined): void {
  agentsServiceSingleton = svc;
}

export function __setAuditService(svc: AuditService | undefined): void {
  auditServiceSingleton = svc;
}
