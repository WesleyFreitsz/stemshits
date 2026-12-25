'use server';

import { LAYER_COUNT, type GuessResult } from '../game/progress';
import { findSong, labelOf } from './songs';

export async function checkGuess(number: number, guess: string | null, attempt: number): Promise<GuessResult> {
  const song = findSong(number);
  if (!song || !Number.isInteger(attempt) || attempt < 1 || attempt > LAYER_COUNT) {
    throw new Error('Palpite inválido');
  }
  const correct = guess === labelOf(song);
  const { title, artist, year } = song;
  return { correct, answer: correct || attempt === LAYER_COUNT ? { title, artist, year } : null };
}
