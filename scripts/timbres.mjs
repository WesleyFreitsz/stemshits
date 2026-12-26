import { readFileSync, writeFileSync } from 'node:fs';
import { BasicSoundBank, GeneratorTypes, SoundBankLoader } from 'spessasynth_core';

const OUTPUT = new URL('../public/timbres/', import.meta.url);
const PIANO = 'som-0';
const PIANO_VELOCITY = 88;
const ANY = { min: 0, max: 127 };

const nameOf = (preset) => `${preset.isGMGSDrum ? 'kit' : 'som'}-${preset.program}`;
const isMain = (preset) => preset.isGMGSDrum || (!preset.bankMSB && !preset.bankLSB);

function extract(preset, name) {
  const bank = new BasicSoundBank();
  bank.soundBankInfo.name = name;
  bank.clonePreset(preset);
  return bank;
}

function slimPiano(bank) {
  const [preset] = bank.presets;
  const seen = new Set();
  for (const zone of [...preset.zones]) {
    const { velRange, instrument } = zone;
    const isOtherVelocity = velRange.min > PIANO_VELOCITY || (velRange.max >= 0 && velRange.max < PIANO_VELOCITY);
    if (isOtherVelocity || seen.has(instrument.name)) {
      preset.zones.splice(preset.zones.indexOf(zone), 1);
      continue;
    }
    seen.add(instrument.name);
    zone.velRange = { ...ANY };
    zone.keyRange = { ...ANY };
    halveSamples(instrument);
  }
  for (const { zones } of bank.instruments) for (const { sample } of zones) sample.linkedSample = undefined;
  return extract(preset, 'Piano');
}

function halveSamples(instrument) {
  const left = instrument.zones.filter(({ sample }) => !sample.name.endsWith('(R)')).sort((a, b) => a.keyRange.min - b.keyRange.min);
  const ranges = left.map(({ keyRange }) => ({ ...keyRange }));
  const kept = left.filter((_, index) => index % 2 === 0);
  let min = ranges[0].min;
  kept.forEach((zone, index) => {
    const dropped = ranges[index * 2 + 1];
    const max = index === kept.length - 1 ? ranges.at(-1).max : dropped.min + Math.floor((dropped.max - dropped.min) / 2);
    zone.keyRange = { min, max };
    zone.velRange = { ...ANY };
    zone.setGenerator(GeneratorTypes.pan, 0);
    min = max + 1;
  });
  instrument.zones.splice(0, instrument.zones.length, ...kept);
}

const [source, ...names] = process.argv.slice(2);
if (!source || !names.length) {
  console.error('Uso: node scripts/timbres.mjs <fonte.sf2 ou .sf3> som-41 kit-0 ...');
  process.exit(1);
}

await BasicSoundBank.ready;
const { buffer, byteOffset, byteLength } = readFileSync(source);
const font = SoundBankLoader.fromArrayBuffer(buffer.slice(byteOffset, byteOffset + byteLength));

for (const name of names) {
  const preset = font.presets.find((candidate) => isMain(candidate) && nameOf(candidate) === name);
  if (!preset) {
    console.error(`${name} não existe nessa fonte.`);
    process.exitCode = 1;
    continue;
  }
  const single = extract(preset, preset.name);
  const bytes = Buffer.from((name === PIANO ? slimPiano(single) : single).writeSF3());
  writeFileSync(new URL(`${name}.sf3`, OUTPUT), bytes);
  console.log(`${name}.sf3: ${preset.name}, ${Math.round(bytes.length / 1024)} KB`);
}
