// Metadata + repository validation. Exits non-zero on any problem.
// Checks: schema, unique ids, exact-duplicate PDFs, missing/unreferenced files,
// university separation, link hygiene, forbidden files, deployment size.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';

const problems = [];
const fail = (m) => problems.push(m);
const manifest = JSON.parse(readFileSync('public/data/manifest.json', 'utf-8'));
const unis = new Set(manifest.universities.map((u) => u.id));

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const publicFiles = walk('public').map((f) => relative('public', f).split(sep).join('/'));

// --- schema
const ids = new Set();
const hashes = new Map();
for (const d of manifest.documents) {
  for (const k of ['id', 'universityId', 'degree', 'branch', 'resourceType', 'examType', 'originalFilename', 'path', 'sizeBytes', 'sha256', 'status'])
    if (d[k] === undefined) fail(`${d.id ?? d.path}: missing ${k}`);
  if (!unis.has(d.universityId)) fail(`${d.id}: unknown university ${d.universityId}`);
  if (!['mid', 'end'].includes(d.examType)) fail(`${d.id}: bad examType ${d.examType}`);
  if (d.semester !== undefined && !(d.semester >= 1 && d.semester <= 8)) fail(`${d.id}: bad semester`);
  if (ids.has(d.id)) fail(`duplicate id ${d.id}`);
  ids.add(d.id);
  const hk = `${d.universityId}:${d.sha256}`;
  if (hashes.has(hk)) fail(`exact duplicate within ${d.universityId}: ${d.path} == ${hashes.get(hk)}`);
  hashes.set(hk, d.path);
  if (d.path.startsWith('resources/') && !d.path.startsWith(`resources/${d.universityId}/`)) fail(`${d.id}: path outside its university folder`);
  if (!existsSync(join('public', d.path))) fail(`missing file ${d.path}`);
}
// A PDF identical in two universities must be a conscious decision, never an accident.
const byHash = new Map();
for (const d of manifest.documents) byHash.set(d.sha256, [...(byHash.get(d.sha256) ?? []), d.universityId]);
for (const [h, us] of byHash) if (new Set(us).size > 1) fail(`same PDF listed under several universities: ${h}`);

// --- on-disk PDFs must be referenced (or be a legacy file explicitly listed)
const referenced = new Set(manifest.documents.map((d) => d.path));
for (const f of publicFiles) if (f.endsWith('.pdf') && !referenced.has(f)) fail(`unreferenced PDF ${f}`);

// --- hash integrity (sampled by size to stay fast: verify all in CI with FULL_HASH=1)
const sample = process.env.FULL_HASH ? manifest.documents : manifest.documents.filter((_, i) => i % 25 === 0);
for (const d of sample) {
  const h = createHash('sha256').update(readFileSync(join('public', d.path))).digest('hex');
  if (h !== d.sha256) fail(`hash mismatch ${d.path}`);
}

// --- external links
for (const r of manifest.externalResources ?? []) {
  if (r.status === 'available' && !/^https:\/\//.test(r.url ?? '')) fail(`${r.id}: available but no https url`);
  if (r.url && /dQw4w9WgXcQ|youtu(\.be|be\.com)/i.test(r.url)) fail(`${r.id}: joke/placeholder link`);
}

// --- link hygiene in source
const srcFiles = [...walk('src'), 'index.html', 'README.md', ...publicFiles.filter((f) => /\.(html|json)$/.test(f)).map((f) => join('public', f))];
for (const f of srcFiles) {
  const t = readFileSync(f, 'utf-8');
  if (/dQw4w9WgXcQ|youtube\.com\/watch/i.test(t)) fail(`${f}: contains a YouTube/Rickroll link`);
  if (/github\.com\/(?!Aditya-xcity\b)[^"' )]*pyq/i.test(t)) fail(`${f}: unexpected GitHub repo URL`);
}

// --- nothing private may be published
const forbidden = /(^|\/)(admin|AI_LOG|node_modules|backups?|staging)(\/|$)|\.(zip|env|pem|key|log)$|(^|\/)\.env/i;
for (const f of publicFiles) if (forbidden.test(f)) fail(`forbidden file in public/: ${f}`);

// --- deployment size (GitHub Pages hard limit is 1 GB; keep a margin)
const bytes = publicFiles.reduce((n, f) => n + statSync(join('public', f)).size, 0);
const mb = bytes / 1024 / 1024;
if (mb > 900) fail(`public/ is ${mb.toFixed(0)} MB (limit 900 MB)`);

console.log(`documents: ${manifest.documents.length}  external: ${manifest.externalResources?.length ?? 0}  public size: ${mb.toFixed(0)} MB`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):`);
  problems.forEach((p) => console.error(' - ' + p));
  process.exit(1);
}
console.log('validation OK');
