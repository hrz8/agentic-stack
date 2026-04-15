export type OperatorType = 'EQUALS_TO' | 'EXISTS' | 'NOT_EXISTS';

export type EventMetadataFilterExpression = {
  left: { metadataKey: string };
  operator: OperatorType;
  right?: { metadataValue: { stringValue: string } };
};

export function buildFilterExpression(
  metadataKey: string,
  operator: OperatorType,
  value?: string,
): EventMetadataFilterExpression {
  const expr: EventMetadataFilterExpression = {
    left: { metadataKey },
    operator,
  };
  if (value !== undefined) {
    expr.right = { metadataValue: { stringValue: value } };
  }
  return expr;
}
