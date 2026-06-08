export type Locale = 'en-GB' | 'ms-MY';

export const LOCALES = ['en-GB', 'ms-MY'] as const satisfies readonly Locale[];

export const DEFAULT_LOCALE: Locale = 'en-GB';

export const LOCALE_PATHS = {
  'en-GB': '',
  'ms-MY': 'ms',
} as const satisfies Record<Locale, string>;

export const LOCALE_LABELS = {
  'en-GB': 'EN',
  'ms-MY': 'MS',
} as const satisfies Record<Locale, string>;

export interface Messages {
  'nav.path.business': string;
  'nav.path.technical': string;
  'nav.business.verticals': string;
  'nav.business.pricing': string;
  'nav.technical.product': string;
  'nav.technical.capabilities': string;
  'nav.technical.tools': string;
  'nav.cta.sandbox': string;
  'nav.menuToggle': string;

  'hero.eyebrow': string;
  'hero.headline': string;
  'hero.subheadline': string;

  'cta.sandbox': string;
  'cta.demo': string;
  'cta.sectionHeading': string;

  'homepage.placeholder.eyebrow': string;
  'homepage.placeholder.heading': string;
  'homepage.placeholder.body': string;

  'footer.column.verticals': string;
  'footer.column.capabilities': string;
  'footer.column.product': string;
  'footer.column.company': string;
  'footer.legal.privacy': string;
  'footer.legal.terms': string;
  'footer.legal.cookies': string;
  'footer.verticals.airlines': string;
  'footer.verticals.property': string;
  'footer.verticals.banking': string;
  'footer.verticals.healthcare': string;
  'footer.verticals.retail': string;
  'footer.verticals.hospitality': string;
  'footer.verticals.soonTag': string;
  'footer.capabilities.conversationEngine': string;
  'footer.capabilities.toolEcosystem': string;
  'footer.capabilities.knowledgeBase': string;
  'footer.product.overview': string;
  'footer.product.howItWorks': string;
  'footer.product.compare': string;
  'footer.product.pricing': string;
  'footer.copyright': string;
  'footer.tagline': string;

  'verticals.detail.builtFor': string;
  'verticals.detail.channels': string;
  'verticals.detail.toolHighlights': string;
  'verticals.detail.mvpNote': string;

  'locale.switchLabel': string;
}

export type MessageKey = keyof Messages;
