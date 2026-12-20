import type { Course, PyqDocument } from '../types';

export interface Filters {
  universityId: string;
  semester: string; // '' = all, 'x' = not specified, '1'..'8'
  examType: string; // '' | 'mid' | 'end'
  year: string; // '' | '2024'
  group: string; // '' | 'Chemistry' | 'Physics'
  q: string;
  course: string; // selected course key or ''
}

export const EMPTY_FILTERS: Filters = { universityId: 'gehu', semester: '', examType: '', year: '', group: '', q: '', course: '' };

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const courseKeyOf = (d: PyqDocument) => d.courseCode ?? `name:${(d.subject ?? d.originalFilename).toLowerCase()}`;

export function haystack(d: PyqDocument, courses: Map<string, Course>): string {
  const course = d.courseCode ? courses.get(`${d.universityId}:${d.courseCode}`) : undefined;
  const code = d.courseCode ?? '';
  return normalize(
    [
      code,
      code.replace('-', ''),
      course?.name ?? '',
      d.subject ?? '',
      d.originalFilename,
      d.examYear ?? '',
      d.examType === 'mid' ? 'mid midterm midsem' : 'end endterm endsem final',
      d.semester ? `sem ${d.semester} semester ${d.semester}` : '',
      d.examMonth ? MONTH_NAMES[d.examMonth - 1] : '',
      d.group ?? '',
    ].join(' '),
  );
}

/** Every query token must occur as a substring of the document haystack. */
export function matchesQuery(hay: string, q: string): boolean {
  const tokens = normalize(q).split(' ').filter(Boolean);
  const squashed = hay.replace(/ /g, '');
  return tokens.every((t) => hay.includes(t) || squashed.includes(t));
}

/** `ignoreCourse` lets the subject list show counts for the other active filters. */
export function applyFilters(docs: PyqDocument[], f: Filters, courses: Map<string, Course>, ignoreCourse = false): PyqDocument[] {
  return docs.filter((d) => {
    if (d.universityId !== f.universityId) return false;
    if (f.semester === 'x') {
      if (d.semester !== undefined) return false;
    } else if (f.semester && d.semester !== Number(f.semester)) return false;
    if (f.examType && d.examType !== f.examType) return false;
    if (f.year && String(d.examYear ?? '') !== f.year) return false;
    if (f.group && d.group !== f.group) return false;
    if (f.q && !matchesQuery(haystack(d, courses), f.q)) return false;
    if (!ignoreCourse && f.course && courseKeyOf(d) !== f.course) return false;
    return true;
  });
}

export function sortDocs(docs: PyqDocument[]): PyqDocument[] {
  return [...docs].sort(
    (a, b) =>
      (b.examYear ?? 0) - (a.examYear ?? 0) ||
      (b.examMonth ?? 0) - (a.examMonth ?? 0) ||
      a.examType.localeCompare(b.examType) ||
      a.originalFilename.localeCompare(b.originalFilename),
  );
}
