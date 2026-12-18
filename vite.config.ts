import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { grokPlugin } from './server/grok-plugin.ts';

export default defineConfig({
  plugins: [grokPlugin(), react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
    watch: {
      ignored: [
        '**/docs/**',
        '**/test-results/**',
        '**/playwright-report/**',
        '**/.local/**',
        '**/.env.grok.local',
      ],
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'database',
              test: /node_modules\/(dexie|dexie-react-hooks)\//,
            },
            { name: 'validation', test: /node_modules\/zod\// },
          ],
        },
      },
    },
  },
  preview: { host: 'localhost', port: 5173, strictPort: true },
});
