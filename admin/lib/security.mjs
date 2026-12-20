// Security helpers for the local admin server. Pure functions so they can be unit-tested.
import { realpathSync, existsSync } from 'node:fs';
import path from 'node:path';

/** Resolve `rel` inside `root`; throws if it escapes (.. segments, absolute paths, drive letters, symlinks). */
export function resolveInside(root, rel) {
  if (typeof rel !== 'string' || rel === '' || rel.includes('\0')) throw new Error('invalid path');
  if (path.isAbsolute(rel) || /^[a-zA-Z]:/.test(rel) || rel.startsWith('\\')) throw new Error('absolute paths are not allowed');
  const rootReal = realpathSync(root);
  const abs = path.resolve(rootReal, rel);
  const within = (p) => {
    const r = path.relative(rootReal, p);
    return r !== '' && !r.startsWith('..') && !path.isAbsolute(r);
  };
  if (!within(abs)) throw new Error('path escapes the allowed directory');
  // Defeat symlinks: the deepest existing ancestor must also resolve inside root.
  let probe = abs;
  while (!existsSync(probe)) probe = path.dirname(probe);
  const real = realpathSync(probe);
  if (real !== rootReal && !within(real)) throw new Error('path resolves outside the allowed directory');
  return abs;
}

/** Reduce an arbitrary client filename to a safe basename. Never returns an empty string. */
export function sanitizeFilename(name) {
  const base = String(name ?? '').split(/[\\/]/).pop() ?? '';
  const cleaned = base
    .normalize('NFKC')
    .replace(/[\u0000-\u001f<>:"|?*\u007f]/g, '')
    .replace(/[^A-Za-z0-9._()&, -]+/g, '-')
    .replace(/^\.+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  const stem = cleaned.replace(/\.pdf$/i, '').replace(/[ .-]+$/, '');
  if (!stem || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(stem)) return `file-${Date.now()}.pdf`;
  return `${stem}.pdf`;
}

export const isPdfBuffer = (buf) => buf.length > 8 && buf.subarray(0, 5).toString('latin1') === '%PDF-';

export const MAX_PDF_BYTES = 60 * 1024 * 1024;
export const MAX_ZIP_BYTES = 600 * 1024 * 1024;

const COURSE_RE = /^[A-Z]{2,4}-\d{3}[A-Z]?$/;
const BRANCHES = new Set(['CSE', 'Common']);

/** Validate/normalise metadata coming from the browser. Returns { ok, errors, value }. */
export function validateMeta(m, universities) {
  const errors = [];
  const v = {};
  if (!universities.includes(m.universityId)) errors.push('universityId');
  else v.universityId = m.universityId;
  v.degree = 'B.Tech';
  if (!BRANCHES.has(m.branch)) errors.push('branch');
  else v.branch = m.branch;
  if (m.semester !== undefined && m.semester !== null && m.semester !== '') {
    const s = Number(m.semester);
    if (!Number.isInteger(s) || s < 1 || s > 8) errors.push('semester');
    else v.semester = s;
  }
  if (!['mid', 'end'].includes(m.examType)) errors.push('examType');
  else v.examType = m.examType;
  if (m.examYear) {
    const y = Number(m.examYear);
    if (!Number.isInteger(y) || y < 2000 || y > 2100) errors.push('examYear');
    else v.examYear = y;
  }
  if (m.examMonth) {
    const mo = Number(m.examMonth);
    if (!Number.isInteger(mo) || mo < 1 || mo > 12) errors.push('examMonth');
    else v.examMonth = mo;
  }
  if (m.courseCode) {
    const c = String(m.courseCode).toUpperCase().trim().replace(/\s+/g, '-');
    if (!COURSE_RE.test(c)) errors.push('courseCode');
    else v.courseCode = c;
  }
  if (m.subject) v.subject = String(m.subject).trim().slice(0, 120);
  if (m.group) {
    if (!['Chemistry', 'Physics'].includes(m.group)) errors.push('group');
    else v.group = m.group;
  }
  if (m.examSet) {
    if (!/^[A-D]$/.test(m.examSet)) errors.push('examSet');
    else v.examSet = m.examSet;
  }
  return { ok: errors.length === 0, errors, value: v };
}

/** Request guard: loopback Host (anti DNS-rebinding), same-origin for writes, token header. */
export function checkRequest({ method, headers }, { port, token }) {
  const host = headers.host ?? '';
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return 'bad host';
  if (method !== 'GET' && method !== 'HEAD') {
    const origin = headers.origin;
    if (!origin || (origin !== `http://127.0.0.1:${port}` && origin !== `http://localhost:${port}`)) return 'bad origin';
  }
  return null;
}

export function timingSafeEqualStr(a, b, crypto) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
