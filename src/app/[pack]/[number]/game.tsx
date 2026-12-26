'use client';

import Link from 'next/link';
import { useCallback, useMemo, useRef, useState, useTransition, type CSSProperties } from 'react';
import { applyGuess, isOver, LAYER_COUNT, points, roundKey, unlockedLayers } from '../../../game/progress';
import { searchSongs } from '../../../game/search';
import { roundOf, useProgress } from '../../../game/use-progress';
import { checkGuess } from '../../../server/check-guess';
import { castOf, gelOf, posterOf } from '../../../stage/cast';
import type { Stage } from '../../../stage/scene';
import { StageCanvas } from '../../../stage/stage-canvas';
import { Check } from '../../check';
import styles from './game.module.css';
import { usePlayer } from './use-player';

interface GameProps {
  pack: { slug: string; name: string; set: string };
  number: number;
  total: number;
  layers: readonly string[];
  order: readonly number[];
  sources: readonly string[];
}

const amount = (count: number) => (count === 1 ? '1 instrumento' : `${count} instrumentos`);

const icons = {
  play: 'M8 5.2v13.6L19 12z',
  pause: 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z',
  retry: 'M12 5a7 7 0 1 0 6.7 9h-2.6A4.6 4.6 0 1 1 12 7.4c1.2 0 2.3.5 3.1 1.3L12.6 11H19V4.6l-2.2 2.2A7 7 0 0 0 12 5z',
};

function PlayIcon({ shape }: { shape: keyof typeof icons }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={icons[shape]} fill="currentColor" />
    </svg>
  );
}

export function Game({ pack, number, total, layers, order, sources }: GameProps) {
  const { progress, save } = useProgress();
  const key = roundKey(pack.slug, number);
  const round = roundOf(progress, key);
  const unlocked = unlockedLayers(round);
  const over = isOver(round);

  const [chosenLayer, setChosenLayer] = useState<number | null>(null);
  const layer = chosenLayer ?? unlocked;
  const gel = gelOf(number);
  const instruments = useMemo(() => castOf(layers), [layers]);
  const stage = useRef<Stage>(null);
  const moveBand = useCallback((levels: number[]) => stage.current?.levels(levels), []);
  const { status, playing, toggle, retry } = usePlayer(sources, order, instruments, layer, moveBand);

  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState(false);
  const [checking, startChecking] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const options = searchSongs(query, round.attempts);

  const next = Array.from({ length: total - 1 }, (_, step) => ((number + step) % total) + 1).find(
    (candidate) => !isOver(roundOf(progress, roundKey(pack.slug, candidate))),
  );

  function guess(value: string | null) {
    setFailed(false);
    startChecking(async () => {
      try {
        const result = await checkGuess(pack.slug, number, value, round.attempts.length + 1);
        save(key, applyGuess(round, value, result));
        setChosenLayer(null);
        setQuery('');
        if (!result.answer) input.current?.focus();
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <main className={styles.page} style={{ '--gel': gel } as CSSProperties}>
      <div className={styles.stage}>
        <StageCanvas
          instruments={instruments}
          gel={gel}
          poster={posterOf(pack.set, number, 'escuro')}
          lit={unlocked}
          solved={round.solved}
          stageRef={stage}
        />
        <nav className={styles.nav}>
          <Link href="/" className="wordmark">
            stemshits
          </Link>
          <Link href={`/${pack.slug}`} className="enamel dark">
            Pacote {pack.name}
          </Link>
        </nav>
        <div className={styles.sign} aria-live="polite" data-over={over}>
          {round.answer ? (
            <>
              <h1 key="answer">{round.answer.title}</h1>
              <p>
                {round.answer.artist}, {round.answer.year}
              </p>
            </>
          ) : (
            <h1>Música misteriosa {number}</h1>
          )}
        </div>
      </div>

      <div className={styles.amp}>
        <div className={styles.power}>
          {status === 'error' ? (
            <button type="button" className={styles.play} onClick={retry}>
              <PlayIcon shape="retry" />
              <span>O áudio não carregou. Tentar de novo</span>
            </button>
          ) : (
            <button type="button" className={styles.play} onClick={toggle} disabled={status === 'loading'}>
              <PlayIcon shape={playing ? 'pause' : 'play'} />
              <span>{status === 'loading' ? 'Afinando' : playing ? 'Pausar' : 'Tocar'}</span>
            </button>
          )}
        </div>

        <ol className={styles.channels} aria-live="polite">
          {layers.map((name, index) => {
            const position = index + 1;
            const open = position <= unlocked;
            const attempt = round.attempts[index];
            return (
              <li key={position}>
                <button
                  type="button"
                  className={styles.channel}
                  aria-pressed={layer === position}
                  disabled={!open}
                  onClick={() => setChosenLayer(position)}
                >
                  <span className={styles.lamp} data-on={open && position <= layer} />
                  <span className={styles.name}>{open ? `${index > 0 ? '+ ' : ''}${name}` : `${position}º instrumento`}</span>
                  <span className={styles.note}>
                    {attempt === null && 'pulou'}
                    {attempt && (round.solved && position === round.attempts.length ? 'acertou' : attempt)}
                    {attempt === undefined && !over && `vale ${LAYER_COUNT - index}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {over ? (
          <div className={styles.result}>
            <p>
              {round.solved && <Check className={styles.check} />}
              {round.solved
                ? `Você acertou com ${amount(round.attempts.length)}: ${points(round)} de ${LAYER_COUNT} pontos.`
                : 'Essa escapou. Ouça a versão completa para lembrar da próxima vez.'}
            </p>
            <Link className="enamel" href={next ? `/${pack.slug}/${next}` : `/${pack.slug}`}>
              {next ? `Ir para a música ${next}` : 'Ver o resultado'}
            </Link>
            {round.answer?.link && (
              <a className="enamel dark" href={round.answer.link} target="_blank" rel="noreferrer">
                Ouvir na Apple Music
              </a>
            )}
          </div>
        ) : (
          <form className={styles.guess} onSubmit={(event) => event.preventDefault()}>
            <label htmlFor="palpite">Que música é essa?</label>
            <div className={styles.field}>
              <input
                ref={input}
                id="palpite"
                type="text"
                autoComplete="off"
                placeholder="Título ou artista"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {options.length > 0 && (
                <ul className={styles.options}>
                  {options.map((option) => (
                    <li key={option}>
                      <button type="button" disabled={checking} onClick={() => guess(option)}>
                        {option}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {query.trim() !== '' && options.length === 0 && (
                <p className={styles.options}>Nada na lista com esse nome. Tente o artista.</p>
              )}
            </div>
            {failed && <p role="alert">Não deu para conferir o palpite. Veja a conexão e tente de novo.</p>}
            <button type="button" className={styles.skip} disabled={checking} onClick={() => guess(null)}>
              <strong>{unlocked < LAYER_COUNT ? 'Pular' : 'Desistir'}</strong>
              <span>{unlocked < LAYER_COUNT ? 'e acender mais um instrumento' : 'e ver a resposta'}</span>
              {unlocked < LAYER_COUNT && <span className={styles.cost}>menos 1 ponto</span>}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
