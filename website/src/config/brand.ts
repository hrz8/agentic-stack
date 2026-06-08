export const PRODUCT_NAME = 'Trinity Wizards';

export const PRODUCT_TAGLINE = 'Conversational AI platform';

export const PRODUCT_DESCRIPTION =
  'Trinity Wizards conversational AI platform — the conversation engine, tool ecosystem, and multi-channel delivery layer for high-volume, regulated operators.';

export const CONTACT_EMAIL_SANDBOX = 'hello@trinitywizards.com';
export const CONTACT_EMAIL_DEMO = 'sales@trinitywizards.com';
export const CONTACT_SUBJECT_SANDBOX = 'Sandbox access';
export const CONTACT_SUBJECT_DEMO = 'Demo request';

export function sandboxMailto(): string {
  return `mailto:${CONTACT_EMAIL_SANDBOX}?subject=${encodeURIComponent(CONTACT_SUBJECT_SANDBOX)}`;
}

export function demoMailto(): string {
  return `mailto:${CONTACT_EMAIL_DEMO}?subject=${encodeURIComponent(CONTACT_SUBJECT_DEMO)}`;
}
