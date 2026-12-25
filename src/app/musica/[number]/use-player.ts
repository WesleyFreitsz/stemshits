'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { LayeredPlayer } from '../../../audio/layered-player';
import { LAYER_COUNT } from '../../../game/progress';

const BANDS = 4;

type Status = 'loading' | 'ready' | 'error';

export function usePlayer(number: number, layer: number, onBands: (bands: number[]) => void) {
  const player = useRef<LayeredPlayer | null>(null);
  const initialLayer = useRef(layer);
  const [status, setStatus] = useState<Status>('loading');
  const [playing, setPlaying] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    const current = new LayeredPlayer();
    player.current = current;
    const urls = Array.from({ length: LAYER_COUNT }, (_, index) => `/audio/${number}/${index + 1}.mp3`);
    current
      .load(urls, abort.signal)
      .then(async () => {
        current.select(initialLayer.current);
        setStatus('ready');
        if (navigator.userActivation?.hasBeenActive) {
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
  }, [number, attempt]);

  useEffect(() => {
    initialLayer.current = layer;
    player.current?.select(layer);
  }, [layer]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const listen = () => {
      onBands(player.current?.bands(BANDS) ?? []);
      frame = requestAnimationFrame(listen);
    };
    listen();
    return () => {
      cancelAnimationFrame(frame);
      onBands([]);
    };
  }, [playing, onBands]);

  const toggle = useCallback(async () => {
    if (playing) await player.current?.pause();
    else await player.current?.play();
    setPlaying(!playing);
  }, [playing]);

  const retry = useCallback(() => {
    setStatus('loading');
    setPlaying(false);
    setAttempt((value) => value + 1);
  }, []);

  return { status, playing, toggle, retry };
}
