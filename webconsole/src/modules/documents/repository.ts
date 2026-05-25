import type { DocumentRecord } from './types';

export interface DocumentsRepository {
  listForAgent(tenantId: string, agentId: string): Promise<DocumentRecord[]>;
}
