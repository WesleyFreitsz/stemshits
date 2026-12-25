'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { isOver, LAYER_COUNT, points, summarize } from '../game/progress';
import { roundOf, useProgress } from '../game/use-progress';
import { gels } from '../stage/cast';
import { Check } from './check';
import styles from './page.module.css';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function NextSong({ count }: { count: number }) {
  const { progress } = useProgress();
  const next = Array.from({ length: count }, (_, index) => index + 1).find((number) => !isOver(roundOf(progress, number)));
  return (
    <Link href={next ? `/musica/${next}` : '#musicas'} className={`enamel ${styles.start}`}>
      {next ? `Tocar a música ${next}` : 'Ver o resultado'}
    </Link>
  );
}

export function SongWall({ count }: { count: number }) {
  const { progress, reset } = useProgress();
  const total = summarize(progress);
  const started = Object.keys(progress).length > 0;

  function restart() {
    if (window.confirm('Apagar os acertos e começar de novo?')) reset();
  }

  return (
    <section id="musicas" className={styles.songs}>
      <div className={styles.bar}>
        <h2>Escolha um palco</h2>
        <p className={styles.score}>
          <strong>{total.points}</strong> de {count * LAYER_COUNT} pontos, {total.solved} de {count} concluídas
        </p>
      </div>
      <ol className={styles.wall}>
        {Array.from({ length: count }, (_, index) => {
          const number = index + 1;
          const round = roundOf(progress, number);
          const over = isOver(round);
          return (
            <li key={number} style={{ '--gel': gels[index] } as CSSProperties}>
              <Link href={`/musica/${number}`} className={styles.song}>
                <span className={styles.frame}>
                  <Image src={`/palcos/${number}-escuro.webp`} alt="" width={720} height={720} sizes="(max-width: 700px) 46vw, 19vw" />
                  <Image
                    className={styles.lights}
                    data-on={over}
                    src={`/palcos/${number}-aceso.webp`}
                    alt=""
                    width={720}
                    height={720}
                    sizes="(max-width: 700px) 46vw, 19vw"
                  />
                  {!over && <span className={styles.number}>{number}</span>}
                  {round.solved && <Check className={styles.check} />}
                </span>
                <span className={styles.caption}>{round.answer ? round.answer.title : `Música misteriosa ${number}`}</span>
                <span className={styles.status}>
                  {round.solved && `Concluída, ${plural(points(round), 'ponto', 'pontos')}`}
                  {over && !round.solved && 'Essa escapou'}
                  {!over && round.attempts.length > 0 && 'Em andamento'}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      {started && (
        <button type="button" className={`enamel dark ${styles.reset}`} onClick={restart}>
          Começar de novo
        </button>
      )}
    </section>
  );
}
