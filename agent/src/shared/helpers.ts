export const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export function parseFlag(argv: string[], name: string): string | undefined {
  const eq = `${name}=`;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === name && argv[i + 1]) {
      return argv[i + 1];
    }
    if (arg?.startsWith(eq)) {
      return arg.slice(eq.length);
    }
  }
  return undefined;
}
