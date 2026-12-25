# Stemshits

Jogo de adivinhar música pelos instrumentos. São dez músicas sem nome. Cada uma começa só com a bateria. Errar ou pular libera o próximo instrumento, e cada instrumento a mais custa um ponto. Quem acerta só com a bateria leva cinco.

O progresso fica salvo no navegador. Não tem cadastro.

## Como a troca de instrumento não trava

A primeira versão usava um elemento `<audio>` por camada e, a cada troca, pausava um e tocava o outro. No celular a música parava até o próximo arquivo carregar.

Agora as cinco mixagens são decodificadas antes de tocar e começam juntas, no mesmo relógio do `AudioContext`. Só uma tem volume. Trocar de camada é um cruzamento de volume de poucos milissegundos, sem pausa e sem perder o compasso. Pausar suspende o contexto inteiro, então as camadas nunca saem de sincronia. O código está em `src/audio/layered-player.ts`.

## O palco

A banda é modelada em código com Three.js, sem arquivo de modelo 3D. `src/stage/instruments.ts` monta cada instrumento, `src/stage/scene.ts` cuida de cortina, refletores e confete, e `src/stage/cast.ts` liga o nome de cada camada ao instrumento que aparece.

Cada palpite errado acende um refletor. Enquanto a música toca, os instrumentos acesos respondem às frequências do áudio. As sombras só são recalculadas quando uma luz muda, e a cena para de desenhar quando sai da tela. Quem pede menos movimento no sistema vê o palco parado.

As imagens em `public/palcos` são retratos da mesma cena. Elas aparecem na grade e enquanto o 3D carrega.

## Onde fica a resposta

Os áudios têm nomes numéricos e o gabarito só existe no servidor. O navegador manda o palpite e recebe certo ou errado. A resposta vem quando a rodada termina.

O servidor não guarda estado, então quem chamar a função dizendo que está na quinta tentativa recebe a resposta. Para um jogo sem ranking, isso basta.

## Rodar

Precisa de Node 22.18 ou mais novo.

```bash
npm install
npm run dev
```

Abra http://localhost:3104.

`npm test` confere a pontuação, a busca, a leitura do progresso salvo e se toda música tem os cinco áudios.

## Áudio

Os trechos em `public/audio` são de gravações dos artistas citados no jogo e não fazem parte do que você pode reaproveitar deste repositório.
