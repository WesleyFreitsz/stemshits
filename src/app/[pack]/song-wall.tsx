'use client';

import Image from 'next/image';
import Link from 'next/link';
import { isOver, LAYER_COUNT, points, roundKey, splitPack, summarize } from '../../game/progress';
import { roundOf, useProgress } from '../../game/use-progress';
import { posterOf } from '../../stage/cast';
import { Check } from '../check';
import styles from '../page.module.css';

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const sizes = '(max-width: 700px) 46vw, 19vw';

export function NextSong({ pack, count }: { pack: string; count: number }) {
  const { progress } = useProgress();
  const next = Array.from({ length: count }, (_, index) => index + 1).find(
    (number) => !isOver(roundOf(progress, roundKey(pack, number))),
  );
  return (
    <Link href={next ? `/${pack}/${next}` : '#musicas'} className={`enamel ${styles.start}`}>
      {next ? `Tocar a música ${next}` : 'Ver o resultado'}
    </Link>
  );
}

export function SongWall({ pack, set, count }: { pack: string; set: string; count: number }) {
  const { progress, reset } = useProgress();
  const { inside } = splitPack(progress, pack);
  const total = summarize(inside);

  function restart() {
    if (window.confirm('Apagar os acertos deste pacote e começar de novo?')) reset(pack);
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
          const round = roundOf(progress, roundKey(pack, number));
          const over = isOver(round);
          return (
            <li key={number}>
              <Link href={`/${pack}/${number}`} className={styles.song} prefetch={false}>
                <span className={styles.frame}>
                  <Image src={posterOf(set, number, 'escuro')} alt="" width={720} height={720} sizes={sizes} />
                  <Image
                    className={styles.lights}
                    data-on={over}
                    src={posterOf(set, number, 'aceso')}
                    alt=""
                    width={720}
                    height={720}
                    sizes={sizes}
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
      {Object.keys(inside).length > 0 && (
        <button type="button" className={`enamel dark ${styles.reset}`} onClick={restart}>
          Começar de novo
        </button>
      )}
    </section>
  );
}
