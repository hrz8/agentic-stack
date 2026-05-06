import type { StageProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';
import type { Stage } from './config';

import { Stage as CdkStage } from 'aws-cdk-lib';

import { TwaiStack } from './stack';
import { TwaiTenantStack, type AgentConfig } from './twai-tenant-stack';

interface TenantConfig {
  readonly slug: string;
  readonly agents: AgentConfig[];
}

const TENANTS: TenantConfig[] = [];

export class TwaiStage extends CdkStage {
  constructor(scope: Construct, stage: Stage, props: StageProps) {
    super(scope, stage, props);

    new TwaiStack(this, { stage });

    for (const tenant of TENANTS) {
      new TwaiTenantStack(this, `TwaiTenantStack-${tenant.slug}`, {
        stage,
        tenantSlug: tenant.slug,
        agents: tenant.agents,
      });
    }
  }
}
