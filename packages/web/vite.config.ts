import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig } from 'vitest/config';
import { loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { describeAranaConfig, handleAranaRequest, type AranaEnv } from './server/arana.ts';

const webRoot = fileURLToPath(new URL('.', import.meta.url));

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
    size += buf.length;
    if (size > 200_000) throw new Error('Request is too large.');
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function aranaApi(env: AranaEnv): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (path !== '/api/arana' && path !== '/api/arana/status') {
      next();
      return;
    }
    void (async () => {
      try {
        if (path === '/api/arana/status') {
          sendJson(res, 200, describeAranaConfig(env));
          return;
        }
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'Use POST for /api/arana.' });
          return;
        }
        const raw = await readBody(req);
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw || '{}');
        } catch {
          sendJson(res, 400, { error: 'Request body must be JSON.' });
          return;
        }
        const result = await handleAranaRequest(
          (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>,
          env,
        );
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) });
      }
    })();
  };

  return {
    name: 'arachni-arana-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

// `base: './'` keeps the built site portable: it works at a pages.dev root,
// a GitHub Pages project subpath, or opened from any static file server.
export default defineConfig(({ mode }) => {
  // Loads packages/web/.env.local and friends without exposing secrets to Vite's client bundle.
  const env = loadEnv(mode, webRoot, '') as AranaEnv;
  return {
    base: './',
    plugins: [react(), aranaApi(env)],
    server: { port: 5173 },
    preview: { port: 4173 },
    build: {
      target: 'es2022',
      outDir: 'dist',
      emptyOutDir: true,
    },
    test: {
      environment: 'node',
      include: ['test/**/*.test.ts'],
    },
  };
});
