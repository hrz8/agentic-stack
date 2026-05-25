import type { DocumentsRepository } from './repository';
import type { DocumentRecord } from './types';

export class InMemoryDocumentsRepository implements DocumentsRepository {
  private readonly byAgentKey: Map<string, DocumentRecord[]>;

  constructor(seed: DocumentRecord[] = []) {
    this.byAgentKey = new Map();
    for (const doc of seed) {
      const key = `${doc.tenantId}/${doc.agentId}`;
      const list = this.byAgentKey.get(key) ?? [];
      list.push(doc);
      this.byAgentKey.set(key, list);
    }
  }

  async listForAgent(tenantId: string, agentId: string): Promise<DocumentRecord[]> {
    return this.byAgentKey.get(`${tenantId}/${agentId}`) ?? [];
  }
}
