import express, { type Express } from 'express';
import { existsSync } from 'fs';
import { resolve } from 'path';

export function registerHttpRoutes(
  app: Express,
  clientDist = resolve(__dirname, '../../../../client')
): void {
  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'Not found' });
  });

  if (existsSync(clientDist)) {
    // Build assets are content-hashed, so they can be cached for good. A missing
    // one (stale tab after a deploy) must be a 404 instead of the SPA fallback,
    // which would answer a script request with HTML.
    app.use(
      '/assets',
      express.static(resolve(clientDist, 'assets'), { immutable: true, maxAge: '1y' }),
      (_req, res) => {
        res.status(404).end();
      }
    );
    app.use(express.static(clientDist));
    app.get('{*path}', (_req, res) => {
      res.sendFile(resolve(clientDist, 'index.html'));
    });
  }
}
