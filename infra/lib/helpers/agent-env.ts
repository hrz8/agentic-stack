import type { Stage } from '../config.js';

/**
 * Reference to a single field inside a JSON-shaped Secrets Manager entry.
 * Produced by {@link resolveSecretSources} and consumed by AgentCoreRuntime.
 * Authors don't construct these directly — declare a {@link SecretSource} on
 * an AgentConfig instead.
 */
export type SecretRef = {
  secretName: string;
  jsonField: string;
};

/**
 * One Secrets Manager source contributing to an agent's env. Multiple env
 * vars from the same secret deduplicate to one Secrets Manager handle and
 * one IAM grant inside AgentCoreRuntime, so prefer grouping over splitting.
 *
 * `secretPath` supports the `{stage}` placeholder, substituted with the
 * lowercase stage name at resolve time. The convention `{ envVar = jsonField }`
 * is implicit: each entry in `secretKeys` becomes an env var of that exact
 * name, populated from the JSON field of the same name.
 *
 *   secretSources: [
 *     {
 *       secretPath: '/agent/{stage}/mabbooking',
 *       secretKeys: ['MAB_APIM_SUBSCRIPTION_KEY', 'MAB_OAUTH_CLIENT_ID'],
 *     },
 *   ]
 */
export type SecretSource = {
  readonly secretPath: string;
  readonly secretKeys: readonly string[];
};

/**
 * Lowercase form of a Stage name. We use lowercase consistently in env-value
 * keys and in `{stage}` path placeholders so authors don't have to remember
 * the casing of the Stage enum (which is PascalCase to match CDK conventions).
 */
export type LowercaseStage = Lowercase<Stage>;

/**
 * Strictly-keyed map for {@link byStage}: lowercase stage names plus an
 * optional `default`. Using a single mapped type over a key union (rather
 * than intersecting two object types) keeps TypeScript's excess-property
 * check active so unknown keys (`{ nottypesafety: '...' }`) error at the
 * call site.
 */
export type ByStageMap = {
  readonly [K in LowercaseStage | 'default']?: string;
};

/**
 * Marker produced by {@link byStage} to declare that an env var's value
 * varies by stage. Lookup is case-insensitive on the stage key (always
 * lowercased before matching). `default` is used when no stage matches.
 *
 *   env: {
 *     OTEL_SERVICE_NAME: byStage({ dev: 'svc-dev', prod: 'svc-prod' }),
 *     SOME_FLAG: byStage({ dev: 'true', default: 'false' }),
 *   }
 */
export type StageValue = {
  readonly __stageValue: true;
  readonly map: ByStageMap;
};

export function byStage(map: ByStageMap): StageValue {
  return { __stageValue: true, map };
}

function isStageValue(v: unknown): v is StageValue {
  return typeof v === 'object'
    && v !== null
    && (v as { __stageValue?: boolean }).__stageValue === true;
}

/**
 * Marker produced by {@link fromTenant} to declare that an env var's value
 * is derived from the tenant's `bootstrap` resources at synth time. Extractor
 * runs after the tenant's resources are constructed and before the agent's
 * runtime environment is finalized.
 *
 *   env: {
 *     MAB_OAUTH_TOKEN_TABLE: fromTenant((r: MabTenantResources) => r.oauthTokenTable.table.tableName),
 *   }
 */
export type TenantResourceValue<TResources = unknown> = {
  readonly __tenantResourceValue: true;
  readonly extractor: (resources: TResources) => string;
};

export function fromTenant<TResources>(
  extractor: (resources: TResources) => string,
): TenantResourceValue<TResources> {
  return { __tenantResourceValue: true, extractor };
}

// `any` (not `unknown`) so the predicate narrows out TenantResourceValue<T>
// for any T — function-parameter contravariance prevents the unknown form
// from subtyping the parametrized form.
function isTenantResourceValue(v: unknown): v is TenantResourceValue<any> {
  return typeof v === 'object'
    && v !== null
    && (v as { __tenantResourceValue?: boolean }).__tenantResourceValue === true;
}

/**
 * Static env spec attached to an AgentConfig. Values may be:
 *   - plain string (or CDK Token, which is also a string at type level)
 *   - {@link byStage} marker — picked per active stage
 *   - {@link fromTenant} marker — extracted from tenant `bootstrap` resources
 *
 * The generic `TResources` matches the tenant's resource shape and flows
 * through to the `fromTenant` extractors. Defaults to `unknown` for tenants
 * with no `bootstrap`.
 */
export type AgentEnvSpec<TResources = unknown> = Readonly<
  Record<string, string | StageValue | TenantResourceValue<TResources>>
>;

export function resolveAgentEnv<TResources>(
  spec: AgentEnvSpec<TResources> | undefined,
  stage: Stage,
  tenantResources: TResources | undefined,
): Record<string, string> {
  if (!spec) {
    return {};
  }
  const lc = stage.toLowerCase() as LowercaseStage;
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(spec)) {
    if (typeof val === 'string') {
      out[key] = val;
    } else if (isStageValue(val)) {
      const resolved = val.map[lc] ?? val.map.default;
      if (resolved === undefined) {
        throw new Error(
          `byStage env '${key}' has no entry for stage '${lc}' and no default`,
        );
      }
      out[key] = resolved;
    } else if (isTenantResourceValue(val)) {
      if (tenantResources === undefined) {
        throw new Error(
          `fromTenant env '${key}' requires tenant resources, but the tenant has no bootstrap function`,
        );
      }
      out[key] = val.extractor(tenantResources as TResources);
    }
  }
  return out;
}

export function resolveSecretSources(
  sources: readonly SecretSource[] | undefined,
  stage: Stage,
): Record<string, SecretRef> {
  if (!sources) {
    return {};
  }
  const lc = stage.toLowerCase();
  const out: Record<string, SecretRef> = {};
  for (const src of sources) {
    const secretName = src.secretPath.replace('{stage}', lc);
    for (const key of src.secretKeys) {
      out[key] = { secretName, jsonField: key };
    }
  }
  return out;
}
