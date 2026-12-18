import { readFileSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import type { Plugin } from 'vite';
import { createGrokAdapter } from './grok-adapter.ts';

export function grokPlugin(): Plugin {
  // Called only when serving; build never reads the optional secret file.
  const install = (server: {
    middlewares: {
      use: (handler: ReturnType<typeof createGrokAdapter>) => void;
    };
  }) => {
    server.middlewares.use(async (request, response, next) => {
      // Deny private files before either dev transforms or static preview handling.
      let path: string;
      try {
        path = decodeURIComponent(
          new URL(request.url ?? '/', 'http://localhost').pathname,
        ).replaceAll('\\', '/');
      } catch {
        response.statusCode = 400;
        response.end();
        return;
      }
      if (
        path
          .split('/')
          .some(
            (part) =>
              part.startsWith('.env') ||
              ['.local', '.git', 'server'].includes(part),
          )
      ) {
        response.statusCode = 403;
        response.setHeader('Cache-Control', 'no-store');
        response.end('Private server files are not served.');
        return;
      }
      next();
    });
    let config: Record<string, string | undefined>;
    try {
      const path = resolve('.env.grok.local');
      const stat = lstatSync(path);
      if (
        !stat.isFile() ||
        stat.isSymbolicLink() ||
        stat.size > 4096 ||
        (stat.mode & 0o077) !== 0
      )
        throw new Error('Private file required');
      config = parseEnv(readFileSync(path, 'utf8'));
      if (
        Object.keys(config).some(
          (key) => !['XAI_API_KEY', 'NUTRILENS_GROK_ENABLED'].includes(key),
        )
      )
        throw new Error('Unexpected configuration');
    } catch (error) {
      if (!(
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      )) {
        // Deliberately generic: no parser exception, value or secret path is logged.
        process.stderr.write(
          'NutriLens Grok config is unavailable. Use the private file setup in docs/grok.md. Deterministic coaching remains available.\n',
        );
      }
      config = {};
    }
    const key = config.XAI_API_KEY ?? '';
    const apiKey = /^[\x21-\x7e]{16,512}$/.test(key) ? key : '';
    server.middlewares.use(
      createGrokAdapter({
        enabled: config.NUTRILENS_GROK_ENABLED === 'true',
        apiKey,
        budgetDirectory: resolve('.local'),
      }),
    );
  };
  return {
    name: 'nutrilens-optional-grok',
    configureServer: install,
    configurePreviewServer: install,
  };
}
