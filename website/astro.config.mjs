// @ts-check
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://trinitywizards.com',
  i18n: {
    defaultLocale: 'en-GB',
    locales: [
      'en-GB',
      { path: 'ms', codes: ['ms-MY'] },
    ],
    routing: {
      prefixDefaultLocale: false,
      fallbackType: 'rewrite',
    },
    fallback: {
      // @ts-expect-error Astro 6.4 keys fallback on the path; types lag.
      ms: 'en-GB',
    },
  },
  integrations: [mdx()],
  vite: {
    plugins: [tailwindcss()],
  },
});
