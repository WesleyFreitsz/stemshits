import { StageCanvas } from '../stage/stage-canvas';
import { gels } from '../stage/cast';
import type { InstrumentKind } from '../stage/instruments';
import { songs } from '../server/songs';
import { NextSong, SongWall } from './song-wall';
import styles from './page.module.css';

const band: InstrumentKind[] = ['drums', 'bass', 'organ', 'guitar', 'voice'];

export default function HomePage() {
  return (
    <main>
      <header className={styles.hero}>
        <StageCanvas instruments={band} gel={gels[0]} poster="/palcos/capa.webp" lit={5} solved />
        <div className={styles.sign}>
          <h1 className={styles.title}>stemshits</h1>
          <p className={styles.intro}>
            Dez músicas sem nome. Cada uma começa só com a bateria. Errar ou pular acende o próximo instrumento e custa um
            ponto.
          </p>
          <NextSong count={songs.length} />
        </div>
      </header>
      <SongWall count={songs.length} />
    </main>
  );
}
