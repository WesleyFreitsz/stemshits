'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { newRound, parseProgress, splitPack, type Progress, type Round } from './progress';

const KEY = 'stemshits:progresso';
const CHANGED = 'stemshits:mudou';

let unsaved: string | null = null;

function read(): string | null {
  try {
    return unsaved ?? localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function write(value: string) {
  try {
    localStorage.setItem(KEY, value);
    unsaved = null;
  } catch {
    unsaved = value;
  }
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
  const save = useCallback((key: string, round: Round) => {
    write(JSON.stringify({ ...parseProgress(read()), [key]: round }));
  }, []);
  const reset = useCallback((pack: string) => {
    write(JSON.stringify(splitPack(parseProgress(read()), pack).outside));
  }, []);
  return { progress, save, reset };
}

export const roundOf = (progress: Progress, key: string): Round => progress[key] ?? newRound;
