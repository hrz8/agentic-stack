import { describe, expect, it } from 'vitest';
import { buildFilterExpression } from '../filters.js';

describe('buildFilterExpression', () => {
  it('should build EQUALS_TO expression with value', () => {
    const result = buildFilterExpression('stateType', 'EQUALS_TO', 'MESSAGE');
    expect(result).toEqual({
      left: { metadataKey: 'stateType' },
      operator: 'EQUALS_TO',
      right: { metadataValue: { stringValue: 'MESSAGE' } },
    });
  });

  it('should build EXISTS expression without value', () => {
    const result = buildFilterExpression('someKey', 'EXISTS');
    expect(result).toEqual({
      left: { metadataKey: 'someKey' },
      operator: 'EXISTS',
    });
    expect(result.right).toBeUndefined();
  });

  it('should build NOT_EXISTS expression without value', () => {
    const result = buildFilterExpression('someKey', 'NOT_EXISTS');
    expect(result).toEqual({
      left: { metadataKey: 'someKey' },
      operator: 'NOT_EXISTS',
    });
  });
});
