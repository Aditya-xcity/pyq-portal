// Local-only admin server for PYQ Portal. No third-party dependencies.
//
//  * binds to 127.0.0.1 only
//  * every request needs a loopback Host header (anti DNS-rebinding)
//  * every write needs a same-origin Origin header AND the per-run secret token
//  * the token is printed to the console and travels as a header, never in a public page
//  * file paths are resolved with realpath containment checks
//  * git operations use explicit pathspecs and argument arrays (no shell, no `git add -A`, no force push)
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { promisify } from 'node:util';
import { checkRequest, isPdfBuffer, MAX_PDF_BYTES, MAX_ZIP_BYTES, resolveInside, sanitizeFilename, validateMeta } from './lib/security.mjs';
import {
  INBOX, LOCAL, PUBLIC, REPO, listInbox, listTrash, loadDrafts, loadManifest, publishFromInbox, restoreFromTrash, saveDrafts, saveManifest,
  sha256File, trashDocument, updateDocument,
} from './lib/store.mjs';

const run = promisify(execFile);
const PORT = Number(process.env.PYQ_ADMIN_PORT ?? 4310);
const TOKEN = randomBytes(24).toString('hex');
const PUBLISH_PATHSPECS = ['public/data/manifest.json', 'public/resources', 'public/BTech_CSE'];

const json = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
};

async function readBody(req, limit) {
  const chunks = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > limit) throw Object.assign(new Error('payload too large'), { status: 413 });
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
const readJson = async (req) => {
  try {
    return JSON.parse((await readBody(req, 1024 * 1024)).toString('utf-8') || '{}');
  } catch (e) {
    throw Object.assign(new Error(e.status ? e.message : 'invalid JSON'), { status: e.status ?? 400 });
  }
};

const git = (args) => run('git', args, { cwd: REPO, maxBuffer: 16 * 1024 * 1024, windowsHide: true });
const universities = () => loadManifest().universities.map((u) => u.id);

function tokenOk(req) {
  const t = String(req.headers['x-admin-token'] ?? '');
  const a = Buffer.from(t);
  const b = Buffer.from(TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

const routes = {
  'GET /api/state': async () => {
    const m = loadManifest();
    return { universities: m.universities, courses: m.courses, documents: m.documents.length, drafts: loadDrafts(), inbox: listInbox(), trash: listTrash() };
  },
  'GET /api/documents': async () => ({ documents: loadManifest().documents }),
  'GET /api/duplicates': async () => {
    const m = loadManifest();
    const byHash = new Map();
    for (const d of m.documents) byHash.set(d.sha256, [...(byHash.get(d.sha256) ?? []), { where: 'published', ref: d.path, uni: d.universityId }]);
    for (const f of listInbox()) {
      const h = sha256File(resolveInside(INBOX, f.rel));
      byHash.set(h, [...(byHash.get(h) ?? []), { where: 'inbox', ref: f.rel }]);
    }
    return { groups: [...byHash.values()].filter((g) => g.length > 1) };
  },
  'POST /api/upload': async (req, url) => {
    const name = sanitizeFilename(url.searchParams.get('name'));
    const buf = await readBody(req, MAX_PDF_BYTES);
    if (!isPdfBuffer(buf)) throw Object.assign(new Error('not a PDF file'), { status: 415 });
    let dest = resolveInside(INBOX, name);
    if (existsSync(dest)) dest = resolveInside(INBOX, name.replace(/\.pdf$/, `-${createHash('sha256').update(buf).digest('hex').slice(0, 8)}.pdf`));
    if (existsSync(dest)) throw Object.assign(new Error('already in inbox'), { status: 409 });
    writeFileSync(dest, buf, { flag: 'wx' });
    return { saved: path.basename(dest) };
  },
  'POST /api/import-zip': async (req, url) => {
    const buf = await readBody(req, MAX_ZIP_BYTES);
    if (buf.subarray(0, 2).toString('latin1') !== 'PK') throw Object.assign(new Error('not a ZIP file'), { status: 415 });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const tmpZip = path.join(LOCAL, `upload-${stamp}.zip`);
    writeFileSync(tmpZip, buf, { flag: 'wx' });
    const sub = sanitizeFilename(url.searchParams.get('name') ?? 'import.zip').replace(/\.pdf$/, '');
    const out = path.join(INBOX, `${stamp}_${sub}`);
    mkdirSync(out, { recursive: true });
    const { stdout } = await run('python', ['-I', path.join(REPO, 'tools', 'zip_import.py'), tmpZip, out], { maxBuffer: 16 * 1024 * 1024, windowsHide: true });
    return JSON.parse(stdout);
  },
  'POST /api/draft': async (req) => {
    const b = await readJson(req);
    const file = resolveInside(INBOX, String(b.file ?? ''));
    if (!existsSync(file)) throw Object.assign(new Error('no such inbox file'), { status: 404 });
    const v = validateMeta(b.meta ?? {}, universities());
    const drafts = loadDrafts();
    drafts[path.relative(INBOX, file).split(path.sep).join('/')] = { meta: b.meta ?? {}, valid: v.ok, errors: v.errors };
    saveDrafts(drafts);
    return { valid: v.ok, errors: v.errors };
  },
  'POST /api/publish': async (req) => {
    const b = await readJson(req);
    const v = validateMeta(b.meta ?? {}, universities());
    if (!v.ok) throw Object.assign(new Error('invalid metadata: ' + v.errors.join(', ')), { status: 422 });
    const r = publishFromInbox(String(b.file ?? ''), v.value);
    const drafts = loadDrafts();
    delete drafts[b.file];
    saveDrafts(drafts);
    return r;
  },
  'POST /api/update': async (req) => {
    const b = await readJson(req);
    const v = validateMeta(b.meta ?? {}, universities());
    if (!v.ok) throw Object.assign(new Error('invalid metadata: ' + v.errors.join(', ')), { status: 422 });
    return { document: updateDocument(String(b.id ?? ''), v.value) };
  },
  'POST /api/delete': async (req) => {
    const b = await readJson(req);
    if (b.confirm !== true) throw Object.assign(new Error('confirmation required'), { status: 400 });
    return { trashed: trashDocument(String(b.id ?? '')) };
  },
  'POST /api/restore': async (req) => {
    const b = await readJson(req);
    restoreFromTrash(String(b.bucket ?? ''));
    return { restored: true };
  },
  'POST /api/course': async (req) => {
    const b = await readJson(req);
    const code = String(b.code ?? '').toUpperCase().trim();
    if (!/^[A-Z]{2,4}-\d{3}[A-Z]?$/.test(code) || !universities().includes(b.universityId) || !String(b.name ?? '').trim()) {
      throw Object.assign(new Error('invalid course'), { status: 422 });
    }
    const m = loadManifest();
    const existing = m.courses.find((c) => c.universityId === b.universityId && c.code === code);
    if (existing) existing.name = String(b.name).trim().slice(0, 120);
    else m.courses.push({ universityId: b.universityId, code, name: String(b.name).trim().slice(0, 120), nameVariants: [] });
    saveManifest(m);
    return { ok: true };
  },
  'GET /api/git/status': async () => {
    const [{ stdout: branch }, { stdout: status }, { stdout: name }, { stdout: email }] = await Promise.all([
      git(['rev-parse', '--abbrev-ref', 'HEAD']), git(['status', '--porcelain=v1', '--', ...PUBLISH_PATHSPECS]),
      git(['config', 'user.name']), git(['config', 'user.email']),
    ]);
    return { branch: branch.trim(), changes: status.split('\n').filter(Boolean).slice(0, 500), identity: `${name.trim()} <${email.trim()}>` };
  },
  'POST /api/git/preview': async () => {
    await git(['add', '--', ...PUBLISH_PATHSPECS]);
    const { stdout } = await git(['diff', '--cached', '--stat', '--', ...PUBLISH_PATHSPECS]);
    return { stat: stdout };
  },
  'POST /api/git/commit': async (req) => {
    const b = await readJson(req);
    const msg = String(b.message ?? '').trim();
    if (!msg || msg.length > 200 || b.confirm !== true) throw Object.assign(new Error('message and confirm required'), { status: 400 });
    await git(['add', '--', ...PUBLISH_PATHSPECS]);
    const { stdout } = await git(['commit', '-m', msg]);
    return { output: stdout };
  },
  'POST /api/git/push': async (req) => {
    const b = await readJson(req);
    if (b.confirm !== true) throw Object.assign(new Error('confirm required'), { status: 400 });
    const { stdout: branch } = await git(['rev-parse', '--abbrev-ref', 'HEAD']);
    const { stdout, stderr } = await git(['push', 'origin', branch.trim()]); // never --force
    return { output: stdout + stderr };
  },
};

function serveFile(res, abs, type) {
  const st = statSync(abs);
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline', 'Cache-Control': 'no-store' });
  createReadStream(abs).pipe(res);
}

const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-src 'self'; object-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
    const bad = checkRequest(req, { port: PORT, token: TOKEN });
    if (bad) return json(res, 403, { error: bad });

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/ui.js' || url.pathname === '/ui.css')) {
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      const types = { 'index.html': 'text/html; charset=utf-8', 'ui.js': 'text/javascript; charset=utf-8', 'ui.css': 'text/css; charset=utf-8' };
      res.setHeader('Content-Security-Policy', CSP);
      return serveFile(res, path.join(import.meta.dirname, 'ui', file), types[file]);
    }
    if (!tokenOk(req) && !(req.method === 'GET' && url.pathname === '/api/file' && url.searchParams.get('t') === TOKEN)) {
      return json(res, 401, { error: 'missing or invalid admin token' });
    }
    if (req.method === 'GET' && url.pathname === '/api/file') {
      const where = url.searchParams.get('root') === 'public' ? PUBLIC : INBOX;
      const abs = resolveInside(where, url.searchParams.get('path') ?? '');
      if (!/\.pdf$/i.test(abs) || !existsSync(abs)) return json(res, 404, { error: 'not found' });
      res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'self'");
      return serveFile(res, abs, 'application/pdf');
    }
    const handler = routes[`${req.method} ${url.pathname}`];
    if (!handler) return json(res, 404, { error: 'not found' });
    return json(res, 200, await handler(req, url));
  } catch (e) {
    const status = e.status ?? (/escapes|invalid path|absolute|resolves outside/.test(String(e.message)) ? 400 : 500);
    if (status === 500) console.error(e);
    return json(res, status, { error: status === 500 ? 'internal error' : String(e.message) });
  }
});

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`PYQ Portal admin listening on http://127.0.0.1:${PORT}/`);
    console.log(`Admin token (paste into the page when asked): ${TOKEN}`);
    console.log('Local only. Stop with Ctrl+C.');
  });
}
export { server, TOKEN, PORT, readFileSync };
