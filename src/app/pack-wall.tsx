'use client';

import Image from 'next/image';
import Link from 'next/link';
import { isOver, LAYER_COUNT, splitPack, summarize } from '../game/progress';
import { useProgress } from '../game/use-progress';
import { posterOf } from '../stage/cast';
import { Check } from './check';
import styles from './page.module.css';

interface PackCard {
  slug: string;
  name: string;
  set: string;
  gel: number;
  count: number;
}

export function PackWall({ packs }: { packs: PackCard[] }) {
  const { progress } = useProgress();
  const songs = packs.reduce((sum, { count }) => sum + count, 0);
  const total = summarize(Object.fromEntries(packs.flatMap(({ slug }) => Object.entries(splitPack(progress, slug).inside))));

  return (
    <section id="pacotes" className={styles.songs}>
      <div className={styles.bar}>
        <h2>Escolha um pacote</h2>
        <p className={styles.score}>
          <strong>{total.points}</strong> de {songs * LAYER_COUNT} pontos, {total.solved} de {songs} concluídas
        </p>
      </div>
      <ul className={styles.packs}>
        {packs.map(({ slug, name, set, gel, count }) => {
          const { inside } = splitPack(progress, slug);
          const played = Object.values(inside).filter(isOver).length;
          return (
            <li key={slug}>
              <Link href={`/${slug}`} className={styles.pack}>
                <Image
                  src={posterOf(set, gel + 1, 'aceso')}
                  alt=""
                  width={720}
                  height={720}
                  sizes={slug === packs[0].slug ? '(max-width: 700px) 92vw, 48vw' : '(max-width: 700px) 46vw, 24vw'}
                />
                <span className={styles.name}>{name}</span>
                <span className={styles.count}>
                  {played > 0 ? `${summarize(inside).solved} de ${count} concluídas` : `${count} músicas`}
                </span>
                {played === count && <Check className={styles.check} />}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
