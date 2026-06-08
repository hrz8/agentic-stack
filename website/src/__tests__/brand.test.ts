import { describe, expect, it } from 'vitest';

import { PRODUCT_DESCRIPTION,PRODUCT_NAME, PRODUCT_TAGLINE } from '../config/brand.js';

describe('brand config', () => {
  it('uses the locked product name', () => {
    expect(PRODUCT_NAME).toBe('Trinity Wizards');
  });

  it('exposes a non-empty tagline', () => {
    expect(PRODUCT_TAGLINE.length).toBeGreaterThan(0);
  });

  it('exposes a description that mentions the product', () => {
    expect(PRODUCT_DESCRIPTION).toContain('Trinity Wizards');
  });
});
