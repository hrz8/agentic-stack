import { ulid } from 'ulid';

import type {
  InviteMemberInput,
  RegisterAgentInput,
  StoredTenant,
  TenantsRepository,
} from './repository';
import type { AgentSummary, Document, Member } from './types';

export class InMemoryTenantsRepository implements TenantsRepository {
  private readonly tenants: StoredTenant[];
  private readonly documents: Record<string, Document[]>;
  private readonly banner: string | null;

  constructor() {
    this.tenants = seedTenants();
    this.documents = seedDocuments();
    this.banner = seedBanner();
  }

  async list(): Promise<StoredTenant[]> {
    return this.tenants;
  }

  async get(slug: string): Promise<StoredTenant | null> {
    return this.tenants.find((t) => t.slug === slug) ?? null;
  }

  async listDocuments(tenantSlug: string, agentSlug: string): Promise<Document[]> {
    return this.documents[`${tenantSlug}/${agentSlug}`] ?? [];
  }

  async getBanner(): Promise<string | null> {
    return this.banner;
  }

  async registerTenant({
    name,
    slug,
  }: {
    name: string;
    slug: string;
  }): Promise<{ ok: false; reason: 'duplicate' } | { ok: true; tenant: StoredTenant }> {
    if (this.tenants.some((t) => t.slug === slug)) {
      return { ok: false, reason: 'duplicate' };
    }
    const tenant: StoredTenant = {
      slug,
      name,
      status: 'ACTIVE',
      agents: [],
      members: [],
    };
    this.tenants.push(tenant);
    return { ok: true, tenant };
  }

  async archiveTenant(slug: string): Promise<void> {
    const tenant = this.tenants.find((t) => t.slug === slug);
    if (tenant) {
      tenant.status = 'ARCHIVED';
    }
  }

  async registerAgent(input: RegisterAgentInput): Promise<
    | { ok: false; reason: 'tenant-not-found' | 'duplicate' }
    | { ok: true; agent: AgentSummary }
  > {
    const tenant = this.tenants.find((t) => t.slug === input.tenantSlug);
    if (!tenant) {
      return { ok: false, reason: 'tenant-not-found' };
    }
    if (tenant.agents.some((a) => a.slug === input.slug)) {
      return { ok: false, reason: 'duplicate' };
    }
    const agent: AgentSummary = {
      slug: input.slug,
      name: input.name,
      status: 'ACTIVE',
      agentId: input.agentId,
      runtimeArn: input.runtimeArn,
      runtimeUrl: input.runtimeUrl,
      kbId: input.kbId,
      docsBucket: input.docsBucket,
      docCount: 0,
      lastSyncStatus: null,
      lastSyncedAt: null,
    };
    tenant.agents.push(agent);
    return { ok: true, agent };
  }

  async archiveAgent(tenantSlug: string, agentSlug: string): Promise<void> {
    const tenant = this.tenants.find((t) => t.slug === tenantSlug);
    const agent = tenant?.agents.find((a) => a.slug === agentSlug);
    if (agent) {
      agent.status = 'ARCHIVED';
    }
  }

  async inviteMember(
    input: InviteMemberInput,
  ): Promise<
    { ok: false; reason: 'tenant-not-found' } | { ok: true; member: Member }
  > {
    const tenant = this.tenants.find((t) => t.slug === input.tenantSlug);
    if (!tenant) {
      return { ok: false, reason: 'tenant-not-found' };
    }
    const member: Member = {
      id: ulid(),
      email: input.email,
      role: input.role,
      joinedAt: new Date().toISOString().slice(0, 10),
    };
    tenant.members.push(member);
    return { ok: true, member };
  }

  async revokeMember(tenantSlug: string, memberId: string): Promise<void> {
    const tenant = this.tenants.find((t) => t.slug === tenantSlug);
    if (tenant) {
      tenant.members = tenant.members.filter((m) => m.id !== memberId);
    }
  }
}

// ── Seed data ───────────────────────────────────────────────────────────

function seedTenants(): StoredTenant[] {
  return [
    {
      slug: 'mab',
      name: 'MAB Booking',
      status: 'ACTIVE',
      agents: [
        {
          slug: 'booking',
          name: 'Booking Concierge',
          status: 'ACTIVE',
          agentId: '01HXYZAB73K2P9N5RFQXZJC8M',
          runtimeArn:
            'arn:aws:bedrock-agentcore:us-east-1:847291038475:runtime/mab-booking-prod',
          runtimeUrl: 'https://runtime.mab-booking.twai.aws/v1',
          kbId: 'KB-MAB-BK-7H2P',
          docsBucket: 'twai-mab-booking-docs-prod-847291038475',
          docCount: 14,
          lastSyncStatus: 'COMPLETE',
          lastSyncedAt: '2026-05-08T14:22:00Z',
        },
        {
          slug: 'support',
          name: 'Support Triage',
          status: 'ACTIVE',
          agentId: '01HXYZBC91Q4M2K8RFQ55J7LP',
          runtimeArn:
            'arn:aws:bedrock-agentcore:us-east-1:847291038475:runtime/mab-support-prod',
          runtimeUrl: 'https://runtime.mab-support.twai.aws/v1',
          kbId: 'KB-MAB-SP-3M9R',
          docsBucket: 'twai-mab-support-docs-prod-847291038475',
          docCount: 6,
          lastSyncStatus: 'COMPLETE',
          lastSyncedAt: '2026-05-07T11:08:00Z',
        },
      ],
      members: [
        { id: 'u1', email: 'alice@mab.example', role: 'admin', joinedAt: '2026-01-12' },
        { id: 'u2', email: 'bjorn@mab.example', role: 'uploader', joinedAt: '2026-02-04' },
        { id: 'u3', email: 'celia.ng@mab.example', role: 'uploader', joinedAt: '2026-03-19' },
        { id: 'u4', email: 'dom@trinitywizards.ai', role: 'admin', joinedAt: '2026-01-12' },
      ],
    },
    {
      slug: 'northwind',
      name: 'Northwind Realty',
      status: 'ACTIVE',
      agents: [
        {
          slug: 'leasing',
          name: 'Leasing Assistant',
          status: 'ACTIVE',
          agentId: '01HXYZDE82P1N3K7HFG44A8QM',
          runtimeArn:
            'arn:aws:bedrock-agentcore:us-east-1:847291038475:runtime/northwind-leasing-prod',
          runtimeUrl: 'https://runtime.northwind-leasing.twai.aws/v1',
          kbId: 'KB-NW-LS-2C5T',
          docsBucket: 'twai-northwind-leasing-docs-prod-847291038475',
          docCount: 22,
          lastSyncStatus: 'RUNNING',
          lastSyncedAt: '2026-05-09T09:14:00Z',
        },
      ],
      members: [
        { id: 'u5', email: 'marcus@northwind.example', role: 'admin', joinedAt: '2026-02-01' },
        { id: 'u6', email: 'renata@northwind.example', role: 'uploader', joinedAt: '2026-02-08' },
      ],
    },
    {
      slug: 'harbor-hospitality',
      name: 'Harbor Hospitality',
      status: 'ACTIVE',
      agents: [
        {
          slug: 'concierge',
          name: 'Front Desk',
          status: 'ACTIVE',
          agentId: '01HXYZGH72M4P9N6KFG09L8RT',
          runtimeArn:
            'arn:aws:bedrock-agentcore:us-east-1:847291038475:runtime/harbor-concierge-prod',
          runtimeUrl: 'https://runtime.harbor-concierge.twai.aws/v1',
          kbId: 'KB-HH-CO-9P3K',
          docsBucket: 'twai-harbor-concierge-docs-prod-847291038475',
          docCount: 0,
          lastSyncStatus: null,
          lastSyncedAt: null,
        },
      ],
      members: [
        { id: 'u7', email: 'ines@harbor.example', role: 'admin', joinedAt: '2026-04-22' },
      ],
    },
    {
      slug: 'lumiere-air',
      name: 'Lumière Air',
      status: 'ACTIVE',
      agents: [
        {
          slug: 'fares',
          name: 'Fare Rules',
          status: 'ACTIVE',
          agentId: '01HXYZJK22N4P9M6QFG09L8RR',
          runtimeArn:
            'arn:aws:bedrock-agentcore:us-east-1:847291038475:runtime/lumiere-fares-prod',
          runtimeUrl: 'https://runtime.lumiere-fares.twai.aws/v1',
          kbId: 'KB-LA-FR-4N2K',
          docsBucket: 'twai-lumiere-fares-docs-prod-847291038475',
          docCount: 31,
          lastSyncStatus: 'COMPLETE',
          lastSyncedAt: '2026-05-06T16:40:00Z',
        },
        {
          slug: 'ops',
          name: 'Ops Manuals',
          status: 'ACTIVE',
          agentId: '01HXYZLM62N3P8K7QFG09M5RR',
          runtimeArn:
            'arn:aws:bedrock-agentcore:us-east-1:847291038475:runtime/lumiere-ops-prod',
          runtimeUrl: 'https://runtime.lumiere-ops.twai.aws/v1',
          kbId: 'KB-LA-OP-7T4N',
          docsBucket: 'twai-lumiere-ops-docs-prod-847291038475',
          docCount: 18,
          lastSyncStatus: 'FAILED',
          lastSyncedAt: '2026-05-09T07:02:00Z',
        },
      ],
      members: [
        { id: 'u8', email: 'pierre@lumiere.example', role: 'admin', joinedAt: '2026-03-02' },
        { id: 'u9', email: 'sofia@lumiere.example', role: 'uploader', joinedAt: '2026-03-04' },
        { id: 'u10', email: 'dom@trinitywizards.ai', role: 'uploader', joinedAt: '2026-03-02' },
      ],
    },
    {
      slug: 'kettle-co',
      name: 'Kettle & Co.',
      status: 'ARCHIVED',
      agents: [
        {
          slug: 'shop',
          name: 'Shop Helper',
          status: 'ARCHIVED',
          agentId: '01HXYZNP38K2M5N9QFG44L7RT',
          runtimeArn:
            'arn:aws:bedrock-agentcore:us-east-1:847291038475:runtime/kettle-shop-prod',
          runtimeUrl: 'https://runtime.kettle-shop.twai.aws/v1',
          kbId: 'KB-KT-SH-1N4P',
          docsBucket: 'twai-kettle-shop-docs-prod-847291038475',
          docCount: 9,
          lastSyncStatus: 'COMPLETE',
          lastSyncedAt: '2025-11-14T08:11:00Z',
        },
      ],
      members: [
        { id: 'u11', email: 'wren@kettle.example', role: 'admin', joinedAt: '2025-08-12' },
      ],
    },
  ];
}

function seedDocuments(): Record<string, Document[]> {
  return {
    'mab/booking': [
      { id: 'd1', filename: 'fare-rules-2026.pdf', size: '2.4 MB', uploader: 'alice@mab.example', lastIngestedAt: '2026-05-08T14:22:00Z' },
      { id: 'd2', filename: 'cancellation-policy.docx', size: '184 KB', uploader: 'alice@mab.example', lastIngestedAt: '2026-05-08T14:22:00Z' },
      { id: 'd3', filename: 'loyalty-tiers.md', size: '12 KB', uploader: 'bjorn@mab.example', lastIngestedAt: '2026-05-08T14:22:00Z' },
      { id: 'd4', filename: 'FAQ-bookings.pdf', size: '1.1 MB', uploader: 'celia.ng@mab.example', lastIngestedAt: '2026-05-08T14:22:00Z' },
      { id: 'd5', filename: 'destinations-eu.pdf', size: '8.9 MB', uploader: 'alice@mab.example', lastIngestedAt: '2026-05-08T14:22:00Z' },
      { id: 'd6', filename: 'destinations-asia.pdf', size: '11.3 MB', uploader: 'alice@mab.example', lastIngestedAt: '2026-05-08T14:22:00Z' },
      { id: 'd7', filename: 'operating-hours.txt', size: '2 KB', uploader: 'bjorn@mab.example', lastIngestedAt: '2026-04-22T11:00:00Z' },
      { id: 'd8', filename: 'agent-tone-guide.md', size: '8 KB', uploader: 'celia.ng@mab.example', lastIngestedAt: '2026-04-22T11:00:00Z' },
    ],
    'mab/support': [
      { id: 's1', filename: 'macros-2026.md', size: '24 KB', uploader: 'celia.ng@mab.example', lastIngestedAt: '2026-05-07T11:08:00Z' },
      { id: 's2', filename: 'escalation-tree.pdf', size: '640 KB', uploader: 'alice@mab.example', lastIngestedAt: '2026-05-07T11:08:00Z' },
      { id: 's3', filename: 'refund-rules.docx', size: '190 KB', uploader: 'alice@mab.example', lastIngestedAt: '2026-05-07T11:08:00Z' },
    ],
    'northwind/leasing': [
      { id: 'n1', filename: 'lease-template-residential.docx', size: '210 KB', uploader: 'renata@northwind.example', lastIngestedAt: '2026-05-04T10:00:00Z' },
      { id: 'n2', filename: 'lease-template-commercial.docx', size: '320 KB', uploader: 'renata@northwind.example', lastIngestedAt: '2026-05-04T10:00:00Z' },
      { id: 'n3', filename: 'neighbourhood-guides.pdf', size: '14.2 MB', uploader: 'marcus@northwind.example', lastIngestedAt: '2026-05-04T10:00:00Z' },
    ],
    'harbor-hospitality/concierge': [],
    'lumiere-air/fares': [
      { id: 'l1', filename: 'fare-rules-economy.pdf', size: '3.4 MB', uploader: 'sofia@lumiere.example', lastIngestedAt: '2026-05-06T16:40:00Z' },
      { id: 'l2', filename: 'fare-rules-business.pdf', size: '2.1 MB', uploader: 'sofia@lumiere.example', lastIngestedAt: '2026-05-06T16:40:00Z' },
    ],
    'lumiere-air/ops': [
      { id: 'lo1', filename: 'ops-manual-v18.pdf', size: '44 MB', uploader: 'pierre@lumiere.example', lastIngestedAt: '2026-05-02T09:00:00Z' },
      { id: 'lo2', filename: 'weather-procedures.pdf', size: '8 MB', uploader: 'pierre@lumiere.example', lastIngestedAt: '2026-05-02T09:00:00Z' },
    ],
  };
}

function seedBanner(): string | null {
  return 'Sync KB jobs may be slower than usual — backend maintenance window through 18:00 UTC.';
}
