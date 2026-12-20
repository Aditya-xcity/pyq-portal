import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkRequest, isPdfBuffer, resolveInside, sanitizeFilename, validateMeta } from '../../admin/lib/security.mjs';

const root = mkdtempSync(path.join(tmpdir(), 'pyq-sec-'));
mkdirSync(path.join(root, 'a'));
writeFileSync(path.join(root, 'a', 'ok.pdf'), '%PDF-1.4');

describe('resolveInside', () => {
  it('accepts paths inside the root', () => {
    expect(resolveInside(root, 'a/ok.pdf')).toContain('ok.pdf');
  });
  it.each(['../x', 'a/../../x', '/etc/passwd', 'C:\\Windows\\win.ini', '\\\\server\\share', '', 'a/\0b', '..', '.'])('rejects %j', (p) => {
    expect(() => resolveInside(root, p)).toThrow();
  });
  it('rejects a sibling directory that merely shares the prefix', () => {
    const sibling = root + '-evil';
    mkdirSync(sibling);
    expect(() => resolveInside(root, `../${path.basename(sibling)}/x`)).toThrow();
  });
  it('rejects symlink escapes', () => {
    const outside = mkdtempSync(path.join(tmpdir(), 'pyq-out-'));
    try {
      symlinkSync(outside, path.join(root, 'link'), 'junction');
    } catch {
      return; // links cannot be created in this environment
    }
    expect(() => resolveInside(root, 'link/secret.pdf')).toThrow();
  });
});

describe('sanitizeFilename', () => {
  it('strips directories', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd.pdf');
    expect(sanitizeFilename('C:\\x\\y\\paper.pdf')).toBe('paper.pdf');
  });
  it('never yields reserved or hidden names', () => {
    expect(sanitizeFilename('CON.pdf')).toMatch(/^file-\d+\.pdf$/);
    expect(sanitizeFilename('.htaccess')).toBe('htaccess.pdf');
    expect(sanitizeFilename('')).toMatch(/^file-\d+\.pdf$/);
  });
  it('always ends with .pdf and has no separators or angle brackets', () => {
    for (const n of ['x.exe', 'a/b', 'a\\b', '<script>.pdf', 'ünï.pdf']) {
      const s = sanitizeFilename(n);
      expect(s.endsWith('.pdf')).toBe(true);
      expect(s).not.toMatch(/[\\/<>]/);
    }
  });
});

describe('isPdfBuffer', () => {
  it('checks magic bytes', () => {
    expect(isPdfBuffer(Buffer.from('%PDF-1.7 ....'))).toBe(true);
    expect(isPdfBuffer(Buffer.from('MZ this is not a pdf'))).toBe(false);
  });
});

describe('validateMeta', () => {
  const unis = ['gehu', 'geu'];
  it('accepts a good record and normalises the course code', () => {
    const r = validateMeta({ universityId: 'gehu', branch: 'CSE', semester: '5', examType: 'mid', examYear: '2025', courseCode: 'tcs 509' }, unis);
    expect(r.ok).toBe(true);
    expect(r.value).toMatchObject({ semester: 5, courseCode: 'TCS-509', examYear: 2025 });
  });
  it('rejects bad values', () => {
    const r = validateMeta({ universityId: 'mit', branch: 'XX', semester: 9, examType: 'quiz', examYear: 1900, courseCode: '../x', examSet: 'Z' }, unis);
    expect(r.errors).toEqual(expect.arrayContaining(['universityId', 'branch', 'semester', 'examType', 'examYear', 'courseCode', 'examSet']));
  });
});

describe('checkRequest', () => {
  const ctx = { port: 4310, token: 't' };
  it('blocks non-loopback hosts (DNS rebinding)', () => {
    expect(checkRequest({ method: 'GET', headers: { host: 'evil.example:4310' } }, ctx)).toBe('bad host');
  });
  it('requires same-origin for writes', () => {
    expect(checkRequest({ method: 'POST', headers: { host: '127.0.0.1:4310' } }, ctx)).toBe('bad origin');
    expect(checkRequest({ method: 'POST', headers: { host: '127.0.0.1:4310', origin: 'https://evil.example' } }, ctx)).toBe('bad origin');
    expect(checkRequest({ method: 'POST', headers: { host: '127.0.0.1:4310', origin: 'http://127.0.0.1:4310' } }, ctx)).toBeNull();
  });
});
