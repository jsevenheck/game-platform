import express from 'express';
import { createServer } from 'http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { registerHttpRoutes } from '../server/httpRoutes';

/**
 * Verify that /health is registered before the SPA catch-all so it is reachable
 * even when static assets exist.
 */
describe('server route ordering', () => {
  it('/health responds with JSON before the SPA catch-all', async () => {
    const app = express();
    registerHttpRoutes(app, process.cwd());

    const server = createServer(app);

    const response = await new Promise<{ status: number; body: string }>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        if (!addr || typeof addr === 'string') throw new Error('unexpected address');
        const port = addr.port;

        const http = require('http');
        http.get(`http://127.0.0.1:${port}/health`, (res: any) => {
          let data = '';
          res.on('data', (chunk: string) => (data += chunk));
          res.on('end', () => {
            resolve({ status: res.statusCode, body: data });
            server.close();
          });
        });
      });
    });

    expect(response.status).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ ok: true });
  });
});

describe('static client', () => {
  let clientDist: string;
  let server: ReturnType<typeof createServer>;
  let origin: string;

  beforeAll(async () => {
    clientDist = mkdtempSync(join(tmpdir(), 'client-dist-'));
    mkdirSync(join(clientDist, 'assets'));
    writeFileSync(join(clientDist, 'index.html'), '<!doctype html><div id="app"></div>');
    writeFileSync(join(clientDist, 'assets', 'index-abc123.js'), 'export {};');
    const app = express();
    registerHttpRoutes(app, clientDist);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('unexpected address');
    origin = `http://127.0.0.1:${address.port}`;
  });

  afterAll(() => {
    server.close();
    rmSync(clientDist, { recursive: true, force: true });
  });

  it('caches hashed build assets for good, but not the HTML that names them', async () => {
    const asset = await fetch(`${origin}/assets/index-abc123.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('cache-control')).toContain('immutable');
    const page = await fetch(`${origin}/party/ABC123`);
    expect(page.status).toBe(200);
    expect(page.headers.get('cache-control')).not.toContain('immutable');
  });

  it('answers missing assets and unknown API routes with 404 instead of the SPA page', async () => {
    expect((await fetch(`${origin}/assets/index-old.js`)).status).toBe(404);
    const api = await fetch(`${origin}/api/unknown`);
    expect(api.status).toBe(404);
    expect(await api.json()).toEqual({ ok: false, error: 'Not found' });
  });
});
