import type { TenantBootstrap } from '../types/tenant.js';

import { OauthTokenTable } from '../constructs/mab/oauth-token-table.js';

export type MabTenantResources = {
  readonly oauthTokenTable: OauthTokenTable;
};

export const mabTenantBootstrap: TenantBootstrap<MabTenantResources> = (scope, ctx) => {
  const tokenTable = new OauthTokenTable(scope, 'MabOauthTokenTable', {
    stage: ctx.stage,
    name: 'mab-oauth-tokens',
  });

  return {
    resources: { oauthTokenTable: tokenTable },
    agentHooks: {
      booking: runtime => tokenTable.table.grantReadWriteData(runtime),
    },
  };
};
