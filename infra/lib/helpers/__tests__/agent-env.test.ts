import { describe, expect, it } from 'vitest';

import {
  byStage,
  fromTenant,
  resolveAgentEnv,
  resolveSecretSources,
} from '../agent-env.js';

describe('byStage / resolveAgentEnv', () => {
  it('passes plain strings through unchanged', () => {
    const env = resolveAgentEnv({ FOO: 'bar', BAZ: 'qux' }, 'Dev', undefined);
    expect(env).toEqual({ FOO: 'bar', BAZ: 'qux' });
  });

  it('resolves byStage values using lowercased stage key', () => {
    const env = resolveAgentEnv(
      { URL: byStage({ dev: 'sandbox.url', prod: 'prod.url' }) },
      'Dev',
      undefined,
    );
    expect(env).toEqual({ URL: 'sandbox.url' });
  });

  it('resolves byStage to the prod entry for Prod stage', () => {
    const env = resolveAgentEnv(
      { URL: byStage({ dev: 'sandbox.url', prod: 'prod.url' }) },
      'Prod',
      undefined,
    );
    expect(env).toEqual({ URL: 'prod.url' });
  });

  it('falls back to default when stage entry is missing', () => {
    const env = resolveAgentEnv(
      { FLAG: byStage({ dev: 'true', default: 'false' }) },
      'Prod',
      undefined,
    );
    expect(env).toEqual({ FLAG: 'false' });
  });

  it('throws when no entry and no default match the stage', () => {
    expect(() =>
      resolveAgentEnv(
        { URL: byStage({ dev: 'sandbox.url' }) },
        'Prod',
        undefined,
      ),
    ).toThrow(/byStage env 'URL'.*'prod'.*no default/);
  });

  it('rejects unknown stage keys at the type level', () => {
    // The line below would compile if `Stage` ever resolved to `string` (e.g.
    // if `Stages` lost its `as const`), since the mapped type would degrade
    // into an index signature and disable excess-property checks. Keeping the
    // ts-expect-error here makes that regression a build break.
    // @ts-expect-error - 'nottypesafety' is not a valid stage key
    byStage({ dev: 'a', prod: 'b', nottypesafety: 'oops' });
  });

  it('mixes plain strings and byStage values', () => {
    const env = resolveAgentEnv(
      {
        STATIC: 'always',
        VARIABLE: byStage({ dev: 'a', prod: 'b' }),
      },
      'Dev',
      undefined,
    );
    expect(env).toEqual({ STATIC: 'always', VARIABLE: 'a' });
  });

  it('returns empty record for undefined spec', () => {
    expect(resolveAgentEnv(undefined, 'Dev', undefined)).toEqual({});
  });
});

describe('fromTenant / resolveAgentEnv', () => {
  interface Resources {
    readonly tableName: string;
    readonly nested: { readonly arn: string };
  }

  const resources: Resources = {
    tableName: 'twai-dev-mab-oauth-tokens',
    nested: { arn: 'arn:aws:dynamodb:us-east-1:0:table/foo' },
  };

  it('extracts a value from tenant resources', () => {
    const env = resolveAgentEnv(
      { TBL: fromTenant((r: Resources) => r.tableName) },
      'Dev',
      resources,
    );
    expect(env).toEqual({ TBL: 'twai-dev-mab-oauth-tokens' });
  });

  it('supports nested extraction', () => {
    const env = resolveAgentEnv(
      { ARN: fromTenant((r: Resources) => r.nested.arn) },
      'Dev',
      resources,
    );
    expect(env.ARN).toMatch(/^arn:aws:dynamodb/);
  });

  it('mixes static, byStage, and fromTenant in one spec', () => {
    const env = resolveAgentEnv(
      {
        STATIC: 'literal',
        STAGED: byStage({ dev: 'd', prod: 'p' }),
        DYNAMIC: fromTenant((r: Resources) => r.tableName),
      },
      'Dev',
      resources,
    );
    expect(env).toEqual({
      STATIC: 'literal',
      STAGED: 'd',
      DYNAMIC: 'twai-dev-mab-oauth-tokens',
    });
  });

  it('throws when fromTenant is used but resources are absent', () => {
    expect(() =>
      resolveAgentEnv(
        { TBL: fromTenant((r: Resources) => r.tableName) },
        'Dev',
        undefined,
      ),
    ).toThrow(/fromTenant env 'TBL'.*no bootstrap function/);
  });
});

describe('resolveSecretSources', () => {
  it('substitutes {stage} placeholder with lowercase stage', () => {
    const refs = resolveSecretSources(
      [
        {
          secretPath: '/agent/{stage}/mabbooking',
          secretKeys: ['MAB_APIM_SUBSCRIPTION_KEY'],
        },
      ],
      'Dev',
    );
    expect(refs).toEqual({
      MAB_APIM_SUBSCRIPTION_KEY: {
        secretName: '/agent/dev/mabbooking',
        jsonField: 'MAB_APIM_SUBSCRIPTION_KEY',
      },
    });
  });

  it('substitutes for Prod', () => {
    const refs = resolveSecretSources(
      [{ secretPath: '/agent/{stage}/mabbooking', secretKeys: ['K'] }],
      'Prod',
    );
    expect(refs.K.secretName).toBe('/agent/prod/mabbooking');
  });

  it('expands multiple keys to separate refs sharing a secretName', () => {
    const refs = resolveSecretSources(
      [
        {
          secretPath: '/agent/{stage}/svc',
          secretKeys: ['K1', 'K2', 'K3'],
        },
      ],
      'Dev',
    );
    expect(Object.keys(refs)).toEqual(['K1', 'K2', 'K3']);
    expect(refs.K1.secretName).toBe('/agent/dev/svc');
    expect(refs.K2.secretName).toBe('/agent/dev/svc');
    expect(refs.K3.secretName).toBe('/agent/dev/svc');
    expect(refs.K1.jsonField).toBe('K1');
    expect(refs.K3.jsonField).toBe('K3');
  });

  it('flattens multiple sources into one envVar -> SecretRef map', () => {
    const refs = resolveSecretSources(
      [
        { secretPath: '/agent/{stage}/a', secretKeys: ['A1'] },
        { secretPath: '/agent/{stage}/b', secretKeys: ['B1', 'B2'] },
      ],
      'Dev',
    );
    expect(refs.A1.secretName).toBe('/agent/dev/a');
    expect(refs.B1.secretName).toBe('/agent/dev/b');
    expect(refs.B2.secretName).toBe('/agent/dev/b');
  });

  it('returns empty record for undefined sources', () => {
    expect(resolveSecretSources(undefined, 'Dev')).toEqual({});
  });

  it('paths without {stage} placeholder pass through unchanged', () => {
    const refs = resolveSecretSources(
      [{ secretPath: '/static/path', secretKeys: ['K'] }],
      'Dev',
    );
    expect(refs.K.secretName).toBe('/static/path');
  });
});
