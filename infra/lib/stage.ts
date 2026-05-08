import type { StageProps } from 'aws-cdk-lib';
import type { Construct } from 'constructs';

import type { Stage } from './config.js';

import { Stage as CdkStage } from 'aws-cdk-lib';

import { TENANTS } from './tenants/index.js';
import { TwaiSharedStack } from './twai-shared-stack.js';
import { TwaiStack } from './twai-stack.js';
import { TwaiTenantStack } from './twai-tenant-stack.js';

export class TwaiStage extends CdkStage {
  constructor(scope: Construct, stage: Stage, props: StageProps) {
    super(scope, stage, props);

    const sharedStack = new TwaiSharedStack(this, { stage });
    const twaiStack = new TwaiStack(this, { stage, tenants: TENANTS });

    for (const tenant of TENANTS) {
      const tenantStack = new TwaiTenantStack(this, tenant.slug, {
        stage,
        tenantSlug: tenant.slug,
        memoryKey: sharedStack.memoryKey,
        bootstrap: tenant.bootstrap,
        agents: tenant.agents,
      });

      twaiStack.addDependency(tenantStack);
    }
  }
}
