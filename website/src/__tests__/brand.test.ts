import { describe, expect, it } from 'vitest';

import { PRODUCT_NAME, PRODUCT_TAGLINE } from '../config/brand.js';

describe('brand config', () => {
  it('exposes a placeholder PRODUCT_NAME until brand lands', () => {
    expect(PRODUCT_NAME).toBe('<PRODUCT_NAME>');
  });

  it('exposes a non-empty tagline', () => {
    expect(PRODUCT_TAGLINE.length).toBeGreaterThan(0);
  });
});
