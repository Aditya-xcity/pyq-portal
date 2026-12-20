import { useCallback, useEffect, useState } from 'react';
import { KEYS, readJSON, writeJSON } from './storage';

/** Small localStorage-backed list that stays in sync across tabs. */
function useStoredList(key: string, max: number) {
  const [items, setItems] = useState<string[]>(() => readJSON<string[]>(key, []));
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) setItems(readJSON<string[]>(key, []));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);
  const update = useCallback(
    (fn: (cur: string[]) => string[]) => {
      const next = fn(readJSON<string[]>(key, [])).slice(0, max);
      writeJSON(key, next);
      setItems(next);
    },
    [key, max],
  );
  return [items, update] as const;
}

export function useBookmarks() {
  const [ids, update] = useStoredList(KEYS.bookmarks, 500);
  return {
    ids,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => update((c) => (c.includes(id) ? c.filter((x) => x !== id) : [id, ...c])),
  };
}

export function useRecents() {
  const [ids, update] = useStoredList(KEYS.recents, 20);
  return {
    ids,
    add: (id: string) => update((c) => [id, ...c.filter((x) => x !== id)]),
    clear: () => update(() => []),
  };
}
