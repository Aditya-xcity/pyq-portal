// Black-box checks of request protections. Only rejection paths are exercised, so the real repo is never modified.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.PYQ_ADMIN_PORT = '4391';
const { server, TOKEN } = await import('../../admin/server.mjs');
const base = 'http://127.0.0.1:4391';

beforeAll(() => new Promise((r) => server.listen(4391, '127.0.0.1', r)));
afterAll(() => new Promise((r) => server.close(r)));

const call = (p, init = {}) => fetch(base + p, init);
const auth = { 'X-Admin-Token': TOKEN };

describe('admin server protections', () => {
  it('is bound to loopback only', () => {
    expect(server.address().address).toBe('127.0.0.1');
  });
  it('rejects API calls without a token', async () => {
    expect((await call('/api/state')).status).toBe(401);
  });
  it('rejects a wrong token', async () => {
    expect((await call('/api/state', { headers: { 'X-Admin-Token': 'nope' } })).status).toBe(401);
  });
  it('serves state with the token', async () => {
    expect((await call('/api/state', { headers: auth })).status).toBe(200);
  });
  it('rejects cross-origin writes even with the token', async () => {
    const r = await call('/api/delete', { method: 'POST', headers: { ...auth, Origin: 'https://evil.example' }, body: '{}' });
    expect(r.status).toBe(403);
  });
  it('rejects writes with no Origin header', async () => {
    expect((await call('/api/delete', { method: 'POST', headers: auth, body: '{}' })).status).toBe(403);
  });
  it('refuses path traversal when reading files', async () => {
    for (const p of ['../../package.json', '..%2F..%2Fpackage.json', 'C:%5CWindows%5Cwin.ini']) {
      const r = await call(`/api/file?root=inbox&path=${p}&t=${TOKEN}`);
      expect([400, 404]).toContain(r.status);
    }
  });
  it('refuses uploads that are not PDFs', async () => {
    const r = await call('/api/upload?name=x.pdf', { method: 'POST', headers: { ...auth, Origin: base }, body: 'MZ this is an exe' });
    expect(r.status).toBe(415);
  });
  it('refuses deletes without explicit confirmation', async () => {
    const r = await call('/api/delete', { method: 'POST', headers: { ...auth, Origin: base }, body: JSON.stringify({ id: 'pyq-x' }) });
    expect(r.status).toBe(400);
  });
  it('sends a strict CSP without inline scripts on the UI', async () => {
    const r = await call('/');
    const csp = r.headers.get('content-security-policy');
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('unsafe-inline');
  });
});
