export const LAYER_COUNT = 5;

export interface Answer {
  title: string;
  artist: string;
  year: number;
}

export interface Round {
  attempts: (string | null)[];
  solved: boolean;
  answer: Answer | null;
}

export type Progress = Record<number, Round>;

export type GuessResult = { correct: boolean; answer: Answer | null };

export const newRound: Round = { attempts: [], solved: false, answer: null };

export function isOver(round: Round): boolean {
  return round.answer !== null;
}

export function unlockedLayers(round: Round): number {
  return isOver(round) ? LAYER_COUNT : round.attempts.length + 1;
}

export function points(round: Round): number {
  return round.solved ? LAYER_COUNT + 1 - round.attempts.length : 0;
}

export function applyGuess(round: Round, guess: string | null, result: GuessResult): Round {
  if (isOver(round)) return round;
  return { attempts: [...round.attempts, guess], solved: result.correct, answer: result.answer };
}

export function summarize(progress: Progress): { solved: number; points: number } {
  const rounds = Object.values(progress);
  return {
    solved: rounds.filter((round) => round.solved).length,
    points: rounds.reduce((total, round) => total + points(round), 0),
  };
}

function isAnswer(value: unknown): value is Answer {
  if (typeof value !== 'object' || value === null) return false;
  const { title, artist, year } = value as Partial<Answer>;
  return typeof title === 'string' && typeof artist === 'string' && typeof year === 'number';
}

function isRound(value: unknown): value is Round {
  if (typeof value !== 'object' || value === null) return false;
  const { attempts, solved, answer } = value as Partial<Round>;
  if (!Array.isArray(attempts) || attempts.length > LAYER_COUNT) return false;
  if (!attempts.every((attempt) => attempt === null || typeof attempt === 'string')) return false;
  if (answer === null) return solved === false && attempts.length < LAYER_COUNT;
  return typeof solved === 'boolean' && attempts.length > 0 && isAnswer(answer);
}

export function parseProgress(raw: string | null): Progress {
  if (!raw) return {};
  try {
    const stored: unknown = JSON.parse(raw);
    if (typeof stored !== 'object' || stored === null) return {};
    return Object.fromEntries(Object.entries(stored).filter(([, round]) => isRound(round)));
  } catch {
    return {};
  }
}
