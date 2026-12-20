import { describe, expect, it } from 'vitest';
import { applyFilters, EMPTY_FILTERS, haystack, matchesQuery, normalize } from '../../src/lib/search';
import type { Course, PyqDocument } from '../../src/types';

const doc = (o: Partial<PyqDocument>): PyqDocument => ({
  id: 'x', universityId: 'gehu', degree: 'B.Tech', branch: 'CSE', resourceType: 'pyq', examType: 'mid',
  originalFilename: 'a.pdf', path: 'a.pdf', sizeBytes: 1, sha256: '0', status: 'published', ...o,
});
const courses = new Map<string, Course>([['gehu:TCS-509', { universityId: 'gehu', code: 'TCS-509', name: 'Machine Learning', nameVariants: [] }]]);

describe('search', () => {
  it('normalizes punctuation', () => expect(normalize(' TCS-509,  Mid ')).toBe('tcs 509 mid'));
  it('matches course code with or without dash', () => {
    const h = haystack(doc({ courseCode: 'TCS-509', semester: 5, examYear: 2024 }), courses);
    expect(matchesQuery(h, 'tcs-509')).toBe(true);
    expect(matchesQuery(h, 'tcs509')).toBe(true);
    expect(matchesQuery(h, 'machine learning 2024')).toBe(true);
    expect(matchesQuery(h, 'tcs-510')).toBe(false);
  });
  it('never mixes universities', () => {
    const docs = [doc({ id: '1', universityId: 'gehu' }), doc({ id: '2', universityId: 'geu' })];
    expect(applyFilters(docs, { ...EMPTY_FILTERS, universityId: 'geu' }, courses).map((d) => d.id)).toEqual(['2']);
  });
  it('combines filters', () => {
    const docs = [
      doc({ id: '1', semester: 5, examType: 'mid', examYear: 2024 }),
      doc({ id: '2', semester: 5, examType: 'end', examYear: 2024 }),
      doc({ id: '3', semester: 3, examType: 'mid', examYear: 2024 }),
      doc({ id: '4', examType: 'mid' }),
    ];
    const f = { ...EMPTY_FILTERS, semester: '5', examType: 'mid', year: '2024' };
    expect(applyFilters(docs, f, courses).map((d) => d.id)).toEqual(['1']);
    expect(applyFilters(docs, { ...EMPTY_FILTERS, semester: 'x' }, courses).map((d) => d.id)).toEqual(['4']);
  });
});
