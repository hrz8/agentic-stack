import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { defineConfig } from 'vite';
import viteTsConfigPaths from 'vite-tsconfig-paths';

export default defineConfig(({ mode }) => ({
  plugins: [
    viteTsConfigPaths({ projects: ['./tsconfig.json'] }),
    tanstackStart(),
    nitro({
      preset: mode === 'lambda' ? 'aws-lambda' : 'node-server',
    }),
    viteReact(),
    tailwindcss(),
  ],
  // TODO: Remove this once we have implementing
  server: {
    watch: {
      ignored: ['**/count.txt'],
    },
  },
}));
