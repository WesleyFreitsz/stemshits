import Link from 'next/link';
import { packs } from '../server/songs';
import { gels } from '../stage/cast';
import type { InstrumentKind } from '../stage/instruments';
import { StageCanvas } from '../stage/stage-canvas';
import { PackWall } from './pack-wall';
import styles from './page.module.css';

const band: InstrumentKind[] = ['drums', 'bass', 'organ', 'guitar', 'voice'];
const total = packs.reduce((sum, { songs }) => sum + songs.length, 0);

export default function HomePage() {
  return (
    <main>
      <header className={styles.hero}>
        <StageCanvas instruments={band} gel={gels[0]} poster="/palcos/capa.webp" lit={5} solved />
        <div className={styles.sign}>
          <h1 className={styles.title}>stemshits</h1>
          <p className={styles.intro}>
            {total} músicas sem nome. Cada uma começa só com a bateria. Errar ou pular acende o próximo instrumento e custa um
            ponto.
          </p>
          <a href="#pacotes" className={`enamel ${styles.start}`}>
            Escolher um pacote
          </a>
          <Link href="/online" className={`enamel ${styles.start}`}>
            Disputar online
          </Link>
          <Link href="/diaria" className={`enamel ${styles.start}`}>
            Música do dia
          </Link>
        </div>
      </header>
      <PackWall packs={packs.map(({ slug, name, set, gel, songs }) => ({ slug, name, set, gel, count: songs.length }))} />
    </main>
  );
}
