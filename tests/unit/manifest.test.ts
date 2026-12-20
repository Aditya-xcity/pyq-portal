import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Manifest } from '../../src/types';

const m = JSON.parse(readFileSync('public/data/manifest.json', 'utf-8')) as Manifest;

describe('canonical manifest', () => {
  it('has unique ids and hashes per university', () => {
    expect(new Set(m.documents.map((d) => d.id)).size).toBe(m.documents.length);
    expect(new Set(m.documents.map((d) => `${d.universityId}:${d.sha256}`)).size).toBe(m.documents.length);
  });
  it('every document file exists and is under its own university', () => {
    for (const d of m.documents) {
      expect(existsSync(`public/${d.path}`), d.path).toBe(true);
      if (d.path.startsWith('resources/')) expect(d.path.startsWith(`resources/${d.universityId}/`), d.path).toBe(true);
    }
  });
  it('external resources use https URLs or are marked unavailable', () => {
    for (const r of m.externalResources ?? []) {
      if (r.status === 'available') expect(r.url, r.id).toMatch(/^https:\/\//);
      else expect(r.url).toBeNull();
    }
  });
});
