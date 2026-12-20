import { Bookmark, History } from 'lucide-react';
import { useManifest } from '../lib/data';
import { useBookmarks, useRecents } from '../lib/library';
import DocItem from '../components/DocItem';
import { EmptyState, ErrorState, Loading } from '../components/States';

export default function Library() {
  const state = useManifest();
  const bm = useBookmarks();
  const recents = useRecents();
  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorState message={state.message} retry={state.retry} />;
  const byId = new Map(state.manifest.documents.map((d) => [d.id, d]));
  const section = (ids: string[]) => ids.map((i) => byId.get(i)).filter((d): d is NonNullable<typeof d> => !!d);
  const marked = section(bm.ids);
  const recent = section(recents.ids);
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My library</h1>
        <p className="text-sm text-muted">Bookmarks and recently viewed papers are stored only in this browser.</p>
      </div>
      <section aria-labelledby="bm">
        <h2 id="bm" className="mb-2 flex items-center gap-2 font-semibold"><Bookmark className="h-4 w-4" aria-hidden /> Bookmarks ({marked.length})</h2>
        {marked.length === 0 ? (
          <EmptyState title="No bookmarks yet">Use the bookmark button on any paper to keep it here.</EmptyState>
        ) : (
          <ul className="space-y-2">{marked.map((d) => <DocItem key={d.id} doc={d} courses={state.courses} layout="list" bookmarked onToggleBookmark={bm.toggle} />)}</ul>
        )}
      </section>
      <section aria-labelledby="rc">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="rc" className="flex items-center gap-2 font-semibold"><History className="h-4 w-4" aria-hidden /> Recently viewed ({recent.length})</h2>
          {recent.length > 0 && <button className="text-sm text-accent underline" onClick={recents.clear}>Clear</button>}
        </div>
        {recent.length === 0 ? (
          <EmptyState title="Nothing viewed yet">Papers you open will be listed here.</EmptyState>
        ) : (
          <ul className="space-y-2">{recent.map((d) => <DocItem key={d.id} doc={d} courses={state.courses} layout="list" bookmarked={bm.has(d.id)} onToggleBookmark={bm.toggle} />)}</ul>
        )}
      </section>
    </div>
  );
}
