/** localStorage wrapper that never throws (private mode, blocked storage). */
export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: the preference simply isn't remembered */
  }
}

export const KEYS = {
  theme: 'pyq.theme',
  university: 'pyq.university',
  semester: 'pyq.semester',
  view: 'pyq.view',
  bookmarks: 'pyq.bookmarks',
  recents: 'pyq.recents',
} as const;
