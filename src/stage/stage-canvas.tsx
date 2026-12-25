'use client';

import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import type { InstrumentKind } from './instruments';
import type { Stage } from './scene';
import styles from './stage-canvas.module.css';

interface StageCanvasProps {
  instruments: InstrumentKind[];
  gel: string;
  poster: string;
  lit: number;
  solved: boolean;
  stageRef?: RefObject<Stage | null>;
}

export function StageCanvas({ instruments, gel, poster, lit, solved, stageRef }: StageCanvasProps) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const state = useRef({ lit, solved });
  const cast = instruments.join();

  useEffect(() => {
    const element = host.current;
    const surface = canvas.current;
    if (!element || !surface) return;
    const abort = new AbortController();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

    void Promise.all([import('./scene'), document.fonts.ready]).then(([{ createStage }]) => {
      if (abort.signal.aborted) return;
      let current: Stage;
      try {
        current = createStage(surface, { instruments: cast.split(',') as InstrumentKind[], gel, still });
      } catch {
        element.style.backgroundImage = `url(${poster})`;
        return;
      }
      stage.current = current;
      if (stageRef) stageRef.current = current;
      current.light(state.current.lit, state.current.solved, false);

      const resizing = new ResizeObserver(() => current.frame(element.clientWidth, element.clientHeight));
      resizing.observe(element);
      const watching = new IntersectionObserver(([entry]) => current.run(entry.isIntersecting));
      watching.observe(element);
      const move = (event: PointerEvent) =>
        current.point(event.clientX / innerWidth - 0.5, event.clientY / innerHeight - 0.5);
      addEventListener('pointermove', move, { signal: abort.signal });
      surface.dataset.ready = 'true';

      abort.signal.addEventListener('abort', () => {
        resizing.disconnect();
        watching.disconnect();
        current.dispose();
        stage.current = null;
        if (stageRef) stageRef.current = null;
      });
    });
    return () => abort.abort();
  }, [cast, gel, poster, stageRef]);

  useEffect(() => {
    const celebrate = solved && !state.current.solved && state.current.lit > 0;
    state.current = { lit, solved };
    stage.current?.light(lit, solved, celebrate);
  }, [lit, solved]);

  return (
    <div ref={host} className={styles.host} style={{ '--gel': gel } as CSSProperties} aria-hidden="true">
      <canvas ref={canvas} className={styles.canvas} />
    </div>
  );
}
