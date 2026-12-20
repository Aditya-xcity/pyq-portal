import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, LayoutGrid, List, Search, SearchX, X } from 'lucide-react';
import { useManifest } from '../lib/data';
import { applyFilters, courseKeyOf, EMPTY_FILTERS, sortDocs, type Filters } from '../lib/search';
import { courseTitle, semesterLabel } from '../lib/format';
import { KEYS, readJSON, writeJSON } from '../lib/storage';
import { useBookmarks } from '../lib/library';
import DocItem from '../components/DocItem';
import { EmptyState, ErrorState, Loading } from '../components/States';
import type { PyqDocument } from '../types';

/** Filters live in the URL (shareable, refresh-safe); university/semester fall back to remembered choices. */
function useFilters(universities: string[]) {
  const [params, setParams] = useSearchParams();
  const hasU = params.has('u');
  const hasS = params.has('sem');
  const remembered = useMemo(
    () => ({ u: readJSON<string>(KEYS.university, ''), s: readJSON<string>(KEYS.semester, '') }),
    [],
  );
  const rawU = params.get('u') ?? (hasU ? '' : remembered.u);
  const f: Filters = {
    ...EMPTY_FILTERS,
    universityId: universities.includes(rawU) ? rawU : universities[0],
    semester: params.get('sem') ?? (hasS ? '' : remembered.s),
    examType: params.get('type') ?? '',
    year: params.get('year') ?? '',
    group: params.get('group') ?? '',
    q: params.get('q') ?? '',
    course: params.get('course') ?? '',
  };
  const set = (patch: Partial<Filters>) => {
    const next = { ...f, ...patch };
    if ('universityId' in patch && patch.universityId !== f.universityId) {
      Object.assign(next, { semester: '', examType: '', year: '', group: '', course: '' });
    }
    if ('semester' in patch) next.course = '';
    writeJSON(KEYS.university, next.universityId);
    writeJSON(KEYS.semester, next.semester);
    const p = new URLSearchParams();
    p.set('u', next.universityId);
    if (next.semester) p.set('sem', next.semester);
    if (next.examType) p.set('type', next.examType);
    if (next.year) p.set('year', next.year);
    if (next.group) p.set('group', next.group);
    if (next.q) p.set('q', next.q);
    if (next.course) p.set('course', next.course);
    setParams(p, { replace: true });
  };
  return [f, set] as const;
}

const unique = <T,>(xs: T[]) => [...new Set(xs)];

function Segmented({ label, value, options, onChange }: { label: string; value: string; options: { v: string; l: string }[]; onChange: (v: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o.v} className="chip" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

export default function Explorer() {
  const state = useManifest();
  if (state.status === 'loading') return <Loading label="Loading question papers…" />;
  if (state.status === 'error') return <ErrorState message={state.message} retry={state.retry} />;
  return <ExplorerInner state={state} />;
}

function ExplorerInner({ state }: { state: Extract<ReturnType<typeof useManifest>, { status: 'ready' }> }) {
  const { manifest, courses } = state;
  const [f, setF] = useFilters(manifest.universities.map((u) => u.id));
  const uni = manifest.universities.find((u) => u.id === f.universityId)!;
  const [view, setViewState] = useState<'grid' | 'list'>(() => (readJSON<string>(KEYS.view, 'list') === 'grid' ? 'grid' : 'list'));
  const setView = (v: 'grid' | 'list') => {
    setViewState(v);
    writeJSON(KEYS.view, v);
  };
  const bm = useBookmarks();
  const [q, setQ] = useState(f.q);
  useEffect(() => setQ(f.q), [f.q]);
  useEffect(() => {
    const t = setTimeout(() => q !== f.q && setF({ q }), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const uniDocs = useMemo(() => manifest.documents.filter((d) => d.universityId === f.universityId), [manifest, f.universityId]);
  const semesters = useMemo(() => unique(uniDocs.map((d) => d.semester)).filter((s): s is number => s !== undefined).sort((a, b) => a - b), [uniDocs]);
  const hasUnspecified = uniDocs.some((d) => d.semester === undefined);
  const years = useMemo(() => unique(uniDocs.map((d) => d.examYear)).filter((y): y is number => !!y).sort((a, b) => b - a), [uniDocs]);
  const groups = useMemo(() => unique(uniDocs.map((d) => d.group)).filter((g): g is string => !!g), [uniDocs]);

  const forSubjects = useMemo(() => applyFilters(manifest.documents, f, courses, true), [manifest, f, courses]);
  const docs = useMemo(() => sortDocs(applyFilters(manifest.documents, f, courses)), [manifest, f, courses]);
  const subjects = useMemo(() => {
    const map = new Map<string, { key: string; title: string; code?: string; n: number }>();
    for (const d of forSubjects) {
      const key = courseKeyOf(d);
      const cur = map.get(key) ?? { key, title: courseTitle(d, courses), code: d.courseCode, n: 0 };
      cur.n++;
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => a.title.localeCompare(b.title));
  }, [forSubjects, courses]);

  const selected = subjects.find((s) => s.key === f.course);
  const grouped = useMemo(() => {
    const g = new Map<string, PyqDocument[]>();
    docs.forEach((d) => g.set(courseKeyOf(d), [...(g.get(courseKeyOf(d)) ?? []), d]));
    return [...g.entries()];
  }, [docs]);
  const active = [f.semester, f.examType, f.year, f.group, f.q, f.course].some(Boolean);

  return (
    <div>
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link to="/" className="hover:text-fg">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        <button className="hover:text-fg" onClick={() => setF({ semester: '', course: '' })}>{uni.short}</button>
        {f.semester && (
          <>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            <button className="hover:text-fg" onClick={() => setF({ course: '' })}>{f.semester === 'x' ? 'Semester not specified' : `Semester ${f.semester}`}</button>
          </>
        )}
        {selected && (
          <>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            <span aria-current="page" className="text-fg">{selected.title}</span>
          </>
        )}
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Question papers</h1>
          <p className="text-sm text-muted">{uni.name}: B.Tech CSE and common first-year papers</p>
        </div>
        <Segmented
          label="University"
          value={f.universityId}
          onChange={(v) => setF({ universityId: v as Filters['universityId'] })}
          options={manifest.universities.map((u) => ({ v: u.id, l: `${u.short} (${manifest.documents.filter((d) => d.universityId === u.id).length})` }))}
        />
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" aria-hidden />
          <input
            type="search"
            className="field !pl-9"
            placeholder="Search by subject, course code (TCS-509), year…"
            aria-label="Search question papers"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="field !w-auto" aria-label="Exam type" value={f.examType} onChange={(e) => setF({ examType: e.target.value })}>
            <option value="">All exams</option>
            <option value="mid">Mid-term</option>
            <option value="end">End-term</option>
          </select>
          <select className="field !w-auto" aria-label="Exam year" value={f.year} onChange={(e) => setF({ year: e.target.value })}>
            <option value="">All years</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          {groups.length > 0 && (
            <select className="field !w-auto" aria-label="Chemistry or Physics group" value={f.group} onChange={(e) => setF({ group: e.target.value })}>
              <option value="">Both groups</option>
              {groups.map((g) => <option key={g} value={g}>{g} group</option>)}
            </select>
          )}
        </div>
      </div>

      <div className="mt-3 overflow-x-auto pb-1">
        <Segmented
          label="Semester"
          value={f.semester}
          onChange={(v) => setF({ semester: v })}
          options={[
            { v: '', l: 'All semesters' },
            ...semesters.map((s) => ({ v: String(s), l: `Sem ${s}` })),
            ...(hasUnspecified ? [{ v: 'x', l: 'Not specified' }] : []),
          ]}
        />
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside aria-label="Subjects">
          <details className="card lg:!border-0 lg:!bg-transparent" open={typeof window !== 'undefined' && window.innerWidth >= 1024}>
            <summary className="cursor-pointer px-3 py-2.5 font-medium lg:hidden">Subjects ({subjects.length})</summary>
            <div className="hidden px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-muted lg:block">Subjects ({subjects.length})</div>
            <ul className="max-h-72 overflow-y-auto p-1 lg:max-h-[70vh]">
              <li>
                <button className={`flex min-h-10 w-full items-center justify-between rounded-md px-2 text-left text-sm ${!f.course ? 'bg-accentsoft text-accent' : 'hover:bg-surface2'}`} onClick={() => setF({ course: '' })}>
                  <span>All subjects</span><span className="text-xs">{forSubjects.length}</span>
                </button>
              </li>
              {subjects.map((s) => (
                <li key={s.key}>
                  <button
                    aria-pressed={f.course === s.key}
                    className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-2 text-left text-sm ${f.course === s.key ? 'bg-accentsoft text-accent' : 'hover:bg-surface2'}`}
                    onClick={() => setF({ course: s.key })}
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{s.title}</span>
                      {s.code && <span className="block font-mono text-xs text-muted">{s.code}</span>}
                    </span>
                    <span className="text-xs">{s.n}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        </aside>

        <section aria-label="Results">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted" role="status" data-testid="result-count">
              {docs.length} {docs.length === 1 ? 'paper' : 'papers'}
              {active && (
                <button className="ml-2 inline-flex items-center gap-1 text-accent underline" onClick={() => { setQ(''); setF({ semester: '', examType: '', year: '', group: '', q: '', course: '' }); }}>
                  <X className="h-3 w-3" aria-hidden /> Clear filters
                </button>
              )}
            </p>
            <div role="group" aria-label="Layout" className="flex gap-1">
              <button className="btn !min-h-9 !px-2.5" aria-pressed={view === 'list'} aria-label="List view" onClick={() => setView('list')}>
                <List className={`h-4 w-4 ${view === 'list' ? 'text-accent' : ''}`} aria-hidden />
              </button>
              <button className="btn !min-h-9 !px-2.5" aria-pressed={view === 'grid'} aria-label="Grid view" onClick={() => setView('grid')}>
                <LayoutGrid className={`h-4 w-4 ${view === 'grid' ? 'text-accent' : ''}`} aria-hidden />
              </button>
            </div>
          </div>
          {docs.length === 0 ? (
            <EmptyState icon={<SearchX className="h-8 w-8" aria-hidden />} title="No papers match">
              Try removing a filter or searching by course code. {uni.short} papers are never mixed with the other university's.
            </EmptyState>
          ) : (
            <div className="space-y-6">
              {grouped.map(([key, items]) => (
                <div key={key}>
                  {!f.course && (
                    <h2 className="mb-2 flex flex-wrap items-baseline gap-2 text-sm font-semibold">
                      {courseTitle(items[0], courses)}
                      {items[0].courseCode && <span className="font-mono text-xs font-normal text-muted">{items[0].courseCode}</span>}
                      {!f.semester && items[0].semester !== undefined && <span className="text-xs font-normal text-muted">{semesterLabel(items[0].semester)}</span>}
                    </h2>
                  )}
                  <ul className={view === 'grid' ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-2'}>
                    {items.map((d) => (
                      <DocItem key={d.id} doc={d} courses={courses} layout={view} bookmarked={bm.has(d.id)} onToggleBookmark={bm.toggle} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
