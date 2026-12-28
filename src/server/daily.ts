import { LAYER_COUNT } from '../game/progress.ts';
import { packs, type Pack } from './songs.ts';

function hashDate(seed: string): number {
  let hash = 2166136261;
  for (const letter of seed) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619) >>> 0;
  return hash;
}

export function dailyDateKey(now = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

export function formatDailyDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-');
  if (!year || !month || !day) return dateKey;
  return `${day}/${month}/${year}`;
}

export function dailySong(dateKey = dailyDateKey()): {
  dateKey: string;
  dateLabel: string;
  pack: Pack;
  number: number;
  layers: readonly string[];
  order: readonly number[];
  sources: readonly string[];
} {
  const pool = packs.flatMap((pack) =>
    pack.set === 'multipista'
      ? []
      : pack.songs.map((song, idx) => ({ pack, song, number: idx + 1 })),
  );
  const pick = pool[hashDate(`stemshits-daily-${dateKey}`) % pool.length];
  const sources =
    pick.pack.set === 'multipista'
      ? Array.from({ length: LAYER_COUNT }, (_, layer) => `/audio/${pick.number}/${layer + 1}.mp3`)
      : [`/midi/${pick.pack.slug}/${pick.number}.json`];
  return {
    dateKey,
    dateLabel: formatDailyDate(dateKey),
    pack: pick.pack,
    number: pick.number,
    layers: pick.song.layers,
    order: pick.song.order,
    sources,
  };
}
