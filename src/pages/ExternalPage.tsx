import { ExternalLink, Hourglass, NotebookText } from 'lucide-react';
import { useManifest } from '../lib/data';
import { EmptyState, ErrorState, Loading } from '../components/States';
import type { ExternalResource } from '../types';

type Kind = Exclude<ExternalResource['resourceType'], 'pyq'>;

const COPY: Record<Exclude<Kind, 'pyq'>, { title: string; intro: string; empty?: string }> = {
  'lab-manual': { title: 'Lab manuals', intro: 'Lab manuals and term-work files, hosted on Google Drive. Links open in a new tab.' },
  syllabus: { title: 'Syllabus', intro: 'Semester-wise syllabus folders, hosted on Google Drive.' },
  'front-page': { title: 'Front pages', intro: 'Introduction pages for assignments and practical files, hosted on Google Drive.' },
  notes: { title: 'Notes', intro: 'Subject notes.', empty: 'No notes have been added yet. Notes will appear here once they are contributed.' },
};

function semLabel(s?: number[]) {
  if (!s?.length) return null;
  return s.length === 1 ? `Semester ${s[0]}` : `Semesters ${s.join(' & ')}`;
}

export default function ExternalPage({ kind }: { kind: Kind }) {
  const state = useManifest();
  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorState message={state.message} retry={state.retry} />;
  const items = (state.manifest.externalResources ?? []).filter((r) => r.resourceType === kind);
  const c = COPY[kind];
  // Group by semester label so lab manuals/syllabus read like a short index.
  const groups = new Map<string, ExternalResource[]>();
  items.forEach((r) => groups.set(semLabel(r.semesters) ?? 'All semesters', [...(groups.get(semLabel(r.semesters) ?? 'All semesters') ?? []), r]));
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
      <p className="mt-1 text-sm text-muted">{c.intro}</p>
      {items.length === 0 ? (
        <div className="mt-6">
          <EmptyState icon={<NotebookText className="h-8 w-8" aria-hidden />} title={`No ${c.title.toLowerCase()} yet`}>
            {c.empty ?? 'Nothing has been added to this section yet.'}
          </EmptyState>
        </div>
      ) : (
        <div className="mt-5 space-y-6">
          {[...groups.entries()].map(([label, rs]) => (
            <section key={label} aria-label={label}>
              {(groups.size > 1 || label !== 'All semesters') && <h2 className="mb-2 text-sm font-semibold text-muted">{label}</h2>}
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {rs.map((r) => (
                  <li key={r.id} className="card flex min-w-0 items-center justify-between gap-3 p-3" data-testid="external-item">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{r.title}</div>
                      {r.description && <div className="truncate text-sm text-muted">{r.description}</div>}
                    </div>
                    {r.status === 'available' && r.url ? (
                      <a className="btn shrink-0" href={r.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${r.title} (opens in a new tab)`}>
                        Open <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface2 px-2.5 py-1 text-xs text-muted">
                        <Hourglass className="h-3 w-3" aria-hidden /> Not available yet
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
