import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { DEFAULT_AVATAR, parseAvatar } from '../game/avatar.ts';
import {
  calculateScore,
  clearMemoryRooms,
  createRoom,
  getPublicRoom,
  joinRoom,
  rematchRoom,
  skipLayer,
  startMatch,
  submitGuess,
  voteCount,
  votePack,
} from './online.ts';
import { findSong, labelOf } from './songs.ts';

beforeEach(() => {
  clearMemoryRooms();
});

test('parseAvatar aceita look valido e rejeita cor ou estilo invalido', () => {
  assert.deepEqual(parseAvatar(DEFAULT_AVATAR), DEFAULT_AVATAR);
  assert.equal(parseAvatar({ ...DEFAULT_AVATAR, skin: 'red' }), null);
  assert.equal(parseAvatar({ ...DEFAULT_AVATAR, hat: 'sombrero' }), null);
});

test('calculateScore premia camada menor e velocidade maior', () => {
  const fast = calculateScore(1, 2000);
  const slow = calculateScore(1, 40000);
  const deep = calculateScore(4, 2000);
  assert.equal(fast.basePoints, 500);
  assert.equal(fast.speedBonus, 140);
  assert.equal(fast.total, 640);
  assert.equal(slow.speedBonus, 0);
  assert.equal(slow.total, 500);
  assert.equal(deep.basePoints, 200);
  assert.ok(fast.total > slow.total);
});

test('fluxo completo: velocidade, desempate, podio, estatisticas e revanche no mesmo pacote ou lobby', async () => {
  const host = await createRoom('Wesley', DEFAULT_AVATAR);
  const guest = await joinRoom(host.room.code.toLowerCase(), 'Ana', { ...DEFAULT_AVATAR, hat: 'crown', accessory: 'scarf' });

  assert.ok(!('tokens' in host.room));
  assert.ok(!('playlist' in host.room));

  await assert.rejects(() => startMatch(host.room.code, host.token), /pacote/i);
  await votePack(host.room.code, host.token, 'pop');
  await voteCount(host.room.code, host.token, 3);
  await votePack(host.room.code, guest.token, 'pop');

  await assert.rejects(() => startMatch(host.room.code, guest.token), /criou a sala/i);
  await assert.rejects(() => votePack(host.room.code, 'token-falso', 'rock'), /Sessão inválida/i);

  const started = await startMatch(host.room.code, host.token);
  assert.equal(started.status, 'playing');
  assert.equal(started.round?.total, 3);
  assert.equal(started.round?.answer, null);
  assert.equal(started.round?.unlocked, 1);
  assert.equal(started.round?.layers[1], null);
  assert.ok(typeof started.round?.startedAt === 'number');

  const rawMap = (globalThis as typeof globalThis & { __stemshitsOnlineRooms?: Map<string, string> }).__stemshitsOnlineRooms!;
  const key = `stemshits:room:${host.room.code}`;
  const setStartedAgo = (ms: number) => {
    const stored = JSON.parse(rawMap.get(key)!) as { roundStartedAt: number };
    stored.roundStartedAt = Date.now() - ms;
    rawMap.set(key, JSON.stringify(stored));
  };
  const expireReveal = () => {
    const stored = JSON.parse(rawMap.get(key)!) as { resolved: { until: number } | null };
    if (stored.resolved) {
      stored.resolved.until = Date.now() - 10;
      rawMap.set(key, JSON.stringify(stored));
    }
  };

  // Rodada 1: Wesley erra, Ana pula e acerta rápido (4s)
  const wrong = await submitGuess(host.room.code, host.token, 'Música Inexistente · Alguém');
  assert.equal(wrong.correct, false);
  assert.equal(wrong.answer, null);
  assert.equal(wrong.room.round?.resolved, null);
  assert.equal(wrong.room.round?.unlocked, 2);

  await skipLayer(host.room.code, guest.token);
  setStartedAgo(4000);
  const song1 = findSong(started.round!.pack.slug, started.round!.number)!.song;
  const hit1 = await submitGuess(host.room.code, guest.token, labelOf(song1));
  assert.equal(hit1.correct, true);
  assert.equal(hit1.room.round?.resolved?.basePoints, 400);
  assert.ok((hit1.room.round?.resolved?.speedBonus ?? 0) >= 120);
  assert.equal(hit1.room.round?.resolved?.winnerId, guest.playerId);

  // Rodada 2: Wesley acerta na 1a camada mais devagar (20s)
  expireReveal();
  const r2 = await getPublicRoom(host.room.code, host.token);
  assert.equal(r2.round?.index, 1);
  assert.equal(r2.round?.answer, null);
  setStartedAgo(20000);
  const song2 = findSong(r2.round!.pack.slug, r2.round!.number)!.song;
  const hit2 = await submitGuess(host.room.code, host.token, labelOf(song2));
  assert.equal(hit2.correct, true);
  assert.equal(hit2.room.round?.resolved?.basePoints, 500);
  assert.equal(hit2.room.round?.resolved?.winnerId, host.playerId);

  // Rodada 3: tempo esgota automaticamente (1min30)
  expireReveal();
  const r3 = await getPublicRoom(host.room.code, host.token);
  assert.equal(r3.round?.index, 2);
  assert.ok(r3.round!.deadlineAt - r3.round!.startedAt === 90_000);
  setStartedAgo(91_000);
  const timedOut = await getPublicRoom(host.room.code, host.token);
  assert.equal(timedOut.round?.resolved?.reason, 'timeout');
  assert.ok(timedOut.round?.answer !== null);

  // Finaliza e verifica pódio e estatísticas
  expireReveal();
  const finished = await getPublicRoom(host.room.code, host.token);
  assert.equal(finished.status, 'finished');
  assert.ok(finished.summary !== null);
  assert.equal(finished.summary.packSlug, 'pop');
  assert.equal(finished.summary.count, 3);
  assert.equal(finished.summary.totalSolved, 2);
  assert.equal(finished.summary.fastestHit?.playerId, guest.playerId);
  assert.equal(finished.summary.bestEar?.playerId, host.playerId);
  assert.equal(finished.players[0].rank, 1);
  assert.equal(finished.players[1].rank, 2);

  const firstPlaylist = (JSON.parse(rawMap.get(key)!) as { playlist: { number: number }[] }).playlist.map((p) => p.number);

  // Continuar no mesmo pacote sorteia músicas novas sem repetir
  const continued = await rematchRoom(host.room.code, host.token, 'same-pack', 3);
  assert.equal(continued.status, 'playing');
  assert.equal(continued.round?.pack.slug, 'pop');
  assert.equal(continued.round?.total, 3);
  assert.equal(continued.players.every((p) => p.score === 0), true);
  const secondPlaylist = (JSON.parse(rawMap.get(key)!) as { playlist: { number: number }[] }).playlist.map((p) => p.number);
  assert.equal(secondPlaylist.some((num) => firstPlaylist.includes(num)), false);

  // Encerrar rapidamente e voltar ao lobby para escolher outro pacote
  const stored = JSON.parse(rawMap.get(key)!) as { status: string };
  stored.status = 'finished';
  rawMap.set(key, JSON.stringify(stored));
  const backToLobby = await rematchRoom(host.room.code, host.token, 'lobby');
  assert.equal(backToLobby.status, 'lobby');
  assert.equal(backToLobby.players.length, 2);
});
