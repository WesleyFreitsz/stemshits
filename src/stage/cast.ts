import type { InstrumentKind } from './instruments.ts';

export const gels = ['#c93b2b', '#4f8f3c', '#dd841f', '#2f6db5', '#d4578a', '#1f8f8a', '#e0ae2a', '#4254b0', '#8fa032', '#8a3f8f'];

const casting: [RegExp, InstrumentKind][] = [
  [/bateria/i, 'drums'],
  [/baixo/i, 'bass'],
  [/órgão/i, 'organ'],
  [/piano/i, 'piano'],
  [/sintetizador/i, 'synth'],
  [/guitarra|violão/i, 'guitar'],
  [/apoio/i, 'backing'],
];

const hearing: Record<InstrumentKind, number> = { drums: 0, bass: 0, piano: 1, organ: 1, guitar: 2, synth: 2, backing: 3, voice: 3 };

export const castOf = (layers: readonly string[]): InstrumentKind[] =>
  layers.map((name) => casting.find(([pattern]) => pattern.test(name))?.[1] ?? 'voice');

export const levelsFor = (instruments: InstrumentKind[], bands: number[]) => instruments.map((kind) => bands[hearing[kind]] ?? 0);
