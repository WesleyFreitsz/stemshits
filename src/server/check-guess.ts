'use server';

import { LAYER_COUNT, STORE, type GuessResult } from '../game/progress';
import { findSong, labelOf } from './songs';

export async function checkGuess(pack: string, number: number, guess: string | null, attempt: number): Promise<GuessResult> {
  const song = findSong(pack, number)?.song;
  if (!song || !Number.isInteger(attempt) || attempt < 1 || attempt > LAYER_COUNT) {
    throw new Error('Palpite inválido');
  }
  const correct = guess === labelOf(song);
  if (!correct && attempt < LAYER_COUNT) return { correct, answer: null };
  const { title, artist, year } = song;
  return { correct, answer: { title, artist, year, link: `${STORE}br/search?term=${encodeURIComponent(`${title} ${artist}`)}` } };
}
