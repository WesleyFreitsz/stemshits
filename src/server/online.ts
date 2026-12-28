import { randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { DEFAULT_AVATAR, parseAvatar, type AvatarLook } from '../game/avatar.ts';
import { LAYER_COUNT, STORE, type Answer } from '../game/progress.ts';
import { findSong, labelOf, packs } from './songs.ts';

export type RoomStatus = 'lobby' | 'playing' | 'finished';
export type ActionKind = 'join' | 'guess' | 'skip' | 'correct' | 'exhausted' | 'start' | 'rematch';
export type TieBreaker = 'score' | 'wins' | 'speed' | 'layer' | 'tie';
export type RematchMode = 'lobby' | 'same-pack';
export type PlayerMood = 'idle' | 'celebrate' | 'sad' | 'confused';

export interface OnlineAction {
  id: string;
  playerId: string;
  name: string;
  kind: ActionKind;
  text: string;
  points?: number;
  basePoints?: number;
  speedBonus?: number;
  streakBonus?: number;
  streak?: number;
  elapsedMs?: number;
  at: number;
}

export interface OnlinePlayer {
  id: string;
  name: string;
  avatar: AvatarLook;
  joinedAt: number;
}

export type RoundReason = 'solved' | 'exhausted' | 'timeout';

export interface RoundResolution {
  reason: RoundReason;
  winnerId: string | null;
  answer: Answer;
  elapsedMs: number;
  points: number;
  basePoints: number;
  speedBonus: number;
  streakBonus: number;
  streak: number;
  at: number;
  until: number;
}

export interface RoundRecord {
  round: number;
  pack: string;
  number: number;
  winnerId: string | null;
  reason: RoundReason;
  elapsedMs: number;
  points: number;
  basePoints: number;
  speedBonus: number;
  streakBonus: number;
  layer: number;
}

export interface StoredRoom {
  code: string;
  createdAt: number;
  expiresAt: number;
  host: string;
  players: Record<string, OnlinePlayer>;
  tokens: Record<string, string>;
  settings: {
    votes: Record<string, string>;
    countVotes: Record<string, number>;
  };
  status: RoomStatus;
  playlist: { pack: string; number: number }[];
  playedByPack: Record<string, number[]>;
  lastPackSlug: string | null;
  lastRoundCount: number;
  round: number;
  roundStartedAt: number;
  scores: Record<string, number>;
  attempts: Record<string, Record<string, (string | null)[]>>;
  history: RoundRecord[];
  actions: OnlineAction[];
  resolved: RoundResolution | null;
}

export interface PublicPlayer {
  id: string;
  rank: number;
  name: string;
  avatar: AvatarLook;
  joinedAt: number;
  score: number;
  speedBonus: number;
  streak: number;
  bestStreak: number;
  streakBonus: number;
  wins: number;
  bestSolveMs: number | null;
  avgSolveMs: number | null;
  avgLayer: number | null;
  mood: PlayerMood;
  moodAt: number;
  vote: string | null;
  countVote: number | null;
  roundAttempts: number;
  roundDone: boolean;
  isWinner: boolean;
}

export interface PublicRound {
  index: number;
  total: number;
  pack: { slug: string; name: string; set: 'multipista' | 'guitarra' | 'teclado' };
  number: number;
  startedAt: number;
  deadlineAt: number;
  layers: (string | null)[];
  order: readonly number[];
  sources: readonly string[];
  myAttempts: (string | null)[];
  unlocked: number;
  done: boolean;
  answer: Answer | null;
  resolved: {
    reason: RoundReason;
    winnerId: string | null;
    elapsedMs: number;
    points: number;
    basePoints: number;
    speedBonus: number;
    streakBonus: number;
    streak: number;
    until: number;
  } | null;
}

export interface PublicSummary {
  packSlug: string | null;
  packName: string | null;
  count: number;
  totalSolved: number;
  tie: boolean;
  tieBreaker: TieBreaker;
  topScorer: { playerId: string; name: string; score: number } | null;
  fastestHit: { playerId: string; name: string; elapsedMs: number; round: number } | null;
  mostHits: { playerId: string; name: string; wins: number } | null;
  bestEar: { playerId: string; name: string; avgLayer: number } | null;
  fastestAverage: { playerId: string; name: string; avgMs: number } | null;
  bestStreak: { playerId: string; name: string; streak: number } | null;
}

export interface PublicRoom {
  code: string;
  serverNow: number;
  status: RoomStatus;
  hostId: string;
  players: PublicPlayer[];
  actions: OnlineAction[];
  round: PublicRound | null;
  summary: PublicSummary | null;
  you: { id: string; isHost: boolean } | null;
  lastPlayedCount: number;
  lastPackSlug: string | null;
}

export interface PackOption {
  slug: string;
  name: string;
  size: number;
}

export class OnlineError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export const ROOM_TTL_SECONDS = 60 * 60 * 8;
export const ROUND_TIME_LIMIT_MS = 90_000;
export const ROUND_REVEAL_MS = 3800;
export const MAX_PLAYERS = 16;
export const MAX_ACTIONS = 60;
export const ROUND_COUNTS = [3, 5, 8, 10, 15, 20] as const;
export const POINTS_PER_LAYER = 100;
export const MAX_SPEED_BONUS = 150;
export const SPEED_DECAY_PER_SECOND = 5;
export const STREAK_STEP_BONUS = 50;
export const MAX_STREAK_BONUS = 200;

const roomKey = (code: string) => `stemshits:room:${code}`;
const newPlayerId = () => `p_${randomBytes(6).toString('hex')}`;
const newToken = () => randomUUID();

export const normalizeCode = (raw: string) => raw.trim().toUpperCase();
const isValidCode = (code: string) => /^[A-Z0-9]{5}$/.test(code);
const hasRedis = () => Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

export const storageMode = (): 'redis' | 'memory' => (hasRedis() ? 'redis' : 'memory');

export function calculateStreakBonus(streak: number): number {
  if (streak < 2) return 0;
  return Math.min(MAX_STREAK_BONUS, (streak - 1) * STREAK_STEP_BONUS);
}

export function calculateScore(attempt: number, elapsedMs: number, streak = 1): {
  basePoints: number;
  speedBonus: number;
  streakBonus: number;
  total: number;
} {
  const clampedAttempt = Math.max(1, Math.min(LAYER_COUNT, attempt));
  const basePoints = (LAYER_COUNT + 1 - clampedAttempt) * POINTS_PER_LAYER;
  const seconds = Math.max(0, elapsedMs) / 1000;
  const speedBonus = Math.round(Math.max(0, MAX_SPEED_BONUS - seconds * SPEED_DECAY_PER_SECOND));
  const streakBonus = calculateStreakBonus(streak);
  return { basePoints, speedBonus, streakBonus, total: basePoints + speedBonus + streakBonus };
}

function streaksFor(history: RoundRecord[], playerId: string): { current: number; best: number } {
  let current = 0;
  let best = 0;
  for (const record of history) {
    if (record.reason === 'solved' && record.winnerId === playerId) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 0;
    }
  }
  return { current, best };
}

function moodFor(actions: OnlineAction[], playerId: string): { mood: PlayerMood; moodAt: number } {
  for (let idx = actions.length - 1; idx >= 0; idx -= 1) {
    const action = actions[idx];
    if (action.playerId !== playerId) continue;
    if (action.kind === 'correct') return { mood: 'celebrate', moodAt: action.at };
    if (action.kind === 'guess' || action.kind === 'exhausted') return { mood: 'sad', moodAt: action.at };
    if (action.kind === 'skip') return { mood: 'confused', moodAt: action.at };
  }
  return { mood: 'idle', moodAt: 0 };
}

// shortcut: fallback em memória só serve para dev/instância única; produção multi-instância usa Upstash Redis.
const memoryStore = () => {
  const global = globalThis as typeof globalThis & { __stemshitsOnlineRooms?: Map<string, string> };
  if (!global.__stemshitsOnlineRooms) global.__stemshitsOnlineRooms = new Map();
  return global.__stemshitsOnlineRooms;
};

async function upstash<T>(command: (string | number)[]): Promise<T> {
  const url = process.env.UPSTASH_REDIS_REST_URL!.replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN!;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(command),
    cache: 'no-store',
  });
  if (!response.ok) throw new OnlineError('Falha ao sincronizar a sala.', 502);
  const body = (await response.json()) as { result?: T; error?: string };
  if (body.error) throw new OnlineError('Falha ao sincronizar a sala.', 502);
  return body.result as T;
}

const CAS_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
  return 1
end
return 0
`;

async function readRaw(code: string): Promise<string | null> {
  const key = roomKey(code);
  if (hasRedis()) return upstash<string | null>(['GET', key]);
  const store = memoryStore();
  const value = store.get(key) ?? null;
  if (!value) return null;
  const parsed = JSON.parse(value) as StoredRoom;
  if (parsed.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  return value;
}

async function createRaw(code: string, serialized: string): Promise<boolean> {
  const key = roomKey(code);
  if (hasRedis()) {
    const result = await upstash<string | null>(['SET', key, serialized, 'EX', ROOM_TTL_SECONDS, 'NX']);
    return result === 'OK';
  }
  const store = memoryStore();
  const existing = await readRaw(code);
  if (existing) return false;
  store.set(key, serialized);
  return true;
}

async function swapRaw(code: string, expected: string, next: string): Promise<boolean> {
  const key = roomKey(code);
  if (hasRedis()) {
    const result = await upstash<number>(['EVAL', CAS_SCRIPT, 1, key, expected, next, ROOM_TTL_SECONDS]);
    return result === 1;
  }
  const store = memoryStore();
  if ((store.get(key) ?? null) !== expected) return false;
  store.set(key, next);
  return true;
}

export function clearMemoryRooms(): void {
  memoryStore().clear();
}

export function availablePacks(): PackOption[] {
  return packs
    .filter((pack) => pack.set !== 'multipista')
    .map(({ slug, name, songs }) => ({ slug, name, size: songs.length }));
}

function answerOf(packSlug: string, number: number): Answer {
  const song = findSong(packSlug, number)?.song;
  if (!song) throw new OnlineError('Não há música nesta rodada.', 500);
  const { title, artist, year } = song;
  return { title, artist, year, link: `${STORE}br/search?term=${encodeURIComponent(`${title} ${artist}`)}` };
}

function pushAction(room: StoredRoom, action: Omit<OnlineAction, 'id' | 'at'>): void {
  room.actions.push({ ...action, id: randomUUID(), at: Date.now() });
  if (room.actions.length > MAX_ACTIONS) room.actions.splice(0, room.actions.length - MAX_ACTIONS);
}

function roundAttemptsOf(room: StoredRoom, playerId: string, round = room.round): (string | null)[] {
  return room.attempts[String(round)]?.[playerId] ?? [];
}

function recordAttempt(room: StoredRoom, playerId: string, value: string | null): (string | null)[] {
  const key = String(room.round);
  if (!room.attempts[key]) room.attempts[key] = {};
  if (!room.attempts[key][playerId]) room.attempts[key][playerId] = [];
  room.attempts[key][playerId].push(value);
  return room.attempts[key][playerId];
}

function isPlayerDone(room: StoredRoom, playerId: string): boolean {
  return roundAttemptsOf(room, playerId).length >= LAYER_COUNT;
}

function formatSecondsShort(ms: number): string {
  return `${(ms / 1000).toFixed(1).replace('.', ',')}s`;
}

function advanceIfDue(room: StoredRoom, now = Date.now()): boolean {
  if (room.status !== 'playing') return false;
  if (!room.resolved) {
    const startedAt = room.roundStartedAt || now;
    if (now < startedAt + ROUND_TIME_LIMIT_MS) return false;
    const current = room.playlist[room.round];
    if (!current) return false;
    const answer = answerOf(current.pack, current.number);
    room.resolved = {
      reason: 'timeout',
      winnerId: null,
      answer,
      elapsedMs: ROUND_TIME_LIMIT_MS,
      points: 0,
      basePoints: 0,
      speedBonus: 0,
      streakBonus: 0,
      streak: 0,
      at: now,
      until: now + ROUND_REVEAL_MS,
    };
    room.history.push({
      round: room.round,
      pack: current.pack,
      number: current.number,
      winnerId: null,
      reason: 'timeout',
      elapsedMs: ROUND_TIME_LIMIT_MS,
      points: 0,
      basePoints: 0,
      speedBonus: 0,
      streakBonus: 0,
      layer: LAYER_COUNT,
    });
    pushAction(room, {
      playerId: 'system',
      name: 'Tempo',
      kind: 'exhausted',
      text: 'esgotado! Ninguém acertou a tempo.',
    });
    return true;
  }
  if (room.resolved.until > now) return false;
  room.round += 1;
  room.resolved = null;
  if (room.round >= room.playlist.length) {
    room.status = 'finished';
  } else {
    room.roundStartedAt = now;
  }
  return true;
}

function authenticate(room: StoredRoom, token: string | null | undefined): string {
  if (!token) throw new OnlineError('Identidade da sala ausente. Entre novamente.', 401);
  const tokenBuffer = Buffer.from(token);
  for (const [playerId, saved] of Object.entries(room.tokens)) {
    const savedBuffer = Buffer.from(saved);
    if (tokenBuffer.length === savedBuffer.length && timingSafeEqual(tokenBuffer, savedBuffer)) {
      return playerId;
    }
  }
  throw new OnlineError('Sessão inválida para esta sala.', 401);
}

function viewerFromToken(room: StoredRoom, token: string | null | undefined): string | null {
  if (!token) return null;
  try {
    return authenticate(room, token);
  } catch {
    return null;
  }
}

function parseName(raw: unknown): string {
  if (typeof raw !== 'string') throw new OnlineError('Informe seu nome.');
  const name = raw.trim();
  if (name.length < 1 || name.length > 20) throw new OnlineError('O nome precisa ter entre 1 e 20 caracteres.');
  return name;
}

function parseAvatarInput(raw: unknown): AvatarLook {
  if (raw === undefined) return DEFAULT_AVATAR;
  const avatar = parseAvatar(raw);
  if (!avatar) throw new OnlineError('Aparência do avatar inválida.');
  return avatar;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = randomInt(index + 1);
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function pickPlaylist(room: StoredRoom, packSlug: string, requestedCount: number): { pack: string; number: number }[] {
  const pack = packs.find((candidate) => candidate.slug === packSlug && candidate.set !== 'multipista');
  if (!pack) throw new OnlineError('O pacote escolhido não está disponível.');
  const count = Math.min(requestedCount, pack.songs.length);
  const all = Array.from({ length: pack.songs.length }, (_, index) => index + 1);
  const alreadyPlayed = new Set(room.playedByPack[packSlug] ?? []);
  const fresh = shuffle(all.filter((num) => !alreadyPlayed.has(num)));
  let picked = fresh.slice(0, count);
  if (picked.length < count) {
    const remainder = shuffle(all.filter((num) => !picked.includes(num)));
    picked = [...picked, ...remainder.slice(0, count - picked.length)];
    room.playedByPack[packSlug] = picked;
  } else {
    room.playedByPack[packSlug] = [...alreadyPlayed, ...picked];
  }
  return picked.map((number) => ({ pack: pack.slug, number }));
}

function beginRoundSet(room: StoredRoom, packSlug: string, requestedCount: number, actorId: string, label: 'start' | 'rematch') {
  const pack = packs.find((candidate) => candidate.slug === packSlug && candidate.set !== 'multipista');
  if (!pack) throw new OnlineError('O pacote escolhido não está disponível.');
  const playlist = pickPlaylist(room, packSlug, requestedCount);
  room.playlist = playlist;
  room.lastPackSlug = packSlug;
  room.lastRoundCount = playlist.length;
  room.round = 0;
  room.roundStartedAt = Date.now();
  room.scores = Object.fromEntries(Object.keys(room.players).map((key) => [key, 0]));
  room.attempts = {};
  room.history = [];
  room.resolved = null;
  room.status = 'playing';
  pushAction(room, {
    playerId: actorId,
    name: room.players[actorId].name,
    kind: label,
    text:
      label === 'rematch'
        ? `abriu nova rodada em ${pack.name} (${playlist.length} músicas)`
        : `iniciou ${pack.name} (${playlist.length} músicas)`,
  });
}

function comparePlayers(a: PublicPlayer, b: PublicPlayer): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.wins !== a.wins) return b.wins - a.wins;
  const aSpeed = a.avgSolveMs ?? Number.POSITIVE_INFINITY;
  const bSpeed = b.avgSolveMs ?? Number.POSITIVE_INFINITY;
  if (aSpeed !== bSpeed) return aSpeed - bSpeed;
  const aLayer = a.avgLayer ?? Number.POSITIVE_INFINITY;
  const bLayer = b.avgLayer ?? Number.POSITIVE_INFINITY;
  if (aLayer !== bLayer) return aLayer - bLayer;
  return a.joinedAt - b.joinedAt;
}

export function detectTieBreaker(sorted: PublicPlayer[]): { tie: boolean; tieBreaker: TieBreaker } {
  if (sorted.length < 2) return { tie: false, tieBreaker: 'score' };
  const [first, second] = sorted;
  if (first.score !== second.score) return { tie: false, tieBreaker: 'score' };
  if (first.wins !== second.wins) return { tie: false, tieBreaker: 'wins' };
  const firstSpeed = first.avgSolveMs ?? Number.POSITIVE_INFINITY;
  const secondSpeed = second.avgSolveMs ?? Number.POSITIVE_INFINITY;
  if (firstSpeed !== secondSpeed) return { tie: false, tieBreaker: 'speed' };
  const firstLayer = first.avgLayer ?? Number.POSITIVE_INFINITY;
  const secondLayer = second.avgLayer ?? Number.POSITIVE_INFINITY;
  if (firstLayer !== secondLayer) return { tie: false, tieBreaker: 'layer' };
  return { tie: true, tieBreaker: 'tie' };
}

function buildSummary(room: StoredRoom, sortedPlayers: PublicPlayer[]): PublicSummary {
  const packSlug = room.lastPackSlug ?? room.playlist[0]?.pack ?? null;
  const packName = packSlug ? packs.find((pack) => pack.slug === packSlug)?.name ?? packSlug : null;
  const { tie, tieBreaker } = detectTieBreaker(sortedPlayers);
  const solved = room.history.filter((entry) => entry.reason === 'solved' && entry.winnerId);

  const fastestRecord = solved.toSorted((a, b) => a.elapsedMs - b.elapsedMs)[0] ?? null;
  const fastestHit = fastestRecord?.winnerId && room.players[fastestRecord.winnerId]
    ? {
        playerId: fastestRecord.winnerId,
        name: room.players[fastestRecord.winnerId].name,
        elapsedMs: fastestRecord.elapsedMs,
        round: fastestRecord.round + 1,
      }
    : null;

  const leader = sortedPlayers[0];
  const topScorer = leader && leader.score > 0
    ? { playerId: leader.id, name: leader.name, score: leader.score }
    : null;

  const withWins = sortedPlayers.filter((p) => p.wins > 0);
  const mostHitsPlayer = withWins.toSorted((a, b) => b.wins - a.wins || b.score - a.score)[0] ?? null;
  const mostHits = mostHitsPlayer
    ? { playerId: mostHitsPlayer.id, name: mostHitsPlayer.name, wins: mostHitsPlayer.wins }
    : null;

  const bestEarPlayer = withWins.toSorted((a, b) => (a.avgLayer ?? 99) - (b.avgLayer ?? 99) || b.wins - a.wins)[0] ?? null;
  const bestEar = bestEarPlayer && bestEarPlayer.avgLayer !== null
    ? { playerId: bestEarPlayer.id, name: bestEarPlayer.name, avgLayer: bestEarPlayer.avgLayer }
    : null;

  const fastestAvgPlayer = withWins.toSorted((a, b) => (a.avgSolveMs ?? Infinity) - (b.avgSolveMs ?? Infinity) || b.wins - a.wins)[0] ?? null;
  const fastestAverage = fastestAvgPlayer && fastestAvgPlayer.avgSolveMs !== null
    ? { playerId: fastestAvgPlayer.id, name: fastestAvgPlayer.name, avgMs: fastestAvgPlayer.avgSolveMs }
    : null;

  const bestStreakPlayer = sortedPlayers.filter((p) => p.bestStreak > 0).toSorted((a, b) => b.bestStreak - a.bestStreak || b.score - a.score)[0] ?? null;
  const bestStreak = bestStreakPlayer
    ? { playerId: bestStreakPlayer.id, name: bestStreakPlayer.name, streak: bestStreakPlayer.bestStreak }
    : null;

  return {
    packSlug,
    packName,
    count: room.playlist.length,
    totalSolved: solved.length,
    tie,
    tieBreaker,
    topScorer,
    fastestHit,
    mostHits,
    bestEar,
    fastestAverage,
    bestStreak,
  };
}

async function loadRoom(rawCode: string): Promise<StoredRoom | null> {
  const code = normalizeCode(rawCode);
  if (!isValidCode(code)) return null;
  const raw = await readRaw(code);
  return raw ? (JSON.parse(raw) as StoredRoom) : null;
}

async function mutateRoom<T>(
  rawCode: string,
  mutate: (room: StoredRoom) => { result: T; persist?: boolean },
): Promise<{ room: StoredRoom; result: T }> {
  const code = normalizeCode(rawCode);
  if (!isValidCode(code)) throw new OnlineError('Código de sala inválido.');
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const raw = await readRaw(code);
    if (!raw) throw new OnlineError('Sala não encontrada ou expirada.', 404);
    const room = JSON.parse(raw) as StoredRoom;
    const advanced = advanceIfDue(room);
    const { result, persist = true } = mutate(room);
    if (!persist && !advanced) return { room, result };
    room.expiresAt = Date.now() + ROOM_TTL_SECONDS * 1000;
    const swapped = await swapRaw(code, raw, JSON.stringify(room));
    if (swapped) return { room, result };
  }
  throw new OnlineError('A sala está recebendo muitas ações. Tente novamente.', 409);
}

export async function createRoom(
  rawName: unknown,
  rawAvatar?: unknown,
): Promise<{ room: PublicRoom; playerId: string; token: string }> {
  const name = parseName(rawName);
  const avatar = parseAvatarInput(rawAvatar);
  const playerId = newPlayerId();
  const token = newToken();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = randomInt(0, 36 ** 5).toString(36).toUpperCase().padStart(5, '0');
    const now = Date.now();
    const room: StoredRoom = {
      code,
      createdAt: now,
      expiresAt: now + ROOM_TTL_SECONDS * 1000,
      host: playerId,
      players: { [playerId]: { id: playerId, name, avatar, joinedAt: now } },
      tokens: { [playerId]: token },
      settings: { votes: {}, countVotes: {} },
      status: 'lobby',
      playlist: [],
      playedByPack: {},
      lastPackSlug: null,
      lastRoundCount: 5,
      round: 0,
      roundStartedAt: now,
      scores: { [playerId]: 0 },
      attempts: {},
      history: [],
      actions: [],
      resolved: null,
    };
    pushAction(room, { playerId, name, kind: 'join', text: 'abriu a sala' });
    if (await createRaw(code, JSON.stringify(room))) {
      return { room: toPublicRoom(room, playerId), playerId, token };
    }
  }
  throw new OnlineError('Não consegui gerar um código de sala. Tente novamente.', 500);
}

export async function joinRoom(
  rawCode: unknown,
  rawName: unknown,
  rawAvatar?: unknown,
): Promise<{ room: PublicRoom; playerId: string; token: string }> {
  if (typeof rawCode !== 'string') throw new OnlineError('Informe o código da sala.');
  const name = parseName(rawName);
  const avatar = parseAvatarInput(rawAvatar);
  const playerId = newPlayerId();
  const token = newToken();
  const { room } = await mutateRoom(rawCode, (live) => {
    if (live.status !== 'lobby') throw new OnlineError('A partida já começou.', 409);
    if (Object.keys(live.players).length >= MAX_PLAYERS) throw new OnlineError('A sala está cheia.', 409);
    live.players[playerId] = { id: playerId, name, avatar, joinedAt: Date.now() };
    live.tokens[playerId] = token;
    live.scores[playerId] = 0;
    pushAction(live, { playerId, name, kind: 'join', text: 'entrou na sala' });
    return { result: undefined };
  });
  return { room: toPublicRoom(room, playerId), playerId, token };
}

export async function getPublicRoom(rawCode: string, token?: string | null): Promise<PublicRoom> {
  const code = normalizeCode(rawCode);
  if (!isValidCode(code)) throw new OnlineError('Código de sala inválido.');
  const current = await loadRoom(code);
  if (!current) throw new OnlineError('Sala não encontrada ou expirada.', 404);
  const now = Date.now();
  const revealExpired = current.status === 'playing' && current.resolved && current.resolved.until <= now;
  const timedOut =
    current.status === 'playing' &&
    !current.resolved &&
    now >= (current.roundStartedAt || now) + ROUND_TIME_LIMIT_MS;
  if (revealExpired || timedOut) {
    const { room } = await mutateRoom(code, () => ({ result: undefined, persist: false }));
    return toPublicRoom(room, viewerFromToken(room, token));
  }
  return toPublicRoom(current, viewerFromToken(current, token));
}

export async function votePack(rawCode: string, token: string | null | undefined, packSlug: unknown): Promise<PublicRoom> {
  if (typeof packSlug !== 'string' || !availablePacks().some((pack) => pack.slug === packSlug)) {
    throw new OnlineError('Pacote inválido.');
  }
  const { room, result: playerId } = await mutateRoom(rawCode, (live) => {
    const id = authenticate(live, token);
    if (live.status !== 'lobby') throw new OnlineError('A votação já foi encerrada.', 409);
    live.settings.votes[id] = packSlug;
    return { result: id };
  });
  return toPublicRoom(room, playerId);
}

export async function voteCount(rawCode: string, token: string | null | undefined, rawCount: unknown): Promise<PublicRoom> {
  if (typeof rawCount !== 'number' || !Number.isInteger(rawCount) || !ROUND_COUNTS.includes(rawCount as (typeof ROUND_COUNTS)[number])) {
    throw new OnlineError('Quantidade de músicas inválida.');
  }
  const { room, result: playerId } = await mutateRoom(rawCode, (live) => {
    const id = authenticate(live, token);
    if (live.status !== 'lobby') throw new OnlineError('A votação já foi encerrada.', 409);
    live.settings.countVotes[id] = rawCount;
    return { result: id };
  });
  return toPublicRoom(room, playerId);
}

function winningPack(room: StoredRoom): string {
  const tally = new Map<string, number>();
  for (const pack of availablePacks()) tally.set(pack.slug, 0);
  for (const slug of Object.values(room.settings.votes)) {
    if (tally.has(slug)) tally.set(slug, (tally.get(slug) ?? 0) + 1);
  }
  const top = [...tally].filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!top) throw new OnlineError('Vote em pelo menos um pacote antes de iniciar.');
  return top;
}

function winningCount(room: StoredRoom): number {
  const tally = new Map<number, number>();
  for (const count of Object.values(room.settings.countVotes)) {
    tally.set(count, (tally.get(count) ?? 0) + 1);
  }
  return [...tally].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 5;
}

export async function startMatch(rawCode: string, token: string | null | undefined): Promise<PublicRoom> {
  const { room, result: playerId } = await mutateRoom(rawCode, (live) => {
    const id = authenticate(live, token);
    if (live.host !== id) throw new OnlineError('Só quem criou a sala pode iniciar a partida.', 403);
    if (live.status !== 'lobby') throw new OnlineError('A partida já começou.', 409);
    const slug = winningPack(live);
    const count = winningCount(live);
    beginRoundSet(live, slug, count, id, 'start');
    return { result: id };
  });
  return toPublicRoom(room, playerId);
}

export async function submitGuess(
  rawCode: string,
  token: string | null | undefined,
  rawGuess: unknown,
): Promise<{ room: PublicRoom; correct: boolean; answer: Answer | null }> {
  if (typeof rawGuess !== 'string') throw new OnlineError('Informe um palpite.');
  const guess = rawGuess.trim();
  if (guess.length < 1 || guess.length > 160) throw new OnlineError('Palpite inválido.');
  const { room, result } = await mutateRoom<{ playerId: string; correct: boolean; answer: Answer | null }>(rawCode, (live) => {
    const id = authenticate(live, token);
    if (live.status !== 'playing' || live.resolved) throw new OnlineError('A rodada não está ativa.', 409);
    const current = live.playlist[live.round];
    const song = current && findSong(current.pack, current.number)?.song;
    if (!current || !song) throw new OnlineError('Não há música nesta rodada.', 500);
    const prior = roundAttemptsOf(live, id);
    if (prior.length >= LAYER_COUNT) throw new OnlineError('Você já usou todas as tentativas desta rodada.', 409);
    if (prior.includes(guess)) throw new OnlineError('Você já chutou essa música nesta rodada.');

    const player = live.players[id];
    const attempts = recordAttempt(live, id, guess);
    const correct = guess === labelOf(song);

    if (correct) {
      const now = Date.now();
      const elapsedMs = Math.max(0, now - (live.roundStartedAt || now));
      const nextStreak = streaksFor(live.history, id).current + 1;
      const { basePoints, speedBonus, streakBonus, total } = calculateScore(attempts.length, elapsedMs, nextStreak);
      const answer = answerOf(current.pack, current.number);
      live.scores[id] = (live.scores[id] ?? 0) + total;
      live.resolved = {
        reason: 'solved',
        winnerId: id,
        answer,
        elapsedMs,
        points: total,
        basePoints,
        speedBonus,
        streakBonus,
        streak: nextStreak,
        at: now,
        until: now + ROUND_REVEAL_MS,
      };
      live.history.push({
        round: live.round,
        pack: current.pack,
        number: current.number,
        winnerId: id,
        reason: 'solved',
        elapsedMs,
        points: total,
        basePoints,
        speedBonus,
        streakBonus,
        layer: attempts.length,
      });
      pushAction(live, {
        playerId: id,
        name: player.name,
        kind: 'correct',
        text:
          nextStreak >= 2
            ? `acertou em ${formatSecondsShort(elapsedMs)} (${nextStreak} seguidas)!`
            : `acertou em ${formatSecondsShort(elapsedMs)}!`,
        points: total,
        basePoints,
        speedBonus,
        streakBonus,
        streak: nextStreak,
        elapsedMs,
      });
      return { result: { playerId: id, correct: true, answer } };
    }

    if (attempts.length >= LAYER_COUNT) {
      pushAction(live, { playerId: id, name: player.name, kind: 'exhausted', text: 'errou e esgotou as tentativas' });
      const allDone = Object.keys(live.players).every((playerKey) => isPlayerDone(live, playerKey));
      if (allDone) {
        const now = Date.now();
        const elapsedMs = Math.max(0, now - (live.roundStartedAt || now));
        const answer = answerOf(current.pack, current.number);
        live.resolved = {
          reason: 'exhausted',
          winnerId: null,
          answer,
          elapsedMs,
          points: 0,
          basePoints: 0,
          speedBonus: 0,
          streakBonus: 0,
          streak: 0,
          at: now,
          until: now + ROUND_REVEAL_MS,
        };
        live.history.push({
          round: live.round,
          pack: current.pack,
          number: current.number,
          winnerId: null,
          reason: 'exhausted',
          elapsedMs,
          points: 0,
          basePoints: 0,
          speedBonus: 0,
          streakBonus: 0,
          layer: LAYER_COUNT,
        });
        return { result: { playerId: id, correct: false, answer } };
      }
      return { result: { playerId: id, correct: false, answer: null } };
    }

    pushAction(live, {
      playerId: id,
      name: player.name,
      kind: 'guess',
      text: `errou e liberou o ${attempts.length + 1}º instrumento`,
    });
    return { result: { playerId: id, correct: false, answer: null } };
  });
  return { room: toPublicRoom(room, result.playerId), correct: result.correct, answer: result.answer };
}

export async function skipLayer(rawCode: string, token: string | null | undefined): Promise<PublicRoom> {
  const { room, result: playerId } = await mutateRoom(rawCode, (live) => {
    const id = authenticate(live, token);
    if (live.status !== 'playing' || live.resolved) throw new OnlineError('A rodada não está ativa.', 409);
    const current = live.playlist[live.round];
    if (!current) throw new OnlineError('Não há música nesta rodada.', 500);
    const prior = roundAttemptsOf(live, id);
    if (prior.length >= LAYER_COUNT) throw new OnlineError('Você já desistiu desta rodada.', 409);
    const player = live.players[id];
    const attempts = recordAttempt(live, id, null);

    if (attempts.length >= LAYER_COUNT) {
      pushAction(live, { playerId: id, name: player.name, kind: 'exhausted', text: 'desistiu da música' });
      const allDone = Object.keys(live.players).every((playerKey) => isPlayerDone(live, playerKey));
      if (allDone) {
        const now = Date.now();
        const elapsedMs = Math.max(0, now - (live.roundStartedAt || now));
        const answer = answerOf(current.pack, current.number);
        live.resolved = {
          reason: 'exhausted',
          winnerId: null,
          answer,
          elapsedMs,
          points: 0,
          basePoints: 0,
          speedBonus: 0,
          streakBonus: 0,
          streak: 0,
          at: now,
          until: now + ROUND_REVEAL_MS,
        };
        live.history.push({
          round: live.round,
          pack: current.pack,
          number: current.number,
          winnerId: null,
          reason: 'exhausted',
          elapsedMs,
          points: 0,
          basePoints: 0,
          speedBonus: 0,
          streakBonus: 0,
          layer: LAYER_COUNT,
        });
      }
    } else {
      pushAction(live, {
        playerId: id,
        name: player.name,
        kind: 'skip',
        text: `pulou e liberou o ${attempts.length + 1}º instrumento`,
      });
    }
    return { result: id };
  });
  return toPublicRoom(room, playerId);
}

export async function rematchRoom(
  rawCode: string,
  token: string | null | undefined,
  mode: RematchMode = 'lobby',
  rawCount?: unknown,
): Promise<PublicRoom> {
  const { room, result: playerId } = await mutateRoom(rawCode, (live) => {
    const id = authenticate(live, token);
    if (live.host !== id) throw new OnlineError('Só quem criou a sala pode abrir nova partida.', 403);
    if (live.status !== 'finished') throw new OnlineError('A partida ainda está em andamento.', 409);

    if (mode === 'same-pack' && live.lastPackSlug) {
      const requested =
        typeof rawCount === 'number' && Number.isInteger(rawCount) && ROUND_COUNTS.includes(rawCount as (typeof ROUND_COUNTS)[number])
          ? rawCount
          : live.lastRoundCount || 5;
      beginRoundSet(live, live.lastPackSlug, requested, id, 'rematch');
      return { result: id };
    }

    live.status = 'lobby';
    live.playlist = [];
    live.round = 0;
    live.attempts = {};
    live.history = [];
    live.resolved = null;
    live.scores = Object.fromEntries(Object.keys(live.players).map((key) => [key, 0]));
    pushAction(live, { playerId: id, name: live.players[id].name, kind: 'rematch', text: 'voltou para escolher pacote' });
    return { result: id };
  });
  return toPublicRoom(room, playerId);
}

export function toPublicRoom(room: StoredRoom, viewerId: string | null): PublicRoom {
  const history = room.history ?? [];
  const activeEntry = room.status === 'playing' ? room.playlist[room.round] : undefined;
  const found = activeEntry ? findSong(activeEntry.pack, activeEntry.number) : undefined;
  let round: PublicRound | null = null;
  if (activeEntry && found) {
    const myAttempts = viewerId ? roundAttemptsOf(room, viewerId) : [];
    const done = viewerId ? myAttempts.length >= LAYER_COUNT : false;
    const revealed = room.resolved !== null;
    const unlocked = revealed || done ? LAYER_COUNT : Math.min(LAYER_COUNT, myAttempts.length + 1);
    const sources =
      found.pack.set === 'multipista'
        ? Array.from({ length: LAYER_COUNT }, (_, layer) => `/audio/${activeEntry.number}/${layer + 1}.mp3`)
        : [`/midi/${found.pack.slug}/${activeEntry.number}.json`];
    round = {
      index: room.round,
      total: room.playlist.length,
      pack: { slug: found.pack.slug, name: found.pack.name, set: found.pack.set },
      number: activeEntry.number,
      startedAt: room.roundStartedAt || Date.now(),
      deadlineAt: (room.roundStartedAt || Date.now()) + ROUND_TIME_LIMIT_MS,
      layers: found.song.layers.map((name, idx) => (idx < unlocked ? name : null)),
      order: found.song.order,
      sources,
      myAttempts,
      unlocked,
      done,
      answer: room.resolved ? room.resolved.answer : null,
      resolved: room.resolved
        ? {
            reason: room.resolved.reason,
            winnerId: room.resolved.winnerId,
            elapsedMs: room.resolved.elapsedMs,
            points: room.resolved.points,
            basePoints: room.resolved.basePoints,
            speedBonus: room.resolved.speedBonus,
            streakBonus: room.resolved.streakBonus ?? 0,
            streak: room.resolved.streak ?? 0,
            until: room.resolved.until,
          }
        : null,
    };
  }

  const players: PublicPlayer[] = Object.values(room.players)
    .map((player) => {
      const winsList = history.filter((entry) => entry.reason === 'solved' && entry.winnerId === player.id);
      const wins = winsList.length;
      const speedBonus = winsList.reduce((sum, entry) => sum + entry.speedBonus, 0);
      const streakBonus = winsList.reduce((sum, entry) => sum + (entry.streakBonus ?? 0), 0);
      const { current: streak, best: bestStreak } = streaksFor(history, player.id);
      const { mood, moodAt } = moodFor(room.actions, player.id);
      const bestSolveMs = wins > 0 ? Math.min(...winsList.map((entry) => entry.elapsedMs)) : null;
      const avgSolveMs = wins > 0 ? Math.round(winsList.reduce((sum, entry) => sum + entry.elapsedMs, 0) / wins) : null;
      const avgLayer = wins > 0 ? Number((winsList.reduce((sum, entry) => sum + entry.layer, 0) / wins).toFixed(1)) : null;
      return {
        id: player.id,
        rank: 0,
        name: player.name,
        avatar: player.avatar,
        joinedAt: player.joinedAt,
        score: room.scores[player.id] ?? 0,
        speedBonus,
        streak,
        bestStreak,
        streakBonus,
        wins,
        bestSolveMs,
        avgSolveMs,
        avgLayer,
        mood,
        moodAt,
        vote: room.settings.votes[player.id] ?? null,
        countVote: room.settings.countVotes[player.id] ?? null,
        roundAttempts: room.status === 'playing' ? roundAttemptsOf(room, player.id).length : 0,
        roundDone: room.status === 'playing' ? isPlayerDone(room, player.id) : false,
        isWinner: room.resolved?.winnerId === player.id,
      };
    })
    .sort(comparePlayers)
    .map((player, index) => ({ ...player, rank: index + 1 }));

  return {
    code: room.code,
    serverNow: Date.now(),
    status: room.status,
    hostId: room.host,
    players,
    actions: room.actions,
    round,
    summary: room.status === 'finished' ? buildSummary(room, players) : null,
    you: viewerId && room.players[viewerId] ? { id: viewerId, isHost: room.host === viewerId } : null,
    lastPlayedCount: room.lastRoundCount || room.playlist.length,
    lastPackSlug: room.lastPackSlug ?? room.playlist[0]?.pack ?? null,
  };
}
