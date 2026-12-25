'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { newRound, parseProgress, type Progress, type Round } from './progress';

const KEY = 'stemshits:progresso';
const CHANGED = 'stemshits:mudou';

let memory: string | null = null;

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return memory;
  }
}

function write(value: string | null) {
  memory = value;
  try {
    if (value === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value);
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(notify: () => void) {
  window.addEventListener('storage', notify);
  window.addEventListener(CHANGED, notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener(CHANGED, notify);
  };
}

export function useProgress() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const progress = useMemo<Progress>(() => parseProgress(raw), [raw]);
  const save = useCallback((number: number, round: Round) => {
    write(JSON.stringify({ ...parseProgress(read()), [number]: round }));
  }, []);
  const reset = useCallback(() => write(null), []);
  return { progress, save, reset };
}

export const roundOf = (progress: Progress, number: number): Round => progress[number] ?? newRound;
