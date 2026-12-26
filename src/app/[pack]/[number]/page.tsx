import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LAYER_COUNT } from '../../../game/progress';
import { findSong, packs } from '../../../server/songs';
import { Game } from './game';

type Props = { params: Promise<{ pack: string; number: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return packs.flatMap(({ slug, songs }) => songs.map((_, index) => ({ pack: slug, number: String(index + 1) })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { pack, number } = await params;
  const found = findSong(pack, Number(number));
  return { title: found ? `Música misteriosa ${number}, pacote ${found.pack.name}` : 'Página não encontrada' };
}

export default async function SongPage({ params }: Props) {
  const { pack: slug, number: text } = await params;
  const number = Number(text);
  const found = findSong(slug, number);
  if (!found) notFound();
  const { pack, song } = found;
  const sources =
    pack.set === 'multipista'
      ? Array.from({ length: LAYER_COUNT }, (_, layer) => `/audio/${number}/${layer + 1}.mp3`)
      : [`/midi/${slug}/${number}.json`];
  return (
    <Game
      key={`${slug}/${number}`}
      pack={{ slug, name: pack.name, set: pack.set }}
      number={number}
      total={pack.songs.length}
      layers={song.layers}
      order={song.order}
      sources={sources}
    />
  );
}
