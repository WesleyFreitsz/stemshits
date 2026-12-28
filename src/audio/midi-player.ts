import { Sequencer, WorkletSynthesizer } from 'spessasynth_lib';
import type { InstrumentKind } from '../stage/instruments';

interface SongFile {
  timbres: string[];
  midi: string;
}

const LAYER_CHANNELS = [[9], [0], [1, 2, 3, 4], [5, 6, 7, 8], [10, 11, 12, 13]];
const FADE = 0.88;

export class MidiPlayer {
  private readonly context = new AudioContext({ latencyHint: 'playback' });
  private readonly channels: number[][];
  private readonly hits = LAYER_CHANNELS.map(() => 0);
  private synth: WorkletSynthesizer | null = null;
  private sequencer: Sequencer | null = null;

  constructor(order: readonly number[]) {
    this.channels = order.map((part) => LAYER_CHANNELS[part]);
  }

  async load([url]: string[], signal: AbortSignal, offsetSeconds = 0): Promise<void> {
    const [song] = await Promise.all([
      this.fetchFile(url, signal).then((response) => response.json() as Promise<SongFile>),
      this.context.audioWorklet.addModule('/timbres/processor.js'),
    ]);
    const banks = await Promise.all(song.timbres.map((name) => this.fetchFile(`/timbres/${name}.sf3`, signal).then((response) => response.arrayBuffer())));
    signal.throwIfAborted();
    await this.context.suspend();

    const synth = new WorkletSynthesizer(this.context);
    const compressor = this.context.createDynamicsCompressor();
    synth.connect(compressor);
    compressor.connect(this.context.destination);
    for (const [index, bank] of banks.entries()) await synth.soundBankManager.addSoundBank(bank, song.timbres[index]);
    await synth.isReady;
    signal.throwIfAborted();
    synth.eventHandler.addEvent('noteOn', 'stage', ({ channel }) => {
      const layer = this.channels.findIndex((channels) => channels.includes(channel));
      if (layer >= 0) this.hits[layer] = 1;
    });
    this.synth = synth;

    const sequencer = new Sequencer(synth);
    sequencer.loadNewSongList([{ binary: Uint8Array.from(atob(song.midi), (letter) => letter.charCodeAt(0)).buffer }]);
    sequencer.loopCount = Infinity;
    sequencer.play();
    this.sequencer = sequencer;
    if (offsetSeconds > 0) this.seek(offsetSeconds);
  }

  seek(elapsedSeconds: number): void {
    const seq = this.sequencer;
    if (!seq || !Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return;
    if (seq.duration > 0) seq.currentTime = elapsedSeconds % seq.duration;
  }

  select(layer: number): void {
    this.channels.forEach((channels, index) => {
      for (const channel of channels) this.synth?.midiChannels[channel].setSystemParameter('isMuted', index >= layer);
    });
  }

  play(): Promise<void> {
    return this.context.resume();
  }

  pause(): Promise<void> {
    return this.context.suspend();
  }

  levels(instruments: InstrumentKind[]): number[] {
    return instruments.map((_, layer) => {
      this.hits[layer] *= FADE;
      return this.hits[layer];
    });
  }

  dispose(): void {
    this.synth?.destroy();
    if (this.context.state !== 'closed') void this.context.close();
  }

  private async fetchFile(url: string, signal: AbortSignal): Promise<Response> {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`${url} respondeu ${response.status}`);
    return response;
  }
}
