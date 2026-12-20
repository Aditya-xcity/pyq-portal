// Verifies every manifest document is served as a PDF at its encoded URL.
// Usage: node tools/check-links.mjs [baseUrl]   (default: local vite preview)
import { readFileSync } from 'node:fs';

const base = (process.argv[2] ?? 'http://127.0.0.1:4173/pyq-portal/').replace(/\/?$/, '/');
const m = JSON.parse(readFileSync('public/data/manifest.json', 'utf-8'));
// Must match fileUrl() in src/lib/format.ts
const enc = (p) => encodeURI(p).replace(/[#?]/g, (c) => (c === '#' ? '%23' : '%3F'));
let bad = 0;
const queue = [...m.documents];
async function worker() {
  for (let d; (d = queue.pop()); ) {
    const url = base + enc(d.path);
    try {
      const r = await fetch(url, { method: 'HEAD' });
      const type = r.headers.get('content-type') ?? '';
      if (!r.ok || !type.includes('pdf')) throw new Error(`${r.status} ${type}`);
    } catch (e) {
      bad++;
      console.error('BROKEN', d.path, String(e.message ?? e));
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
console.log(`${m.documents.length - bad}/${m.documents.length} documents reachable`);
process.exit(bad ? 1 : 0);
