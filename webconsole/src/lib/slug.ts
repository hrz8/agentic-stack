export const MIN_SLUG_LENGTH = 2;
export const MAX_SLUG_LENGTH = 18;

const SLUG_REGEX = /^[a-z][a-z0-9-]{0,16}[a-z0-9]$/;

// PRD-02 entries `_platform` / `_global` are intentionally dropped — the regex
// requires a leading `[a-z]`, so leading-underscore slugs are unreachable.
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'admin',
  'agents',
  'amazon',
  'api',
  'audit-log',
  'auth',
  'aws',
  'bedrock',
  'callback',
  'default',
  'documents',
  'health',
  'internal',
  'login',
  'logout',
  'members',
  'platform',
  'register',
  'shared',
  'system',
  'tenants',
]);

export type SlugInvalidReason =
  | 'too_short'
  | 'too_long'
  | 'leading_hyphen'
  | 'trailing_hyphen'
  | 'leading_digit'
  | 'double_hyphen'
  | 'invalid_chars'
  | 'reserved';

export type SlugValidationResult =
  | { ok: true }
  | { ok: false; reason: SlugInvalidReason; message: string };

export function validateSlug(input: string): SlugValidationResult {
  if (input.length < MIN_SLUG_LENGTH) {
    return { ok: false, reason: 'too_short', message: `Minimum ${MIN_SLUG_LENGTH} characters.` };
  }
  if (input.length > MAX_SLUG_LENGTH) {
    return { ok: false, reason: 'too_long', message: `Maximum ${MAX_SLUG_LENGTH} characters.` };
  }
  if (input.startsWith('-')) {
    return { ok: false, reason: 'leading_hyphen', message: 'Cannot start with a hyphen.' };
  }
  if (input.endsWith('-')) {
    return { ok: false, reason: 'trailing_hyphen', message: 'Cannot end with a hyphen.' };
  }
  if (/^[0-9]/.test(input)) {
    return { ok: false, reason: 'leading_digit', message: 'Must start with a letter.' };
  }
  if (input.includes('--')) {
    return { ok: false, reason: 'double_hyphen', message: 'Cannot contain consecutive hyphens.' };
  }
  if (!SLUG_REGEX.test(input)) {
    return { ok: false, reason: 'invalid_chars', message: 'Use lowercase letters, digits, and hyphens only.' };
  }
  if (RESERVED_SLUGS.has(input)) {
    return { ok: false, reason: 'reserved', message: `"${input}" is reserved.` };
  }
  return { ok: true };
}

// Worst-case S3 bucket name length for `twai-<tenantSlug>-<agentSlug>-<stage>-<accountId>`:
//   4 + 1 + 18 + 1 + 18 + 1 + 4 + 1 + 12 = 60 ≤ 63 (S3 cap).
export function maxBucketNameLength(): number {
  const prefix = 'twai'.length;
  const longestStage = 'Prod'.length;
  const accountIdLen = 12;
  const separators = 4;
  return prefix + separators + (MAX_SLUG_LENGTH * 2) + longestStage + accountIdLen;
}
