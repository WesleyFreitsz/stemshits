import type { Metadata } from 'next';
import { dailySong } from '../../server/daily';
import { Game } from '../[pack]/[number]/game';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Música do dia · stemshits',
};

export default function DailyPage() {
  const today = dailySong();
  return (
    <Game
      key={`diaria-${today.dateKey}`}
      pack={{ slug: today.pack.slug, name: today.pack.name, set: today.pack.set }}
      number={today.number}
      total={today.pack.songs.length}
      layers={today.layers}
      order={today.order}
      sources={today.sources}
      daily={{ dateKey: today.dateKey, dateLabel: today.dateLabel }}
    />
  );
}
