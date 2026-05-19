import type { AuditFilter, AuditRepository } from './repository';
import type { AuditEntry } from './types';

export class InMemoryAuditRepository implements AuditRepository {
  private readonly entries: AuditEntry[];

  constructor() {
    this.entries = seedAudit();
  }

  async list(filter: AuditFilter): Promise<AuditEntry[]> {
    return this.entries.filter(
      (r) =>
        (!filter.tenantSlug || r.tenant === filter.tenantSlug)
        && (!filter.agentSlug || r.agent === filter.agentSlug),
    );
  }
}

function seedAudit(): AuditEntry[] {
  return [
    { ts: '2026-05-09T11:14:08Z', actor: 'alice@mab.example', action: 'document.upload', target: 'fare-rules-2026.pdf', tenant: 'mab', agent: 'booking',
      payload: { filename: 'fare-rules-2026.pdf', size: 2516582, mime: 'application/pdf', agentId: '01HXYZAB73K2P9N5RFQXZJC8M' } },
    { ts: '2026-05-09T11:13:51Z', actor: 'alice@mab.example', action: 'kb.sync.trigger', target: 'KB-MAB-BK-7H2P', tenant: 'mab', agent: 'booking',
      payload: { kbId: 'KB-MAB-BK-7H2P', trigger: 'manual' } },
    { ts: '2026-05-09T10:42:11Z', actor: 'dom@trinitywizards.ai', action: 'member.invite', target: 'celia.ng@mab.example', tenant: 'mab', agent: null,
      payload: { invitee: 'celia.ng@mab.example', role: 'uploader' } },
    { ts: '2026-05-09T09:14:00Z', actor: 'renata@northwind.example', action: 'kb.sync.trigger', target: 'KB-NW-LS-2C5T', tenant: 'northwind', agent: 'leasing',
      payload: { kbId: 'KB-NW-LS-2C5T', trigger: 'manual' } },
    { ts: '2026-05-09T07:02:14Z', actor: 'pierre@lumiere.example', action: 'kb.sync.failed', target: 'KB-LA-OP-7T4N', tenant: 'lumiere-air', agent: 'ops',
      payload: { kbId: 'KB-LA-OP-7T4N', reason: 'Document ops-manual-v18.pdf exceeds the 50 MB ingestion limit. Split it before retrying.' } },
    { ts: '2026-05-08T14:22:08Z', actor: 'alice@mab.example', action: 'kb.sync.complete', target: 'KB-MAB-BK-7H2P', tenant: 'mab', agent: 'booking',
      payload: { docsProcessed: 14, durationSec: 184 } },
    { ts: '2026-05-08T14:18:02Z', actor: 'alice@mab.example', action: 'document.delete', target: 'deprecated-rules.pdf', tenant: 'mab', agent: 'booking',
      payload: { filename: 'deprecated-rules.pdf' } },
    { ts: '2026-05-07T11:09:42Z', actor: 'celia.ng@mab.example', action: 'document.upload', target: 'macros-2026.md', tenant: 'mab', agent: 'support',
      payload: { filename: 'macros-2026.md', size: 24576, mime: 'text/markdown' } },
    { ts: '2026-05-06T16:40:00Z', actor: 'sofia@lumiere.example', action: 'kb.sync.complete', target: 'KB-LA-FR-4N2K', tenant: 'lumiere-air', agent: 'fares',
      payload: { docsProcessed: 31, durationSec: 412 } },
    { ts: '2026-05-04T10:01:11Z', actor: 'marcus@northwind.example', action: 'member.role.change', target: 'renata@northwind.example', tenant: 'northwind', agent: null,
      payload: { from: 'admin', to: 'uploader' } },
    { ts: '2026-05-02T09:00:01Z', actor: 'dom@trinitywizards.ai', action: 'tenant.register', target: 'Lumière Air', tenant: 'lumiere-air', agent: null,
      payload: { tenantSlug: 'lumiere-air', name: 'Lumière Air' } },
    { ts: '2026-04-29T15:33:09Z', actor: 'dom@trinitywizards.ai', action: 'agent.register', target: 'Ops Manuals', tenant: 'lumiere-air', agent: 'ops',
      payload: { agentSlug: 'ops', name: 'Ops Manuals', source: 'cfn-prefill', stack: 'TwaiTenantStack-lumiere-air' } },
    { ts: '2026-04-22T11:00:00Z', actor: 'bjorn@mab.example', action: 'kb.sync.complete', target: 'KB-MAB-BK-7H2P', tenant: 'mab', agent: 'booking',
      payload: { docsProcessed: 8, durationSec: 121 } },
  ];
}
