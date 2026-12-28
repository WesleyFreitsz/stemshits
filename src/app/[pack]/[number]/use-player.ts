'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { LayeredPlayer } from '../../../audio/layered-player';
import { MidiPlayer } from '../../../audio/midi-player';
import type { InstrumentKind } from '../../../stage/instruments';

type Status = 'loading' | 'ready' | 'error';

export function usePlayer(
  sources: readonly string[],
  order: readonly number[],
  instruments: InstrumentKind[],
  layer: number,
  onLevels: (levels: number[]) => void,
  syncStartAt?: number,
) {
  const files = sources.join(' ');
  const parts = order.join(' ');
  const player = useRef<LayeredPlayer | MidiPlayer | null>(null);
  const initialLayer = useRef(layer);
  const syncRef = useRef(syncStartAt);
  const [status, setStatus] = useState<Status>('loading');
  const [playing, setPlaying] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    syncRef.current = syncStartAt;
  }, [syncStartAt]);

  useEffect(() => {
    const abort = new AbortController();
    const urls = files.split(' ');
    const current = urls.length > 1 ? new LayeredPlayer() : new MidiPlayer(parts.split(' ').map(Number));
    const offset = syncRef.current ? Math.max(0, (Date.now() - syncRef.current) / 1000) : 0;
    player.current = current;
    current
      .load(urls, abort.signal, offset)
      .then(async () => {
        current.select(initialLayer.current);
        setStatus('ready');
        if (navigator.userActivation?.hasBeenActive) {
          if (syncRef.current) current.seek(Math.max(0, (Date.now() - syncRef.current) / 1000));
          await current.play();
          if (!abort.signal.aborted) setPlaying(true);
        }
      })
      .catch(() => {
        if (!abort.signal.aborted) setStatus('error');
      });
    return () => {
      abort.abort();
      current.dispose();
    };
  }, [files, parts, attempt]);

  useEffect(() => {
    initialLayer.current = layer;
    player.current?.select(layer);
  }, [layer]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const listen = () => {
      onLevels(player.current?.levels(instruments) ?? []);
      frame = requestAnimationFrame(listen);
    };
    listen();
    return () => {
      cancelAnimationFrame(frame);
      onLevels([]);
    };
  }, [playing, instruments, onLevels]);

  const toggle = useCallback(async () => {
    if (playing) {
      await player.current?.pause();
    } else {
      if (syncRef.current) player.current?.seek(Math.max(0, (Date.now() - syncRef.current) / 1000));
      await player.current?.play();
    }
    setPlaying(!playing);
  }, [playing]);

  const retry = useCallback(() => {
    setStatus('loading');
    setPlaying(false);
    setAttempt((value) => value + 1);
  }, []);

  return { status, playing, toggle, retry };
}
