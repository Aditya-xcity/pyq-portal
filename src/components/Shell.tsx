import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { BookMarked, FileText, FlaskConical, GraduationCap, Library, Menu, Monitor, Moon, NotebookText, Sun, X } from 'lucide-react';
import { useTheme, type ThemeChoice } from '../lib/theme';

function Github({ className }: { className?: string; 'aria-hidden'?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 .5A11.5 11.5 0 0 0 .5 12c0 5.08 3.29 9.38 7.86 10.9.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12 11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

export const REPO_URL = 'https://github.com/Aditya-xcity/pyq-portal';

export const NAV = [
  { to: '/pyq', label: 'PYQs', icon: FileText },
  { to: '/notes', label: 'Notes', icon: NotebookText },
  { to: '/lab-manuals', label: 'Lab manuals', icon: FlaskConical },
  { to: '/syllabus', label: 'Syllabus', icon: GraduationCap },
  { to: '/front-pages', label: 'Front pages', icon: BookMarked },
] as const;

const THEMES: { id: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
];

function ThemeSwitch() {
  const { choice, set } = useTheme();
  const next = THEMES[(THEMES.findIndex((t) => t.id === choice) + 1) % THEMES.length];
  const Current = THEMES.find((t) => t.id === choice)!.icon;
  return (
    <>
      {/* Narrow screens: one button that cycles light, dark, system. */}
      <button className="btn !px-2.5 sm:hidden" aria-label={`Theme: ${choice}. Switch to ${next.label}`} onClick={() => set(next.id)}>
        <Current className="h-4 w-4" aria-hidden />
      </button>
      <div role="group" aria-label="Theme" className="hidden rounded-lg border border-line bg-surface p-0.5 sm:flex">
        {THEMES.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            aria-pressed={choice === id}
            aria-label={`${label} theme`}
            title={`${label} theme`}
            onClick={() => set(id)}
            className={`grid h-9 w-9 place-items-center rounded-md ${choice === id ? 'bg-accentsoft text-accent' : 'text-muted hover:text-fg'}`}
          >
            <Icon className="h-4 w-4" aria-hidden />
          </button>
        ))}
      </div>
    </>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const link = ({ isActive }: { isActive: boolean }) =>
    `min-h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium ${isActive ? 'bg-accentsoft text-accent' : 'text-muted hover:text-fg'}`;

  return (
    <div className="flex min-h-screen flex-col">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:gap-3">
          <Link to="/" className="flex items-center gap-2 font-semibold" aria-label="PYQ Portal home">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-accentfg">
              <FileText className="h-4 w-4" aria-hidden />
            </span>
            PYQ Portal
          </Link>
          <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
            {NAV.map(({ to, label }) => (
              <NavLink key={to} to={to} className={(a) => `inline-flex ${link(a)}`}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <NavLink to="/library" className={(a) => `${link(a)} hidden lg:inline-flex`} aria-label="My library: bookmarks and recent papers">
              <Library className="h-4 w-4" aria-hidden /> Library
            </NavLink>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="btn hidden lg:inline-flex" aria-label="GitHub repository (opens in a new tab)">
              <Github className="h-4 w-4" aria-hidden /> GitHub
            </a>
            <ThemeSwitch />
            <button
              className="btn lg:hidden"
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              aria-controls="mobile-nav"
              onClick={() => setOpen((o) => !o)}
            >
              {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
            </button>
          </div>
        </div>
        {open && (
          <nav id="mobile-nav" aria-label="Mobile" className="border-t border-line bg-surface px-4 py-2 lg:hidden">
            {[...NAV, { to: '/library', label: 'Library', icon: Library }].map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-md px-2 ${isActive ? 'text-accent' : ''}`}>
                <Icon className="h-4 w-4" aria-hidden /> {label}
              </NavLink>
            ))}
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-3 px-2">
              <Github className="h-4 w-4" aria-hidden /> GitHub
            </a>
          </nav>
        )}
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>
      <footer className="border-t border-line py-5 text-center text-sm text-muted">
        Maintained by{' '}
        <a className="text-accent underline" href="https://github.com/Aditya-xcity" target="_blank" rel="noopener noreferrer">
          Aditya Bhardwaj
        </a>{' '}
        ·{' '}
        <a className="text-accent underline" href={REPO_URL} target="_blank" rel="noopener noreferrer">
          Source on GitHub
        </a>
        <div className="mt-1">Not an official university website.</div>
      </footer>
    </div>
  );
}
