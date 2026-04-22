import { chmod, cp, mkdir, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'lambda');

async function buildLambda() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  await build({
    entryPoints: [resolve(ROOT, 'src/lambda.ts')],
    outfile: resolve(OUT, 'index.js'),
    bundle: true,
    minify: true,
    sourcemap: true,
    platform: 'node',
    target: 'node24',
    format: 'cjs',
    // Kept external because it's a native addon (.node binary esbuild can't
    // bundle). Safe: the sqlite code path is dynamically imported and gated by
    // RUN_IN_LAMBDA, so the require() is never reached in the Lambda runtime.
    external: ['better-sqlite3'],
    logLevel: 'info',
  });

  await cp(resolve(ROOT, 'scripts/lambda-runner.sh'), resolve(OUT, 'run.sh'));
  await chmod(resolve(OUT, 'run.sh'), 0o755);
}

buildLambda().catch((err) => {
  console.error(err);
  process.exit(1);
});
