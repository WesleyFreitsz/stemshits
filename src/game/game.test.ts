import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { labelOf, songs } from '../server/songs.ts';
import { catalog } from './catalog.ts';
import { applyGuess, isOver, LAYER_COUNT, newRound, parseProgress, points, summarize, unlockedLayers } from './progress.ts';
import { searchSongs } from './search.ts';

const answer = { title: 'Roar', artist: 'Katy Perry', year: 2013 };
const wrong = { correct: false, answer: null };

test('toda resposta está entre as opções de palpite e tem os cinco áudios', () => {
  songs.forEach((song, index) => {
    assert.ok(catalog.includes(labelOf(song)), labelOf(song));
    for (let layer = 1; layer <= LAYER_COUNT; layer++) {
      assert.ok(existsSync(`public/audio/${index + 1}/${layer}.mp3`), `${labelOf(song)} camada ${layer}`);
    }
  });
  assert.equal(new Set(catalog).size, catalog.length);
});

test('acertar na bateria vale 5 e cada erro ou pulo tira um ponto e libera uma camada', () => {
  assert.equal(points(applyGuess(newRound, 'x', { correct: true, answer })), 5);
  const afterSkip = applyGuess(newRound, null, wrong);
  assert.equal(unlockedLayers(afterSkip), 2);
  const afterMiss = applyGuess(afterSkip, 'y', wrong);
  assert.equal(points(applyGuess(afterMiss, 'x', { correct: true, answer })), 3);
});

test('o quinto erro encerra a rodada sem ponto e nada muda depois', () => {
  let round = newRound;
  for (let i = 0; i < 4; i++) round = applyGuess(round, null, wrong);
  assert.equal(isOver(round), false);
  round = applyGuess(round, null, { correct: false, answer });
  assert.equal(isOver(round), true);
  assert.equal(points(round), 0);
  assert.equal(applyGuess(round, 'x', { correct: true, answer }), round);
});

test('progresso salvo corrompido é descartado sem derrubar o resto', () => {
  const solved = { attempts: ['x'], solved: true, answer };
  assert.deepEqual(parseProgress('{oops'), {});
  assert.deepEqual(parseProgress('null'), {});
  assert.deepEqual(parseProgress(JSON.stringify({ 1: solved, 2: { attempts: 'x' }, 3: { attempts: [1], solved: false, answer: null } })), { 1: solved });
  assert.deepEqual(summarize({ 1: solved }), { solved: 1, points: 5 });
});

test('a busca ignora acento, apóstrofo e ordem das palavras', () => {
  assert.ok(searchSongs('evidencias', []).includes('Evidências · Chitãozinho & Xororó'));
  assert.ok(searchSongs('police every', []).includes('Every Breath You Take · The Police'));
  assert.ok(searchSongs('dont start', []).includes("Don't Start Now · Dua Lipa"));
  assert.deepEqual(searchSongs('   ', []), []);
  assert.deepEqual(searchSongs('katy perry', ['Roar · Katy Perry']), []);
});
