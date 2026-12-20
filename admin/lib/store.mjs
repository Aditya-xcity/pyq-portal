// Manifest, draft and trash persistence for the local admin.
// Everything user-controlled is validated before it reaches the filesystem.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveInside, sanitizeFilename } from './security.mjs';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const PUBLIC = path.join(REPO, 'public');
export const LOCAL = path.join(REPO, '.local'); // gitignored: inbox, drafts, trash
export const INBOX = path.join(LOCAL, 'inbox');
export const TRASH = path.join(LOCAL, 'trash');
const MANIFEST = path.join(PUBLIC, 'data', 'manifest.json');
const DRAFTS = path.join(LOCAL, 'drafts.json');

for (const d of [INBOX, TRASH]) mkdirSync(d, { recursive: true });

const atomicWrite = (file, text) => {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, text);
  renameSync(tmp, file);
};

export const loadManifest = () => JSON.parse(readFileSync(MANIFEST, 'utf-8'));
export function saveManifest(m) {
  m.generated = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  atomicWrite(MANIFEST, JSON.stringify(m, null, 1) + '\n');
}
export const loadDrafts = () => (existsSync(DRAFTS) ? JSON.parse(readFileSync(DRAFTS, 'utf-8')) : {});
export const saveDrafts = (d) => atomicWrite(DRAFTS, JSON.stringify(d, null, 1));

export const sha256File = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

export function listInbox() {
  const out = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile() && /\.pdf$/i.test(e.name)) {
        out.push({ rel: path.relative(INBOX, p).split(path.sep).join('/'), size: statSync(p).size });
      }
    }
  };
  walk(INBOX);
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

/** resources/<uni>/<branch>/sem<N|x>/<type>/<code|unspecified>/<file> */
export function targetPath(meta, filename, sha) {
  const folder = `resources/${meta.universityId}/${meta.branch.toLowerCase()}/sem${meta.semester ?? 'x'}/${meta.examType}/${meta.courseCode ?? 'unspecified'}`;
  let rel = `${folder}/${sanitizeFilename(filename)}`;
  if (existsSync(path.join(PUBLIC, rel))) rel = rel.replace(/\.pdf$/, `-${sha.slice(0, 8)}.pdf`);
  return rel;
}

export function docFromMeta(meta, { filename, sha, size, rel }) {
  const d = {
    id: 'pyq-' + sha.slice(0, 12),
    universityId: meta.universityId,
    degree: 'B.Tech',
    branch: meta.branch,
    semester: meta.semester,
    group: meta.group,
    subject: meta.subject,
    courseCode: meta.courseCode,
    resourceType: 'pyq',
    examType: meta.examType,
    examYear: meta.examYear,
    examMonth: meta.examMonth,
    examSet: meta.examSet,
    originalFilename: filename,
    path: rel,
    sizeBytes: size,
    sha256: sha,
    status: 'published',
  };
  return Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined));
}

const sortDocs = (docs) =>
  docs.sort(
    (a, b) =>
      a.universityId.localeCompare(b.universityId) ||
      (a.semester ?? 99) - (b.semester ?? 99) ||
      a.examType.localeCompare(b.examType) ||
      a.path.localeCompare(b.path),
  );

/** Move an inbox file into public/. Refuses to overwrite and refuses duplicates within a university. */
export function publishFromInbox(inboxRel, meta) {
  const src = resolveInside(INBOX, inboxRel);
  const sha = sha256File(src);
  const m = loadManifest();
  const dup = m.documents.find((d) => d.universityId === meta.universityId && d.sha256 === sha);
  if (dup) throw new Error(`duplicate of existing document ${dup.path}`);
  const other = m.documents.find((d) => d.sha256 === sha && d.universityId !== meta.universityId);
  const filename = path.basename(src);
  const rel = targetPath(meta, filename, sha);
  const dest = resolveInside(PUBLIC, rel);
  if (existsSync(dest)) throw new Error('target exists');
  mkdirSync(path.dirname(dest), { recursive: true });
  renameSync(src, dest);
  m.documents.push(docFromMeta(meta, { filename, sha, size: statSync(dest).size, rel }));
  sortDocs(m.documents);
  saveManifest(m);
  return { path: rel, warning: other ? `identical file also exists under ${other.universityId}` : undefined };
}

/** Soft delete: copy the file into .local/trash, drop it from the manifest, then remove the public copy. */
export function trashDocument(id) {
  const m = loadManifest();
  const i = m.documents.findIndex((d) => d.id === id);
  if (i < 0) throw new Error('unknown document');
  const doc = m.documents[i];
  const src = resolveInside(PUBLIC, doc.path);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const bucket = path.join(TRASH, `${stamp}__${doc.id}`);
  mkdirSync(bucket, { recursive: true });
  copyFileSync(src, path.join(bucket, 'file.pdf'));
  writeFileSync(path.join(bucket, 'doc.json'), JSON.stringify(doc, null, 1));
  m.documents.splice(i, 1);
  saveManifest(m);
  rmSync(src);
  return path.basename(bucket);
}

export const listTrash = () =>
  readdirSync(TRASH, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort()
    .reverse();

export function restoreFromTrash(bucketName) {
  const bucket = resolveInside(TRASH, bucketName);
  const doc = JSON.parse(readFileSync(path.join(bucket, 'doc.json'), 'utf-8'));
  const dest = resolveInside(PUBLIC, doc.path);
  if (existsSync(dest)) throw new Error('a file already exists at the original location');
  const m = loadManifest();
  if (m.documents.some((d) => d.id === doc.id)) throw new Error('document already present');
  mkdirSync(path.dirname(dest), { recursive: true });
  copyFileSync(path.join(bucket, 'file.pdf'), dest);
  m.documents.push(doc);
  sortDocs(m.documents);
  saveManifest(m);
  rmSync(bucket, { recursive: true });
}

const EDITABLE = ['universityId', 'branch', 'semester', 'group', 'subject', 'courseCode', 'examType', 'examYear', 'examMonth', 'examSet'];

/** Edit metadata of a published document; moves new-layout files when their classification changes. */
export function updateDocument(id, meta) {
  const m = loadManifest();
  const doc = m.documents.find((d) => d.id === id);
  if (!doc) throw new Error('unknown document');
  const next = { ...doc };
  for (const k of EDITABLE) {
    if (meta[k] === undefined) delete next[k];
    else next[k] = meta[k];
  }
  if (next.universityId !== doc.universityId && m.documents.some((d) => d.universityId === next.universityId && d.sha256 === doc.sha256)) {
    throw new Error('duplicate in target university');
  }
  // Legacy BTech_CSE paths stay put so previously shared links keep working.
  if (!doc.path.startsWith('BTech_CSE/')) {
    const rel = targetPath(next, path.basename(doc.path), doc.sha256);
    if (rel !== doc.path) {
      const from = resolveInside(PUBLIC, doc.path);
      const to = resolveInside(PUBLIC, rel);
      if (existsSync(to)) throw new Error('target exists');
      mkdirSync(path.dirname(to), { recursive: true });
      renameSync(from, to);
      next.path = rel;
    }
  } else if (next.universityId !== doc.universityId) {
    throw new Error('legacy files cannot change university');
  }
  for (const k of Object.keys(doc)) delete doc[k];
  Object.assign(doc, next);
  saveManifest(m);
  return doc;
}
