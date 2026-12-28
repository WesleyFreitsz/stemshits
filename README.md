# Stemshits

Jogo de adivinhar música pelos instrumentos. São 383 músicas sem nome, em 13 pacotes: pop, rock, brasileiras, sertanejo, anos 80 e por aí vai. Cada uma começa só com a bateria. Errar ou pular libera o próximo instrumento, e cada instrumento a mais custa um ponto. Quem acerta só com a bateria leva cinco.

O progresso fica salvo no navegador. Não tem cadastro.

## Modo online

O modo online permite criar uma sala com convite, escolher o pacote e a quantidade de músicas por votação, e disputar pontos faixa a faixa com áudio real e autocomplete. Cada jogador personaliza nome e bonequinho 3D com cabelo, chapéu/fone de estúdio, óculos, barba e acessório.

Em desenvolvimento local, as salas ficam em memória automaticamente (sem precisar configurar banco). Em deploy com múltiplas instâncias, configure Redis REST da Upstash:

```env
UPSTASH_REDIS_REST_URL=https://...
UPSTASH_REDIS_REST_TOKEN=...
```

Salas expiram depois de oito horas.

Projeto de portfólio, sem fins comerciais.

## De onde vem o som

A primeira tentativa foi separar os instrumentos de uma gravação pronta. Não presta: a voz e a guitarra vazam na bateria e entregam a resposta.

A solução foi usar MIDI, em que cada instrumento já vem na própria trilha. O script `scripts/arrange.py` lê uma pasta com milhares de arquivos e, para cada música, escolhe o melhor: precisa ter bateria, baixo, acompanhamento e melodia. A melodia é achada pelo nome da trilha, pelo canal 4 (convenção de karaokê) ou casando o tempo das letras com o das notas. Depois o script recorta o trecho mais cheio, sempre em compassos inteiros, para o loop não tropeçar.

No navegador, um sintetizador em AudioWorklet toca o trecho. Os timbres são arquivos separados, um por instrumento, então cada música baixa só os que usa. O código está em `src/audio/midi-player.ts`.

O pacote Multipista é diferente: usa gravações com as camadas já separadas. Cinco mixagens começam juntas, no mesmo relógio do `AudioContext`, e só uma tem volume. Trocar de instrumento é um cruzamento de volume, sem pausa. O código está em `src/audio/layered-player.ts`.

## O palco

A banda é modelada em código com Three.js, sem arquivo de modelo 3D. `src/stage/instruments.ts` monta cada instrumento, `src/stage/scene.ts` cuida de cortina, refletores e confete, e `src/stage/cast.ts` liga o nome de cada camada ao instrumento que aparece.

Cada palpite errado acende um refletor. Enquanto a música toca, cada instrumento aceso se mexe quando toca a própria nota. As sombras só são recalculadas quando uma luz muda, e a cena para de desenhar quando sai da tela. Quem pede menos movimento no sistema vê o palco parado.

As imagens em `public/palcos` são retratos da mesma cena. Elas aparecem na grade e quando o navegador não consegue abrir o 3D.

## Onde fica a resposta

Os arquivos de som têm nomes numéricos e o gabarito só existe no servidor. O navegador manda o palpite e recebe certo ou errado. A resposta vem quando a rodada termina.

O servidor não guarda estado, então quem chamar a função dizendo que está na quinta tentativa recebe a resposta. Para um jogo sem ranking, isso basta.

## Rodar

Precisa de Node 22.18 ou mais novo.

```bash
npm install
npm run dev
```

Abra http://localhost:3104.

`npm test` confere a pontuação, a busca, a leitura do progresso salvo e se toda música tem o seu som.

## Acrescentar músicas

Precisa de [uv](https://docs.astral.sh/uv/).

1. Escreva a música no pacote dela em `scripts/songs.txt`, no formato `Título | Artista | Ano`.
2. Junte os MIDIs numa pasta, com o artista e o título da lista no nome: `Artista/Título.mid` ou `Artista - Título.mid`. Se houver várias versões, o script fica com a melhor.
3. Rode `uv run scripts/arrange.py <pasta>` e depois `npm test`.

O script só acrescenta o que falta, sempre no fim do pacote, porque o progresso salvo de cada jogador usa o número da música. Se a música pedir um timbre que não está em `public/timbres`, ele mostra o comando de `scripts/timbres.mjs` que recorta esse timbre da fonte MuseScore General.

`uv run scripts/test_arrange.py` confere a escolha da melodia e o recorte.

## Créditos

- MIDIs internacionais: [Lakh MIDI Dataset](https://colinraffel.com/projects/lmd/), de Colin Raffel, licença CC BY 4.0. Os trechos foram recortados e remixados.
- MIDIs brasileiros: acervo de [Beatriz Kauffmann](https://www.beakauffmann.com/), dedicado à memória da música popular brasileira.
- Timbres: MuseScore General, licença MIT, em `public/timbres/LICENCA.md`.
- Sintetizador: [SpessaSynth](https://github.com/spessasus/spessasynth_lib), licença Apache 2.0.

As composições e as gravações pertencem aos seus autores e não fazem parte do que você pode reaproveitar deste repositório. Se uma obra é sua e você quer que ela saia, abra uma issue.
