import { glob } from 'astro/loaders';
import { defineCollection } from 'astro:content';
import { z } from 'astro:schema';

// Path-based id so per-locale dirs don't collide on the frontmatter `slug`.
function pathId({ entry }: { entry: string }): string {
  return entry.replace(/\.[^.]+$/, '');
}

const verticals = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/verticals', generateId: pathId }),
  schema: z.object({
    slug: z.string(),
    name: z.string(),
    status: z.enum(['live', 'soon']),
    teaserBlurb: z.string(),
    headline: z.string(),
    summary: z.string(),
    channels: z.array(z.enum(['web-embed', 'flutter', 'ios', 'android'])),
    toolHighlights: z.array(z.string()),
    needsHumanReview: z.boolean().optional().default(false),
  }),
});

const capabilities = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/capabilities', generateId: pathId }),
  schema: z.object({
    slug: z.string(),
    name: z.string(),
    summary: z.string(),
    needsHumanReview: z.boolean().optional().default(false),
  }),
});

const tools = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/tools', generateId: pathId }),
  schema: z.object({
    slug: z.string(),
    name: z.string(),
    description: z.string(),
    category: z.string(),
    needsHumanReview: z.boolean().optional().default(false),
  }),
});

const competitors = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/competitors', generateId: pathId }),
  schema: z.object({
    slug: z.string(),
    name: z.string(),
    category: z.string(),
    needsHumanReview: z.boolean().optional().default(false),
  }),
});

const tiers = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/tiers', generateId: pathId }),
  schema: z.object({
    slug: z.string(),
    name: z.string(),
    audience: z.string(),
    needsHumanReview: z.boolean().optional().default(false),
  }),
});

export const collections = { verticals, capabilities, tools, competitors, tiers };
