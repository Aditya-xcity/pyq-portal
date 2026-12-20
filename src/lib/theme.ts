import { useCallback, useEffect, useState } from 'react';
import { KEYS, readJSON, writeJSON } from './storage';

export type ThemeChoice = 'light' | 'dark' | 'system';

function apply(choice: ThemeChoice) {
  const dark = choice === 'dark' || (choice === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>(() => {
    const v = readJSON<string>(KEYS.theme, 'system');
    return v === 'light' || v === 'dark' ? v : 'system';
  });
  useEffect(() => {
    apply(choice);
    if (choice !== 'system') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => apply('system');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [choice]);
  const set = useCallback((c: ThemeChoice) => {
    setChoice(c);
    writeJSON(KEYS.theme, c);
  }, []);
  return { choice, set };
}
