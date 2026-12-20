import { Link } from 'react-router-dom';
import { ArrowRight, BookMarked, FileText, FlaskConical, GraduationCap, NotebookText } from 'lucide-react';
import { useManifest } from '../lib/data';

const CARDS = [
  { to: '/pyq', title: 'PYQs', icon: FileText, desc: 'Previous year question papers for GEHU and GEU, searchable by semester, subject, course code and year.' },
  { to: '/notes', title: 'Notes', icon: NotebookText, desc: 'Subject notes shared by students.' },
  { to: '/lab-manuals', title: 'Lab manuals', icon: FlaskConical, desc: 'Lab manuals and term-work files for semesters 1 to 4.' },
  { to: '/syllabus', title: 'Syllabus', icon: GraduationCap, desc: 'Semester-wise syllabus folders.' },
  { to: '/front-pages', title: 'Front pages', icon: BookMarked, desc: 'Ready-made introduction pages for assignments and practical files.' },
];

export default function Gateway() {
  const m = useManifest();
  const counts =
    m.status === 'ready'
      ? m.manifest.universities.map((u) => ({ short: u.short, n: m.manifest.documents.filter((d) => d.universityId === u.id).length }))
      : [];
  return (
    <div>
      <section className="py-6 sm:py-10">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Study resources for Graphic Era students</h1>
        <p className="mt-3 max-w-2xl text-muted">
          One place for previous year question papers, notes, lab manuals, syllabus and front pages. Choose a category to get started.
        </p>
        {counts.length > 0 && (
          <p className="mt-3 text-sm text-muted" data-testid="gateway-counts">
            PYQ index: {counts.map((c) => `${c.n} papers (${c.short})`).join(' · ')}
          </p>
        )}
      </section>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Resource categories">
        {CARDS.map(({ to, title, icon: Icon, desc }) => (
          <li key={to}>
            <Link to={to} className="card group flex h-full flex-col p-5 hover:border-accent" data-testid={`card-${to.slice(1)}`}>
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-accentsoft text-accent">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <h2 className="mt-4 text-lg font-semibold">{title}</h2>
              <p className="mt-1 flex-1 text-sm text-muted">{desc}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent">
                Open <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
