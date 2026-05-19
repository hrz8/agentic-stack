import { createApp } from './servers/http/express.js';
// Import from factory directly, not from runners/index.js: the barrel statically
// re-exports SqliteRunner, which forces esbuild to eagerly init sqlite.ts and
// its require('better-sqlite3') at cold start. Factory uses a dynamic import
// instead, so the native module is only touched when the sqlite branch runs.
import { createRunner } from './shared/runners/factory.js';

async function main() {
  const app = createApp(await createRunner());
  const port = Number(process.env.AWS_LWA_PORT ?? 3000); // 3000 is default LWA (aws lambda web adapter)
  app.listen(port, () => {
    console.info(`🚀 lambda HTTP server listening on ${port}`);
  });
}

main().catch((err) => {
  console.error('startup failed:', err);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});
