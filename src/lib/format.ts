import type { Course, ExamType, PyqDocument } from '../types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const examTypeLabel = (t: ExamType) => (t === 'mid' ? 'Mid-term' : 'End-term');

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function examLabel(d: Pick<PyqDocument, 'examType' | 'examYear' | 'examMonth' | 'examSet'>): string {
  const when = d.examYear ? `${d.examMonth ? MONTHS[d.examMonth - 1] + ' ' : ''}${d.examYear}` : 'Year unknown';
  return `${examTypeLabel(d.examType)} · ${when}${d.examSet ? ` · Set ${d.examSet}` : ''}`;
}

export function semesterLabel(s?: number): string {
  return s ? `Semester ${s}` : 'Semester not specified';
}

export function courseTitle(d: PyqDocument, courses: Map<string, Course>): string {
  const c = d.courseCode ? courses.get(`${d.universityId}:${d.courseCode}`) : undefined;
  return c?.name ?? d.subject ?? d.courseCode ?? d.originalFilename.replace(/\.pdf$/i, '');
}

/** URL of a published resource, safe for spaces, ampersands and parentheses. */
export function fileUrl(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${encodeURI(path).replace(/[#?]/g, (c) => (c === '#' ? '%23' : '%3F'))}`;
}
