import type { Server as HttpServer } from 'node:http';
import type { Server } from '../types.js';

import { createRunner } from '../../shared/runners/index.js';
import { createApp } from './express.js';

const PORT = process.env.PORT ?? process.env.AWS_LWA_PORT;
const SERVER_PORT = Number(PORT ?? 3400);

export const httpServer: Server<HttpServer> = {
  name: 'HTTP Server',
  instance: null,
  async start() {
    const app = createApp(await createRunner());
    return new Promise((resolve) => {
      const server = app.listen(SERVER_PORT, () => {
        console.info(`🚀 starting HTTP server at port: ${SERVER_PORT}`);
        this.instance = server;
        resolve(server);
      });
    });
  },
  async stop() {
    if (!this.instance) {
      return;
    }

    return new Promise<void>((resolve) => {
      this.instance!.close((err) => {
        if (err && (err as NodeJS.ErrnoException).code !== 'ERR_SERVER_NOT_RUNNING') {
          console.error(`⚠️ failed to stop ${this.name}:`, err);
        }
        this.instance = null;
        resolve();
      });
    });
  },
};
