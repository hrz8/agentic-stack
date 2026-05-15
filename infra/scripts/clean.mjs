import { readdirSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP_DIRS = new Set(['node_modules', 'cdk.out', '.git']);
const ARTIFACT_EXTS = ['.js', '.d.ts', '.js.map'];

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let removed = 0;

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) {
      continue;
    }
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    if (!entry.isFile()) {
      continue;
    }
    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.d.ts')) {
      continue;
    }
    const base = full.slice(0, -3);
    for (const ext of ARTIFACT_EXTS) {
      const artifact = base + ext;
      try {
        statSync(artifact);
      } catch {
        continue;
      }
      unlinkSync(artifact);
      removed++;
    }
  }
}

walk(root);
// eslint-disable-next-line no-console
console.log(`clean: removed ${removed} build artifact(s)`);
