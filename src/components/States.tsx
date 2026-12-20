import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-muted">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {label}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="card mx-auto flex max-w-xl flex-col items-center px-6 py-12 text-center" data-testid="empty-state">
      {icon && <div className="mb-3 text-muted">{icon}</div>}
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <div className="mt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div role="alert" className="card mx-auto max-w-xl px-6 py-10 text-center">
      <h2 className="text-lg font-semibold">Couldn't load the resource index</h2>
      <p className="mt-2 text-sm text-muted">{message}</p>
      {retry && (
        <button className="btn mt-4" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
