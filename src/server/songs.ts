import type { Answer } from '../game/progress.ts';

interface Song extends Answer {
  layers: [string, string, string, string, string];
}

export const songs: readonly Song[] = [
  { title: 'Every Breath You Take', artist: 'The Police', year: 1983, layers: ['Bateria', 'Baixo', 'Órgão e cordas', 'Guitarra', 'Voz'] },
  { title: 'Bad Guy', artist: 'Billie Eilish', year: 2019, layers: ['Bateria e estalos', 'Baixo', 'Vocal de apoio 1', 'Vocal de apoio 2', 'Voz'] },
  { title: 'Roar', artist: 'Katy Perry', year: 2013, layers: ['Bateria', 'Baixo', 'Sintetizador', 'Guitarra', 'Voz'] },
  { title: 'Sweet Home Alabama', artist: 'Lynyrd Skynyrd', year: 1974, layers: ['Bateria', 'Baixo', 'Piano', 'Guitarra', 'Voz'] },
  { title: 'Hotline Bling', artist: 'Drake', year: 2015, layers: ['Bateria', 'Baixo', 'Sintetizador', 'Órgão', 'Voz'] },
  { title: 'Blinding Lights', artist: 'The Weeknd', year: 2019, layers: ['Bateria', 'Sintetizador 1', 'Sintetizador 2', 'Sintetizador 3', 'Voz'] },
  { title: 'Party Rock Anthem', artist: 'LMFAO ft. Lauren Bennett, GoonRock', year: 2011, layers: ['Bateria eletrônica', 'Baixo', 'Sintetizador 1', 'Sintetizador 2', 'Voz'] },
  { title: 'Counting Stars', artist: 'OneRepublic', year: 2013, layers: ['Bateria e baixo', 'Piano', 'Violão e cordas', 'Sintetizador', 'Voz'] },
  { title: 'Moves Like Jagger', artist: 'Maroon 5 ft. Christina Aguilera', year: 2010, layers: ['Bateria', 'Baixo', 'Sintetizador', 'Guitarra e assobio', 'Voz'] },
  { title: 'Born This Way', artist: 'Lady Gaga', year: 2011, layers: ['Bateria e baixo', 'Sintetizador', 'Guitarra', 'Vocal de apoio', 'Voz'] },
];

export function findSong(number: number): Song | undefined {
  return Number.isInteger(number) ? songs[number - 1] : undefined;
}

export const labelOf = (song: Answer) => `${song.title} · ${song.artist}`;
