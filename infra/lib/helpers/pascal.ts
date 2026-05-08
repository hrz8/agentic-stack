/**
 * Converts a kebab-case string to PascalCase.
 * @param slug - The kebab-case string to convert.
 * @returns The converted PascalCase string.
 */
export function pascal(slug: string): string {
  return slug
    .split('-')
    .filter(s => s.length > 0)
    .map(s => s[0]!.toUpperCase() + s.slice(1))
    .join('');
}
