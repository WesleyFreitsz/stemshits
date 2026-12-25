import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { findPack, packs } from '../../server/songs';
import { castOf, gels, posterOf } from '../../stage/cast';
import { StageCanvas } from '../../stage/stage-canvas';
import styles from '../page.module.css';
import { NextSong, SongWall } from './song-wall';

type Props = { params: Promise<{ pack: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return packs.map(({ slug }) => ({ pack: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Pacote ${findPack((await params).pack)?.name}` };
}

export default async function PackPage({ params }: Props) {
  const pack = findPack((await params).pack);
  if (!pack) notFound();
  const { slug, name, set, gel, songs } = pack;
  return (
    <main>
      <header className={`${styles.hero} ${styles.short}`}>
        <StageCanvas instruments={castOf(songs[0].layers)} gel={gels[gel]} poster={posterOf(set, gel + 1, 'aceso')} lit={5} solved />
        <nav className={styles.nav}>
          <Link href="/" className="wordmark">
            stemshits
          </Link>
          <Link href="/#pacotes" className="enamel dark">
            Todos os pacotes
          </Link>
        </nav>
        <div className={styles.sign}>
          <h1 className={styles.title}>{name}</h1>
          <NextSong pack={slug} count={songs.length} />
        </div>
      </header>
      <SongWall pack={slug} set={set} count={songs.length} />
    </main>
  );
}
