import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { findSong, songs } from '../../../server/songs';
import { Game } from './game';

type Props = { params: Promise<{ number: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return songs.map((_, index) => ({ number: String(index + 1) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Música misteriosa ${(await params).number}` };
}

export default async function SongPage({ params }: Props) {
  const number = Number((await params).number);
  const song = findSong(number);
  if (!song) notFound();
  return <Game key={number} number={number} total={songs.length} layers={song.layers} />;
}
