import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { labelOf, packs } from '../server/songs.ts';
import { catalog } from './catalog.ts';
import { applyGuess, isOver, LAYER_COUNT, newRound, parseProgress, points, roundKey, splitPack, summarize, unlockedLayers } from './progress.ts';
import { searchSongs } from './search.ts';

const answer = { title: 'Roar', artist: 'Katy Perry', year: 2013 };
const wrong = { correct: false, answer: null };

test('toda resposta está entre as opções de palpite, sem repetir', () => {
  const labels = packs.flatMap(({ songs }) => songs.map(labelOf));
  for (const label of labels) assert.ok(catalog.includes(label), label);
  assert.equal(new Set(labels).size, labels.length);
  assert.equal(new Set(catalog).size, catalog.length);
  assert.equal(new Set(packs.map(({ slug }) => slug)).size, packs.length);
});

test('toda música tem o seu som e todo timbre usado existe', () => {
  for (const { slug, set, songs } of packs) {
    songs.forEach((song, index) => {
      if (set === 'multipista') {
        for (let layer = 1; layer <= LAYER_COUNT; layer++) assert.ok(existsSync(`public/audio/${index + 1}/${layer}.mp3`), labelOf(song));
        return;
      }
      const { timbres, midi } = JSON.parse(readFileSync(`public/midi/${slug}/${index + 1}.json`, 'utf8')) as { timbres: string[]; midi: string };
      assert.equal(atob(midi).slice(0, 4), 'MThd', labelOf(song));
      for (const name of timbres) assert.ok(existsSync(`public/timbres/${name}.sf3`), `${labelOf(song)}: ${name}`);
    });
  }
});

test('a bateria abre, a melodia fecha e o meio muda de música para música', () => {
  const arranged = packs.filter(({ set }) => set !== 'multipista').flatMap(({ songs }) => songs);
  const second = new Map<string, number>();
  for (const song of arranged) {
    assert.deepEqual([...song.order].sort(), [0, 1, 2, 3, 4]);
    assert.equal(song.layers[0], 'Bateria');
    assert.equal(song.layers[4], 'Melodia da voz');
    assert.equal(song.layers[song.order.indexOf(1)], 'Baixo', labelOf(song));
    second.set(song.order.slice(1, 4).join(), (second.get(song.order.slice(1, 4).join()) ?? 0) + 1);
  }
  assert.equal(second.size, 6);
  for (const count of second.values()) assert.ok(count > arranged.length / 12, `${count} de ${arranged.length}`);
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

test('o link salvo só vale se for da Apple Music', () => {
  const saved = (link: string) => parseProgress(JSON.stringify({ 'pop/1': { attempts: ['x'], solved: true, answer: { ...answer, link } } }));
  assert.equal(saved('https://music.apple.com/br/song/1')['pop/1'].solved, true);
  assert.deepEqual(saved('javascript:alert(1)'), {});
});

test('recomeçar um pacote não mexe nos outros, mesmo com nome parecido', () => {
  const round = { attempts: ['x'], solved: true, answer };
  const progress = { [roundKey('rock', 1)]: round, [roundKey('rock-nacional', 1)]: round };
  assert.deepEqual(splitPack(progress, 'rock'), { inside: { 'rock/1': round }, outside: { 'rock-nacional/1': round } });
});

test('a busca ignora acento, apóstrofo e ordem das palavras', () => {
  assert.ok(searchSongs('evidencias', []).includes('Evidências · Chitãozinho & Xororó'));
  assert.ok(searchSongs('police every', []).includes('Every Breath You Take · The Police'));
  assert.ok(searchSongs('dont start', []).includes("Don't Start Now · Dua Lipa"));
  assert.deepEqual(searchSongs('   ', []), []);
  assert.deepEqual(searchSongs('katy perry', ['Roar · Katy Perry']), []);
});
