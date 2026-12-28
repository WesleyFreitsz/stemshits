'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { DEFAULT_AVATAR, type AvatarLook } from '../../../game/avatar';
import { LAYER_COUNT } from '../../../game/progress';
import { searchSongs } from '../../../game/search';
import type { PackOption, PublicPlayer, PublicRoom, PublicRound, PublicSummary } from '../../../server/online';
import { castOf, gelOf } from '../../../stage/cast';
import { OnlineStage, type StagePlayer } from '../../../stage/online-stage';
import { AvatarPortrait, AvatarPreview } from '../../../stage/avatar-preview';
import { usePlayer } from '../../[pack]/[number]/use-player';
import { AvatarEditor } from '../avatar-editor';

interface SavedSession {
  id: string;
  token: string;
  name: string;
  avatar: AvatarLook;
}

interface PendingProfile {
  name?: string;
  avatar?: AvatarLook;
}

const ROUND_COUNTS = [3, 5, 8, 10, 15, 20] as const;
const POINTS_PER_LAYER = 100;
const MAX_SPEED_BONUS = 150;
const SPEED_DECAY_PER_SECOND = 5;

const icons = {
  play: 'M8 5.2v13.6L19 12z',
  pause: 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z',
  retry:
    'M12 5a7 7 0 1 0 6.7 9h-2.6A4.6 4.6 0 1 1 12 7.4c1.2 0 2.3.5 3.1 1.3L12.6 11H19V4.6l-2.2 2.2A7 7 0 0 0 12 5z',
};

function PlayIcon({ shape }: { shape: keyof typeof icons }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={icons[shape]} fill="currentColor" />
    </svg>
  );
}

function formatSeconds(ms: number): string {
  const safe = Math.max(0, ms);
  return `${(safe / 1000).toFixed(1).replace('.', ',')}s`;
}

function formatCountdown(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSeconds = Math.ceil(safe / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes > 0) return `${minutes}:${String(seconds).padStart(2, '0')}`;
  return formatSeconds(safe);
}

function formatLayerAvg(avg: number): string {
  return `${avg.toFixed(1).replace('.', ',')} instr.`;
}

function winnerReasonText(summary: PublicSummary, winnerName: string): string {
  if (summary.tie) return 'Empate técnico no topo do placar.';
  switch (summary.tieBreaker) {
    case 'wins':
      return `${winnerName} venceu no desempate por mais acertos.`;
    case 'speed':
      return `${winnerName} venceu no desempate pelo menor tempo médio.`;
    case 'layer':
      return `${winnerName} venceu no desempate usando menos instrumentos.`;
    default:
      return `${winnerName} venceu pela maior pontuação.`;
  }
}

const noopSubscribe = () => () => {};
const readStorage = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

function useSessionItem(key: string): string | null {
  return useSyncExternalStore(
    noopSubscribe,
    () => readStorage(key),
    () => null,
  );
}

function parseSavedSession(raw: string | null): SavedSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    if (typeof parsed.id === 'string' && typeof parsed.token === 'string' && typeof parsed.name === 'string') {
      return {
        id: parsed.id,
        token: parsed.token,
        name: parsed.name,
        avatar: parsed.avatar ?? DEFAULT_AVATAR,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function parsePendingProfile(raw: string | null): PendingProfile | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingProfile;
  } catch {
    return null;
  }
}

function RoundAudio({
  round,
  busy,
  onGuess,
  onSkip,
  guessError,
  serverOffsetMs,
}: {
  round: PublicRound;
  busy: boolean;
  onGuess: (label: string) => void;
  onSkip: () => void;
  guessError: string;
  serverOffsetMs: number;
}) {
  const [chosenLayer, setChosenLayer] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [activeOption, setActiveOption] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (round.resolved) return;
    const tick = () => setElapsedMs(Math.max(0, Date.now() + serverOffsetMs - round.startedAt));
    const initial = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 100);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [round.startedAt, round.resolved, serverOffsetMs]);

  const layer = chosenLayer !== null && chosenLayer <= round.unlocked ? chosenLayer : round.unlocked;
  const fullLayers = useMemo(
    () => round.layers.map((name, idx) => name ?? `Camada ${idx + 1}`),
    [round.layers],
  );
  const instruments = useMemo(() => castOf(fullLayers), [fullLayers]);
  const noopLevels = useCallback(() => {}, []);
  const { status, playing, toggle, retry } = usePlayer(
    round.sources,
    round.order,
    instruments,
    layer,
    noopLevels,
    round.startedAt - serverOffsetMs,
  );

  const options = searchSongs(query, round.myAttempts);
  const highlighted = Math.min(activeOption, Math.max(0, options.length - 1));
  const isResolved = round.resolved !== null;
  const gel = gelOf(round.number);

  const liveElapsedMs = round.resolved ? round.resolved.elapsedMs : elapsedMs;
  const remainingMs = round.resolved ? 0 : Math.max(0, round.deadlineAt - round.startedAt - liveElapsedMs);
  const isUrgent = !round.resolved && remainingMs <= 10_000;
  const currentBasePoints = (LAYER_COUNT + 1 - Math.min(LAYER_COUNT, round.unlocked)) * POINTS_PER_LAYER;
  const currentSpeedBonus = round.resolved
    ? round.resolved.speedBonus
    : Math.round(Math.max(0, MAX_SPEED_BONUS - (liveElapsedMs / 1000) * SPEED_DECAY_PER_SECOND));
  const currentPotential = round.resolved ? round.resolved.points : currentBasePoints + currentSpeedBonus;

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (options.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveOption((highlighted + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveOption((highlighted - 1 + options.length) % options.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!busy) pick(options[highlighted]);
    } else if (event.key === 'Escape') {
      setQuery('');
    }
  }

  function pick(label: string) {
    setChosenLayer(null);
    setActiveOption(0);
    setQuery('');
    onGuess(label);
    inputRef.current?.focus();
  }

  return (
    <section className="online-amp online-round" style={{ '--gel': gel } as React.CSSProperties}>
      <div className="online-round-head">
        <div>
          <h2>{round.answer ? round.answer.title : `Rodada ${round.index + 1} de ${round.total}`}</h2>
          <p>{round.answer ? `${round.answer.artist}, ${round.answer.year}` : `Pacote ${round.pack.name}`}</p>
        </div>

        <div className="online-round-metrics" aria-label="Pontuação e velocidade da rodada">
          <div className="online-metric">
            <span>{round.resolved ? 'Pontos ganhos' : 'Valendo agora'}</span>
            <strong>{currentPotential} pts</strong>
            <small>
              {round.resolved
                ? `${round.resolved.basePoints} + ${round.resolved.speedBonus} vel.${round.resolved.streakBonus > 0 ? ` + ${round.resolved.streakBonus} seq.` : ''}`
                : `${currentBasePoints} + ${currentSpeedBonus} vel.`}
            </small>
          </div>
          <div className={`online-metric ${isUrgent ? 'is-urgent' : ''}`}>
            <span>{round.resolved ? 'Tempo final' : 'Tempo restante'}</span>
            <strong className="online-clock">
              {round.resolved ? formatSeconds(liveElapsedMs) : formatCountdown(remainingMs)}
            </strong>
            <small>
              {round.resolved
                ? round.resolved.reason === 'timeout'
                  ? 'Tempo esgotado'
                  : 'Encerrado'
                : isUrgent
                  ? 'Reta final!'
                  : `${formatSeconds(liveElapsedMs)} corridos`}
            </small>
          </div>
        </div>
      </div>

      <div className="online-player-row">
        <div className="online-power">
          {status === 'error' ? (
            <button type="button" className="online-play" onClick={retry}>
              <PlayIcon shape="retry" />
              <span>Tentar de novo</span>
            </button>
          ) : (
            <button
              type="button"
              className="online-play"
              onClick={() => void toggle()}
              disabled={status === 'loading'}
            >
              <PlayIcon shape={playing ? 'pause' : 'play'} />
              <span>{status === 'loading' ? 'Afinando' : playing ? 'Pausar' : 'Tocar'}</span>
            </button>
          )}
        </div>

        <ol className="online-channels" aria-live="polite">
          {round.layers.map((name, idx) => {
            const position = idx + 1;
            const open = position <= round.unlocked;
            const attempt = round.myAttempts[idx];
            const isActive = open && position <= layer;
            return (
              <li key={position}>
                <button
                  type="button"
                  className="online-channel"
                  aria-pressed={layer === position}
                  disabled={!open}
                  onClick={() => setChosenLayer(position)}
                >
                  <span className="online-lamp" data-on={isActive} />
                  <span className="online-channel-name">
                    {open && name ? `${idx > 0 ? '+ ' : ''}${name}` : `${position}º instrumento`}
                  </span>
                  <span className="online-channel-note">
                    {attempt === null && 'pulou'}
                    {attempt && (round.resolved?.reason === 'solved' && position === round.myAttempts.length ? 'acertou' : 'errou')}
                    {attempt === undefined && !isResolved && `base ${(LAYER_COUNT - idx) * POINTS_PER_LAYER}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {round.answer ? (
        <div className="online-reveal">
          <p>
            {round.resolved?.reason === 'solved'
              ? `Acertou em ${formatSeconds(round.resolved.elapsedMs)} (+${round.resolved.points} pts). Próxima rodada em instantes.`
              : round.resolved?.reason === 'timeout'
                ? 'Tempo esgotado! Próxima rodada em instantes.'
                : 'Ninguém acertou desta vez. Próxima rodada em instantes.'}
          </p>
          {round.answer.link && (
            <a className="enamel dark" href={round.answer.link} target="_blank" rel="noreferrer">
              Ouvir na Apple Music
            </a>
          )}
        </div>
      ) : round.done ? (
        <div className="online-reveal">
          <p>Você esgotou as tentativas desta música. Aguarde os outros jogadores.</p>
        </div>
      ) : (
        <form className="online-guess-area" onSubmit={(event) => event.preventDefault()}>
          <div className="online-guess-field">
            <label htmlFor="online-guess-input">Que música é essa?</label>
            <input
              ref={inputRef}
              id="online-guess-input"
              type="text"
              autoComplete="off"
              placeholder="Título ou artista"
              value={query}
              role="combobox"
              aria-expanded={options.length > 0}
              aria-controls="online-guess-options"
              aria-activedescendant={options.length > 0 ? `online-option-${highlighted}` : undefined}
              onKeyDown={handleKeyDown}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveOption(0);
              }}
            />
            {options.length > 0 && (
              <ul className="online-options" id="online-guess-options" role="listbox">
                {options.map((option, index) => (
                  <li key={option} id={`online-option-${index}`} role="option" aria-selected={index === highlighted}>
                    <button
                      type="button"
                      tabIndex={-1}
                      className={index === highlighted ? 'is-active' : undefined}
                      disabled={busy}
                      onClick={() => pick(option)}
                    >
                      {option}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {query.trim() !== '' && options.length === 0 && (
              <p className="online-options-empty">Nada na lista com esse nome. Tente o artista.</p>
            )}
          </div>
          <button
            type="button"
            className="enamel dark online-skip-btn"
            disabled={busy}
            onClick={() => {
              setChosenLayer(null);
              setQuery('');
              onSkip();
            }}
          >
            <strong>{round.unlocked < LAYER_COUNT ? 'Pular' : 'Desistir'}</strong>
            <span>{round.unlocked < LAYER_COUNT ? 'Liberar +1 instrumento' : 'Encerrar minha tentativa'}</span>
          </button>
        </form>
      )}

      {guessError && (
        <p className="online-error" role="alert">
          {guessError}
        </p>
      )}
    </section>
  );
}

function PodiumPanel({
  players,
  summary,
  isHost,
  busy,
  onContinueSamePack,
  onChooseAnotherPack,
}: {
  players: PublicPlayer[];
  summary: PublicSummary;
  isHost: boolean;
  busy: boolean;
  onContinueSamePack: () => void;
  onChooseAnotherPack: () => void;
}) {
  const first = players[0] ?? null;
  const second = players[1] ?? null;
  const third = players[2] ?? null;
  const podiumOrder = [
    second ? { player: second, place: 2 } : null,
    first ? { player: first, place: 1 } : null,
    third ? { player: third, place: 3 } : null,
  ].filter((item): item is { player: PublicPlayer; place: number } => item !== null);

  return (
    <section className="online-amp online-podium-panel">
      <header className="online-podium-head">
        <h2>Fim de show{summary.packName ? `, ${summary.packName}` : ''}</h2>
        <p>{first ? winnerReasonText(summary, first.name) : 'Partida encerrada.'}</p>
      </header>

      <div className="online-podium">
        {podiumOrder.map(({ player, place }) => (
          <div key={player.id} className={`online-podium-step place-${place}`}>
            <AvatarPortrait look={player.avatar} className="online-podium-avatar" />
            <strong>{player.name}</strong>
            <span className="online-podium-score">{player.score} pts</span>
            <small>
              {player.wins} {player.wins === 1 ? 'acerto' : 'acertos'}
              {player.avgSolveMs !== null ? `, ${formatSeconds(player.avgSolveMs)}` : ''}
            </small>
            <div className="online-podium-block">{place}º</div>
          </div>
        ))}
      </div>

      <div className="online-stats-grid" aria-label="Estatísticas da partida">
        <article className="online-stat-card">
          <span>Mais pontos</span>
          <strong>{summary.topScorer ? summary.topScorer.name : '—'}</strong>
          <small>{summary.topScorer ? `${summary.topScorer.score} pts` : 'Sem pontuação'}</small>
        </article>

        <article className="online-stat-card">
          <span>Acerto mais rápido</span>
          <strong>{summary.fastestHit ? summary.fastestHit.name : '—'}</strong>
          <small>
            {summary.fastestHit
              ? `${formatSeconds(summary.fastestHit.elapsedMs)} (rodada ${summary.fastestHit.round})`
              : 'Nenhum acerto'}
          </small>
        </article>

        <article className="online-stat-card">
          <span>Mais acertos</span>
          <strong>{summary.mostHits ? summary.mostHits.name : '—'}</strong>
          <small>
            {summary.mostHits
              ? `${summary.mostHits.wins} de ${summary.count} músicas`
              : `0 de ${summary.count} músicas`}
          </small>
        </article>

        <article className="online-stat-card">
          <span>Melhor ouvido</span>
          <strong>{summary.bestEar ? summary.bestEar.name : '—'}</strong>
          <small>
            {summary.bestEar ? `Média ${formatLayerAvg(summary.bestEar.avgLayer)}` : 'Nenhum acerto'}
          </small>
        </article>

        <article className="online-stat-card">
          <span>Velocidade média</span>
          <strong>{summary.fastestAverage ? summary.fastestAverage.name : '—'}</strong>
          <small>
            {summary.fastestAverage ? formatSeconds(summary.fastestAverage.avgMs) : 'Nenhum acerto'}
          </small>
        </article>

        <article className="online-stat-card">
          <span>Maior sequência</span>
          <strong>{summary.bestStreak ? summary.bestStreak.name : '—'}</strong>
          <small>{summary.bestStreak ? `${summary.bestStreak.streak} acertos seguidos` : 'Nenhum acerto'}</small>
        </article>
      </div>

      {players.length > 0 && (
        <div className="online-standings">
          <h3>Classificação completa</h3>
          <ol>
            {players.map((player) => (
              <li key={player.id}>
                <span className="online-standing-rank">{player.rank}º</span>
                <strong className="online-standing-name">{player.name}</strong>
                <span>{player.wins} {player.wins === 1 ? 'acerto' : 'acertos'}</span>
                <span>+{player.speedBonus} vel.</span>
                <span>{player.avgSolveMs !== null ? formatSeconds(player.avgSolveMs) : '—'}</span>
                <b>{player.score} pts</b>
              </li>
            ))}
          </ol>
        </div>
      )}

      <footer className="online-podium-actions">
        {isHost ? (
          <>
            {summary.packName && (
              <button
                type="button"
                className="enamel"
                disabled={busy}
                onClick={onContinueSamePack}
              >
                Continuar em {summary.packName} ({summary.count} músicas)
              </button>
            )}
            <button
              type="button"
              className="enamel dark"
              disabled={busy}
              onClick={onChooseAnotherPack}
            >
              Escolher outro pacote
            </button>
          </>
        ) : (
          <p className="online-muted-note">Aguardando quem criou a sala decidir a próxima partida.</p>
        )}
        <Link href="/online" className="enamel dark">
          Criar nova sala
        </Link>
      </footer>
    </section>
  );
}

export default function OnlineRoomPage({ code }: { code: string }) {
  const sessionKey = `stemshits:online:${code}`;
  const rawSaved = useSessionItem(sessionKey);
  const rawPending = useSessionItem('stemshits:online:pending-profile');
  const initialSession = useMemo(() => parseSavedSession(rawSaved), [rawSaved]);
  const pending = useMemo(() => parsePendingProfile(rawPending), [rawPending]);

  const [sessionOverride, setSessionOverride] = useState<SavedSession | null>(null);
  const session = sessionOverride ?? initialSession;

  const [joinName, setJoinName] = useState<string | null>(null);
  const [joinAvatar, setJoinAvatar] = useState<AvatarLook | null>(null);
  const draftName = joinName ?? pending?.name ?? '';
  const draftAvatar = joinAvatar ?? pending?.avatar ?? DEFAULT_AVATAR;

  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [packs, setPacks] = useState<PackOption[]>([]);
  const [error, setError] = useState('');
  const [guessError, setGuessError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);

  const token = session?.token ?? null;

  const applyRoom = useCallback((next: PublicRoom) => {
    setRoom(next);
    setServerOffsetMs(next.serverNow - Date.now());
  }, []);

  const roomPlayers = room?.players;
  const stagePlayers = useMemo<StagePlayer[]>(
    () =>
      (roomPlayers ?? []).map((player) => ({
        id: player.id,
        name: player.name,
        avatar: player.avatar,
        mood: player.mood,
        moodAt: player.moodAt - serverOffsetMs,
        score: player.score,
        streak: player.streak,
        isYou: player.id === room?.you?.id,
      })),
    [roomPlayers, serverOffsetMs, room?.you?.id],
  );

  const refresh = useCallback(async () => {
    try {
      const headers: HeadersInit = token ? { 'x-player-token': token } : {};
      const response = await fetch(`/api/online?code=${code}`, { headers, cache: 'no-store' });
      const data = (await response.json()) as { room?: PublicRoom; packs?: PackOption[]; error?: string };
      if (!response.ok || !data.room) {
        setError(data.error ?? 'Sala não encontrada ou expirada.');
        setRoom(null);
        setLoaded(true);
        return;
      }
      applyRoom(data.room);
      setPacks(data.packs ?? []);
      setError('');
      setLoaded(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha de conexão com a sala.');
      setLoaded(true);
    }
  }, [code, token, applyRoom]);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => void refresh(), 1600);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [refresh]);

  useEffect(() => {
    const until = room?.round?.resolved?.until;
    if (!until) return;
    const wait = Math.max(250, until - serverOffsetMs - Date.now() + 180);
    const timer = window.setTimeout(() => void refresh(), wait);
    return () => window.clearTimeout(timer);
  }, [room?.round?.index, room?.round?.resolved?.until, serverOffsetMs, refresh]);

  useEffect(() => {
    const deadlineAt = room?.round && !room.round.resolved ? room.round.deadlineAt : null;
    if (!deadlineAt) return;
    const wait = Math.max(200, deadlineAt - serverOffsetMs - Date.now() + 180);
    const timer = window.setTimeout(() => void refresh(), wait);
    return () => window.clearTimeout(timer);
  }, [room?.round, serverOffsetMs, refresh]);

  async function postAction(body: Record<string, unknown>) {
    if (!token) throw new Error('Entre na sala para participar.');
    const response = await fetch(`/api/online?code=${code}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-player-token': token },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as { room?: PublicRoom; error?: string };
    if (!response.ok || !data.room) throw new Error(data.error ?? 'Não foi possível atualizar a sala.');
    applyRoom(data.room);
    return data.room;
  }

  async function handleJoin(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) {
      setError('Digite seu nome para entrar.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/online', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ join: { code, name: trimmed, avatar: draftAvatar } }),
      });
      const data = (await response.json()) as {
        room?: PublicRoom;
        playerId?: string;
        token?: string;
        error?: string;
      };
      if (!response.ok || !data.room || !data.playerId || !data.token) {
        throw new Error(data.error ?? 'Não foi possível entrar na sala.');
      }
      const nextSession: SavedSession = {
        id: data.playerId,
        token: data.token,
        name: trimmed,
        avatar: draftAvatar,
      };
      sessionStorage.removeItem('stemshits:online:pending-profile');
      sessionStorage.setItem(sessionKey, JSON.stringify(nextSession));
      setSessionOverride(nextSession);
      applyRoom(data.room);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao entrar na sala.');
    } finally {
      setBusy(false);
    }
  }

  async function runAction(body: Record<string, unknown>, isGuess = false) {
    setBusy(true);
    if (isGuess) setGuessError('');
    else setError('');
    try {
      await postAction(body);
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : 'Falha ao enviar ação.';
      if (isGuess) setGuessError(msg);
      else setError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    const url = `${location.origin}/online/${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError(`Copie este link: ${url}`);
    }
  }

  if (!loaded) {
    return (
      <main className="online-page">
        <nav className="online-nav">
          <Link href="/" className="wordmark">
            stemshits
          </Link>
          <Link href="/online" className="enamel dark">
            Salas online
          </Link>
        </nav>
        <section className="online-amp online-empty">
          <h1>Sala {code}</h1>
          <p>Carregando a sala…</p>
        </section>
      </main>
    );
  }

  if (!room) {
    return (
      <main className="online-page">
        <nav className="online-nav">
          <Link href="/" className="wordmark">
            stemshits
          </Link>
          <Link href="/online" className="enamel dark">
            Voltar ao duelo
          </Link>
        </nav>
        <section className="online-amp online-empty">
          <h1>Sala {code}</h1>
          <p className="online-error">{error || 'Sala não encontrada ou expirada.'}</p>
          <Link href="/online" className="enamel">
            Criar uma nova sala
          </Link>
        </section>
      </main>
    );
  }

  const me = room.you;
  const canJoin = !me && room.status === 'lobby';
  const isHost = Boolean(me?.isHost);
  const myPlayer = me ? room.players.find((player) => player.id === me.id) : null;
  const myVote = myPlayer?.vote ?? null;
  const myCountVote = myPlayer?.countVote ?? 5;
  const totalPackVotes = room.players.filter((player) => player.vote !== null).length;
  const resolvedRound = room.round?.resolved ?? null;
  const celebrating = Boolean(resolvedRound?.reason === 'solved' && resolvedRound.winnerId === me?.id);
  const celebrateKey =
    resolvedRound?.reason === 'solved' && room.round ? `${room.round.index}-${resolvedRound.winnerId}` : '';

  if (canJoin) {
    return (
      <main className="online-page">
        <nav className="online-nav">
          <Link href="/" className="wordmark">
            stemshits
          </Link>
          <Link href="/online" className="enamel dark">
            Outra sala
          </Link>
        </nav>
        <section className="online-lobby-grid">
          <div className="online-hero-stage">
            <AvatarPreview look={draftAvatar} accent="#c93b2b" />
          </div>
          <div className="online-amp">
            <header className="online-heading">
              <h1>Entrar na sala {room.code}</h1>
              <p>
                {room.players.length === 1
                  ? '1 jogador esperando no lobby.'
                  : `${room.players.length} jogadores esperando no lobby.`}
              </p>
            </header>
            <form className="online-form" onSubmit={handleJoin}>
              <label>
                <span>Seu nome na sala</span>
                <input
                  value={draftName}
                  maxLength={20}
                  autoComplete="nickname"
                  onChange={(event) => setJoinName(event.target.value)}
                  placeholder="Ex.: Ana"
                />
              </label>
              <button type="submit" className="enamel" disabled={busy || !draftName.trim()}>
                {busy ? 'Entrando…' : 'Entrar na sala'}
              </button>
            </form>
            {error && (
              <p className="online-error" role="alert">
                {error}
              </p>
            )}
          </div>
        </section>
        <section className="online-amp online-editor-panel">
          <AvatarEditor value={draftAvatar} onChange={setJoinAvatar} />
        </section>
      </main>
    );
  }

  return (
    <main className="online-page">
      <nav className="online-nav">
        <Link href="/" className="wordmark">
          stemshits
        </Link>
        <div className="online-nav-actions">
          <button type="button" className="enamel dark" onClick={() => void copyInvite()}>
            {copied ? 'Link copiado' : 'Copiar convite'}
          </button>
          <Link href="/online" className="enamel dark">
            Nova sala
          </Link>
        </div>
      </nav>

      <header className="online-room-header">
        <div>
          <h1>{room.status === 'finished' ? 'Pódio da partida' : `Sala ${room.code}`}</h1>
          <p>
            {room.status === 'lobby'
              ? 'Escolham o pacote e a quantidade de músicas.'
              : room.status === 'finished'
                ? `${room.lastPlayedCount} músicas disputadas.`
                : !me
                  ? 'A partida já começou. Você está acompanhando o placar.'
                  : celebrating
                    ? 'Você acertou essa!'
                    : 'Acertar com menos instrumentos e mais rápido rende mais pontos.'}
          </p>
        </div>
      </header>

      <section className="online-stage-section">
        <OnlineStage players={stagePlayers} celebrateKey={celebrateKey} />
        <aside className="online-amp online-feed-panel">
          <h2>Movimento da sala</h2>
          <div className="online-feed">
            {room.actions
              .slice(-18)
              .reverse()
              .map((action) => (
                <div key={action.id} className={`online-feed-item kind-${action.kind}`}>
                  <span>
                    <strong>{action.playerId === me?.id ? 'Você' : action.name}</strong> {action.text}
                  </span>
                  {action.points ? (
                    <b>
                      +{action.points}
                      {action.speedBonus ? <small> (+{action.speedBonus} vel.)</small> : null}
                      {action.streakBonus ? <small> (+{action.streakBonus} seq.)</small> : null}
                    </b>
                  ) : null}
                </div>
              ))}
            {room.actions.length === 0 && <p>As ações da partida aparecem aqui.</p>}
          </div>
        </aside>
      </section>

      {room.status !== 'finished' && (
        <section className="online-players" aria-label="Jogadores na sala">
          {room.players.map((player) => {
            const isYou = player.id === me?.id;
            const isPlayerHost = player.id === room.hostId;
            const stateLabel =
              room.status === 'playing'
                ? player.isWinner
                  ? `Acertou${player.bestSolveMs !== null ? ` (${formatSeconds(player.bestSolveMs)})` : ''}`
                  : player.roundDone
                    ? 'Encerrou'
                    : player.roundAttempts > 0
                      ? `Camada ${Math.min(LAYER_COUNT, player.roundAttempts + 1)}`
                      : 'Ouvindo'
                : player.vote
                  ? `Votou em ${packs.find((pack) => pack.slug === player.vote)?.name ?? player.vote}`
                  : 'Escolhendo';
            return (
              <article
                key={player.id}
                className={`online-player-card ${isYou ? 'is-you' : ''} ${player.isWinner ? 'is-winner' : ''}`}
              >
                <AvatarPortrait look={player.avatar} />
                <div className="online-player-info">
                  <div className="online-player-name">
                    <strong>{player.name}</strong>
                    {isPlayerHost && <span className="online-tag">Host</span>}
                    {isYou && <span className="online-tag">Você</span>}
                  </div>
                  <span className="online-player-state">
                    {stateLabel}
                    {player.wins > 0 ? ` · ${player.wins} ${player.wins === 1 ? 'acerto' : 'acertos'}` : ''}
                    {player.streak >= 2 ? ` · ${player.streak} seguidas` : ''}
                  </span>
                </div>
                <b className="online-player-score">{player.score} pts</b>
              </article>
            );
          })}
        </section>
      )}

      {room.status === 'lobby' && (
        <section className="online-amp">
          <div className="online-section-head">
            <h2>Votação do pacote</h2>
            <span>{totalPackVotes} voto(s)</span>
          </div>
          <div className="online-pack-grid">
            {packs.map((pack) => {
              const votes = room.players.filter((player) => player.vote === pack.slug).length;
              const selected = myVote === pack.slug;
              return (
                <button
                  key={pack.slug}
                  type="button"
                  className={`online-pack-btn ${selected ? 'selected' : ''}`}
                  disabled={busy || !me}
                  onClick={() => void runAction({ kind: 'vote', pack: pack.slug })}
                >
                  <strong>{pack.name}</strong>
                  <span>{pack.size} músicas</span>
                  <span className="online-vote-count">
                    {votes} {votes === 1 ? 'voto' : 'votos'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="online-lobby-footer">
            <div className="online-count-group">
              <span>Quantidade de músicas</span>
              <div className="online-count-buttons">
                {ROUND_COUNTS.map((count) => {
                  const votes = room.players.filter((player) => player.countVote === count).length;
                  const active = myCountVote === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      className={`online-count-btn ${active ? 'selected' : ''}`}
                      disabled={busy || !me}
                      onClick={() => void runAction({ kind: 'count', count })}
                    >
                      {count}
                      {votes > 0 && <small>{votes}</small>}
                    </button>
                  );
                })}
              </div>
            </div>

            {isHost ? (
              <button
                type="button"
                className="enamel"
                disabled={busy || totalPackVotes === 0}
                onClick={() => void runAction({ kind: 'start' })}
              >
                Iniciar disputa
              </button>
            ) : (
              <p className="online-muted-note">Aguardando quem criou a sala iniciar.</p>
            )}
          </div>
        </section>
      )}

      {room.status === 'playing' && room.round && (
        <RoundAudio
          key={`${room.round.index}-${room.round.pack.slug}-${room.round.number}`}
          round={room.round}
          busy={busy || !me}
          onGuess={(guess) => void runAction({ kind: 'guess', guess }, true)}
          onSkip={() => void runAction({ kind: 'skip' }, true)}
          guessError={guessError}
          serverOffsetMs={serverOffsetMs}
        />
      )}

      {room.status === 'finished' && room.summary && (
        <PodiumPanel
          players={room.players}
          summary={room.summary}
          isHost={isHost}
          busy={busy}
          onContinueSamePack={() =>
            void runAction({ kind: 'rematch', mode: 'same-pack', count: room.summary?.count })
          }
          onChooseAnotherPack={() => void runAction({ kind: 'rematch', mode: 'lobby' })}
        />
      )}

      {error && (
        <p className="online-error" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
