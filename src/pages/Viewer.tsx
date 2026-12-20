import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Bookmark, BookmarkCheck, Check, Download, ExternalLink, FileX, Link2, Maximize2 } from 'lucide-react';
import { useManifest } from '../lib/data';
import { useBookmarks, useRecents } from '../lib/library';
import { courseTitle, examLabel, fileUrl, formatSize, semesterLabel } from '../lib/format';
import { EmptyState, ErrorState, Loading } from '../components/States';

export default function Viewer() {
  const { id } = useParams();
  const state = useManifest();
  const bm = useBookmarks();
  const recents = useRecents();
  const frame = useRef<HTMLIFrameElement>(null);
  const [copied, setCopied] = useState(false);

  const doc = state.status === 'ready' ? state.manifest.documents.find((d) => d.id === id) : undefined;
  useEffect(() => {
    if (doc) recents.add(doc.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id]);

  if (state.status === 'loading') return <Loading label="Loading paper…" />;
  if (state.status === 'error') return <ErrorState message={state.message} retry={state.retry} />;
  if (!doc) {
    return (
      <EmptyState icon={<FileX className="h-8 w-8" aria-hidden />} title="Paper not found">
        This link may be outdated.{' '}
        <Link to="/pyq" className="text-accent underline">Browse all papers</Link>
      </EmptyState>
    );
  }
  const uni = state.manifest.universities.find((u) => u.id === doc.universityId)!;
  const title = courseTitle(doc, state.courses);
  const url = fileUrl(doc.path);
  const marked = bm.has(doc.id);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Copy this link', window.location.href);
    }
  };
  return (
    <div>
      <Link to={`/pyq?u=${doc.universityId}${doc.semester ? `&sem=${doc.semester}` : ''}`} className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm text-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to {uni.short} papers
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
          <p className="mt-1 text-sm text-muted">
            {uni.short} · {doc.courseCode && <span className="font-mono">{doc.courseCode} · </span>}
            {examLabel(doc)} · {semesterLabel(doc.semester)} · {formatSize(doc.sizeBytes)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn" aria-pressed={marked} onClick={() => bm.toggle(doc.id)}>
            {marked ? <BookmarkCheck className="h-4 w-4 text-accent" aria-hidden /> : <Bookmark className="h-4 w-4" aria-hidden />}
            {marked ? 'Bookmarked' : 'Bookmark'}
          </button>
          <button className="btn" onClick={copy}>
            {copied ? <Check className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />}
            {copied ? 'Link copied' : 'Copy link'}
          </button>
          <button className="btn" onClick={() => frame.current?.requestFullscreen?.().catch(() => window.open(url, '_blank', 'noopener'))}>
            <Maximize2 className="h-4 w-4" aria-hidden /> Fullscreen
          </button>
          <a className="btn" href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-4 w-4" aria-hidden /> Open in new tab
          </a>
          <a className="btn btn-primary" href={url} download>
            <Download className="h-4 w-4" aria-hidden /> Download
          </a>
        </div>
      </div>

      {/* The browser's built-in PDF viewer provides zoom and page navigation. Loaded lazily, only for this page. */}
      <iframe ref={frame} title={`${title} – ${examLabel(doc)}`} src={`${url}#view=FitH`} loading="lazy" className="mt-4 h-[75vh] w-full rounded-lg border border-line bg-surface" />
      <p className="mt-2 text-sm text-muted">
        Preview not showing (some phones don't embed PDFs)?{' '}
        <a className="text-accent underline" href={url} target="_blank" rel="noopener noreferrer">Open the PDF directly</a>.
      </p>
      {doc.notes && doc.notes.length > 0 && (
        <p className="mt-2 rounded-md bg-warnbg px-3 py-2 text-sm text-warnfg">Classification note: {doc.notes.join('; ')}</p>
      )}
    </div>
  );
}
