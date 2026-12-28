import { levelsFor } from '../stage/cast';
import type { InstrumentKind } from '../stage/instruments';

const BANDS = 4;
const CROSSFADE_SECONDS = 0.04;

export class LayeredPlayer {
  private readonly context = new AudioContext();
  private readonly analyser = this.context.createAnalyser();
  private readonly gains: GainNode[] = [];
  private spectrum = new Uint8Array(0);
  private started = false;

  constructor() {
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.75;
    this.analyser.connect(this.context.destination);
    this.spectrum = new Uint8Array(this.analyser.frequencyBinCount);
  }

  async load(urls: string[], signal: AbortSignal, offsetSeconds = 0): Promise<void> {
    const buffers = await Promise.all(urls.map((url) => this.fetchBuffer(url, signal)));
    signal.throwIfAborted();
    const length = Math.min(...buffers.map((buffer) => buffer.duration));
    const offset = length > 0 && offsetSeconds > 0 ? offsetSeconds % length : 0;
    // Em algumas músicas só a última mixagem, a da voz, traz uma entrada a mais no começo.
    const leadIn = Math.max(0, buffers[buffers.length - 1].duration - buffers[buffers.length - 2].duration);
    const sources = buffers.map((buffer, index) => {
      const gain = this.context.createGain();
      gain.gain.value = 0;
      gain.connect(this.analyser);
      this.gains.push(gain);
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = index === buffers.length - 1 ? leadIn : 0;
      source.loopEnd = source.loopStart + length;
      source.connect(gain);
      return source;
    });
    await this.context.suspend();
    const startAt = this.context.currentTime;
    sources.forEach((source) => source.start(startAt, source.loopStart + offset));
    this.started = true;
  }

  seek(): void {
    // Sincronismo do multipista é aplicado no início do buffer em load().
  }

  select(layer: number): void {
    this.gains.forEach((gain, index) => {
      gain.gain.setTargetAtTime(index === layer - 1 ? 1 : 0, this.context.currentTime, CROSSFADE_SECONDS);
    });
  }

  async play(): Promise<void> {
    if (this.started) await this.context.resume();
  }

  pause(): Promise<void> {
    return this.context.suspend();
  }

  levels(instruments: InstrumentKind[]): number[] {
    this.analyser.getByteFrequencyData(this.spectrum);
    const usable = this.spectrum.length / 2;
    const bands = Array.from({ length: BANDS }, (_, band) => {
      const from = Math.floor(usable * (band / BANDS) ** 2);
      const to = Math.max(from + 1, Math.floor(usable * ((band + 1) / BANDS) ** 2));
      return this.spectrum.subarray(from, to).reduce((sum, value) => sum + value, 0) / (to - from) / 255;
    });
    return levelsFor(instruments, bands);
  }

  dispose(): void {
    if (this.context.state !== 'closed') void this.context.close();
  }

  private async fetchBuffer(url: string, signal: AbortSignal): Promise<AudioBuffer> {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`${url} respondeu ${response.status}`);
    return this.context.decodeAudioData(await response.arrayBuffer());
  }
}
