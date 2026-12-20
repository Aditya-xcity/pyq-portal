import { Link } from 'react-router-dom';
import { Bookmark, BookmarkCheck, Download, FileText } from 'lucide-react';
import type { Course, PyqDocument } from '../types';
import { courseTitle, examLabel, fileUrl, formatSize } from '../lib/format';

interface Props {
  doc: PyqDocument;
  courses: Map<string, Course>;
  layout: 'grid' | 'list';
  bookmarked: boolean;
  onToggleBookmark: (id: string) => void;
}

export default function DocItem({ doc, courses, layout, bookmarked, onToggleBookmark }: Props) {
  const title = courseTitle(doc, courses);
  const meta = examLabel(doc);
  const BM = bookmarked ? BookmarkCheck : Bookmark;
  const actions = (
    <div className="flex shrink-0 items-center gap-1">
      <button
        className="btn !min-h-10 !px-2.5"
        aria-pressed={bookmarked}
        aria-label={`${bookmarked ? 'Remove bookmark for' : 'Bookmark'} ${title}, ${meta}`}
        onClick={() => onToggleBookmark(doc.id)}
      >
        <BM className={`h-4 w-4 ${bookmarked ? 'text-accent' : ''}`} aria-hidden />
      </button>
      <a className="btn !min-h-10 !px-2.5" href={fileUrl(doc.path)} download aria-label={`Download ${title}, ${meta}`}>
        <Download className="h-4 w-4" aria-hidden />
      </a>
    </div>
  );
  const body = (
    <Link to={`/pyq/doc/${doc.id}`} className="min-w-0 flex-1" data-testid="doc-link">
      <div className="truncate font-medium">{title}</div>
      <div className="mt-0.5 truncate text-sm text-muted">
        {doc.courseCode && <span className="mr-2 font-mono text-xs">{doc.courseCode}</span>}
        {meta}
      </div>
    </Link>
  );
  if (layout === 'list') {
    return (
      <li className="card flex items-center gap-3 px-3 py-2" data-testid="doc-item">
        <FileText className="h-5 w-5 shrink-0 text-muted" aria-hidden />
        {body}
        <span className="hidden text-xs text-muted sm:inline">{formatSize(doc.sizeBytes)}</span>
        {actions}
      </li>
    );
  }
  return (
    <li className="card flex flex-col gap-2 p-3" data-testid="doc-item">
      <div className="flex items-start gap-2">
        <FileText className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
        {body}
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted">{formatSize(doc.sizeBytes)}</span>
        {actions}
      </div>
    </li>
  );
}
