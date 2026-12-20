import { useEffect, useMemo, useState } from 'react';
import type { Course, Manifest } from '../types';

let cache: Promise<Manifest> | null = null;

export function loadManifest(): Promise<Manifest> {
  if (!cache) {
    cache = fetch(`${import.meta.env.BASE_URL}data/manifest.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`Manifest request failed (${r.status})`);
        return r.json() as Promise<Manifest>;
      })
      .catch((e) => {
        cache = null; // allow retry
        throw e;
      });
  }
  return cache;
}

export type ManifestState =
  | { status: 'loading' }
  | { status: 'error'; message: string; retry: () => void }
  | { status: 'ready'; manifest: Manifest; courses: Map<string, Course> };

export function useManifest(): ManifestState {
  const [state, setState] = useState<{ m?: Manifest; err?: string }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    loadManifest().then(
      (m) => live && setState({ m }),
      (e: Error) => live && setState({ err: e.message }),
    );
    return () => {
      live = false;
    };
  }, [attempt]);
  const courses = useMemo(() => {
    const map = new Map<string, Course>();
    state.m?.courses.forEach((c) => map.set(`${c.universityId}:${c.code}`, c));
    return map;
  }, [state.m]);
  if (state.m) return { status: 'ready', manifest: state.m, courses };
  if (state.err) {
    return {
      status: 'error',
      message: state.err,
      retry: () => {
        setState({});
        setAttempt((n) => n + 1);
      },
    };
  }
  return { status: 'loading' };
}
