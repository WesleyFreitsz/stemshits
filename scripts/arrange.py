# /// script
# requires-python = ">=3.12"
# dependencies = ["mido==1.3.3"]
# ///
import argparse
import base64
import io
import json
import re
import unicodedata
from bisect import bisect_left, bisect_right
from collections import defaultdict
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from pathlib import Path
from statistics import fmean, median
from typing import NamedTuple

import mido

ROOT = Path(__file__).resolve().parent.parent
SONG_LIST = ROOT / "scripts/songs.txt"
ANSWERS = ROOT / "src/server/songs.ts"
CATALOG = ROOT / "src/game/catalog.ts"
CLIPS = ROOT / "public/midi"
TIMBRES = ROOT / "public/timbres"

DRUM_CHANNEL = 9
KARAOKE_MELODY_CHANNEL = 3
BASS_PROGRAMS = range(32, 40)
FINGERED_BASS = 33
SOLO_PROGRAMS = {11, 12, 22, 52, 53, 54, 56, 64, 65, 66, 67, 68, *range(71, 83), 85}
FAMILIES = [
    (8, "Piano"),
    (16, "Marimba e sinos"),
    (24, "Órgão"),
    (26, "Violão"),
    (32, "Guitarra"),
    (40, "Baixo"),
    (52, "Cordas"),
    (56, "Coro"),
    (64, "Metais"),
    (80, "Sopros"),
    (104, "Sintetizador"),
    (112, "Violão"),
    (128, "Sintetizador"),
]
REVEALING_FAMILIES = {"Guitarra", "Violão", "Piano"}

VOICE_NAME = re.compile(r"(?i)melod|vocal|\bvoc|vox|voice|\bvoz|singer|sing\b|canto|\btema\b|lyric|karaoke|cantor")
BACKING_NAME = re.compile(r"(?i)back|bk|bg|harm|choir|coro|chorus|2nd|second")
LEAD_NAME = re.compile(r"(?i)\blead\b")

MIN_MELODY_POINTS = 2.6
MIN_KARAOKE_MELODY_POINTS = 1.6
MIN_SOLO_MELODY_POINTS = 1.3
MAX_USEFUL_MELODY_POINTS = 6
MIN_LAYER_COVERAGE = 0.45
MIN_MELODY_COVERAGE = 0.7
MIN_SECONDS, IDEAL_SECONDS, MAX_SECONDS = 11, 27, 34
MAX_BARS = 1500

SIMILAR_TIMBRES = {
    1: 0, 2: 4, 3: 0, 6: 7, 17: 18, 19: 18, 23: 21, 36: 34, 37: 34, 41: 40, 43: 42, 44: 48, 45: 46, 49: 48, 51: 50,
    60: 57, 64: 65, 67: 66, 69: 68, 84: 81, 86: 81, 87: 81, 91: 54, 110: 40,
    **dict.fromkeys([88, 90, 92, 93, 94, 95, 97, 99, 100, 101, 102, 103], 89),
}  # fmt: skip
SLOW_TIMBRES = {48, 49, 50, 51, 52, 53, 54, 88, 89, 91, 92, 93, 94, 95, 97, 99, 100, 101}
FIRST_EFFECT = 112
FIRST_NOISE = 119
SAXOPHONE, FLUTE, SAW_LEAD = 65, 73, 81
ELECTRONIC_KITS = {24, 25, 26}

MODULATION, VOLUME, PAN, EXPRESSION, SUSTAIN, REVERB, CHORUS = 1, 7, 10, 11, 64, 91, 93
DATA_ENTRY, DATA_ENTRY_LSB, RPN_LSB, RPN_MSB = 6, 38, 100, 101
PITCH_WHEEL = -1
DEFAULT_CONTROLS = {VOLUME: 100, PAN: 64, EXPRESSION: 127, SUSTAIN: 0, MODULATION: 0, REVERB: 40, CHORUS: 0}
EVENT_ORDER = ["set_tempo", "marker", "program_change", "control_change", "pitchwheel", "note_off", "note_on"]

type PartKey = tuple[int, int]
type TimedMessage = tuple[int, mido.Message | mido.MetaMessage]


class Note(NamedTuple):
    start: int
    length: int
    pitch: int
    velocity: int


@dataclass
class Part:
    names: set[str] = field(default_factory=set)
    notes: list[Note] = field(default_factory=list)


@dataclass
class Score:
    ticks_per_beat: int
    ticks_per_bar: int
    length: int
    tempos: dict[int, int]
    lyrics: list[int]
    parts: dict[PartKey, Part]
    events: list[tuple[int, mido.Message]]

    def __post_init__(self) -> None:
        self.clock: list[tuple[int, float, int]] = [(0, 0.0, self.tempos[0])]
        for tick, tempo in sorted(self.tempos.items())[1:]:
            self.clock.append((tick, self.seconds(tick), tempo))

    def seconds(self, tick: int) -> float:
        since, elapsed, tempo = self.clock[bisect_right(self.clock, tick, key=lambda change: change[0]) - 1]
        return elapsed + mido.tick2second(tick - since, self.ticks_per_beat, tempo)


class Layer(NamedTuple):
    name: str
    parts: dict[PartKey, list[Note]]


class Excerpt(NamedTuple):
    points: float
    start: int
    end: int


class Arrangement(NamedTuple):
    points: float
    source: Path
    score: Score
    layers: list[Layer]
    excerpt: Excerpt


@dataclass
class Gestures:
    controls: dict[int, int]
    bend: int = 0
    bend_range: int = 2
    moves: list[tuple[int, mido.Message]] = field(default_factory=list)


class Mix(NamedTuple):
    channels: list[int]
    velocity: int
    quietest: int
    loudest: int


MIXES = [
    Mix([9], 96, 88, 112),
    Mix([0], 92, 86, 108),
    Mix([1, 2, 3, 4], 78, 60, 92),
    Mix([5, 6, 7, 8], 80, 62, 96),
    Mix([10, 11, 12, 13], 104, 104, 122),
]
MELODY = len(MIXES) - 1


class Song(NamedTuple):
    pack: str
    title: str
    artist: str
    year: int


def read_score(path: Path) -> Score:
    midi = mido.MidiFile(path, clip=True)
    if midi.ticks_per_beat <= 0:
        raise ValueError("relógio sem batidas")
    tempos, meters, lyrics = {0: 500_000}, {}, set()
    events: list[tuple[int, str, mido.Message]] = []
    for track in midi.tracks:
        tick, track_name = 0, ""
        for message in track:
            tick += message.time
            if message.type == "track_name":
                track_name = track_name or message.name
            elif message.type == "set_tempo":
                tempos[tick] = message.tempo
            elif message.type == "time_signature":
                meters[tick] = message.numerator * 4 / message.denominator
            elif message.type in ("lyrics", "text"):
                if tick > 0 and message.text.strip() and not message.text.startswith("@"):
                    lyrics.add(tick)
            elif not message.is_meta and hasattr(message, "channel"):
                events.append((tick, track_name, message))
    events.sort(key=lambda event: (event[0], event[2].type == "note_on"))
    beats_per_bar = (meters[min(meters)] if meters else 4) or 4
    return Score(
        ticks_per_beat=midi.ticks_per_beat,
        ticks_per_bar=int(midi.ticks_per_beat * beats_per_bar),
        length=events[-1][0] if events else 0,
        tempos=tempos,
        lyrics=sorted(lyrics),
        parts=collect_parts(events),
        events=[(tick, message) for tick, _, message in events],
    )


def collect_parts(events: Iterable[tuple[int, str, mido.Message]]) -> dict[PartKey, Part]:
    parts: dict[PartKey, Part] = defaultdict(Part)
    programs: dict[int, int] = defaultdict(int)
    sounding: dict[tuple[int, int], tuple[int, int, int, str]] = {}
    for tick, track_name, message in events:
        channel = message.channel
        if message.type == "program_change":
            programs[channel] = message.program
        elif message.type == "note_on" and message.velocity > 0:
            sounding[channel, message.note] = (tick, message.velocity, programs[channel], track_name)
        elif message.type in ("note_on", "note_off") and (channel, message.note) in sounding:
            start, velocity, program, name = sounding.pop((channel, message.note))
            part = parts[channel, 0 if channel == DRUM_CHANNEL else program]
            part.notes.append(Note(start, max(1, tick - start), message.note, velocity))
            part.names.add(name)
    return dict(parts)


def one_at_a_time(notes: list[Note]) -> float:
    ordered = sorted(notes)
    overlaps = sum(after.start < before.start + before.length * 0.7 for before, after in zip(ordered, ordered[1:]))
    return 1 - overlaps / len(notes)


def share_near(ticks: list[int], targets: list[int], tolerance: float) -> float:
    def is_near(tick: int) -> bool:
        index = bisect_left(targets, tick - tolerance)
        return index < len(targets) and targets[index] <= tick + tolerance

    return sum(map(is_near, ticks)) / len(ticks)


def lyrics_match(lyrics: list[int], starts: list[int], tolerance: float) -> float:
    sung, voiced = share_near(lyrics, starts, tolerance), share_near(starts, lyrics, tolerance)
    return 2 * sung * voiced / (sung + voiced) if sung + voiced else 0


def melody_points(score: Score, key: PartKey) -> float:
    channel, program = key
    part = score.parts[key]
    names = " ".join(sorted(part.names))
    starts = sorted({note.start for note in part.notes})
    solo = one_at_a_time(part.notes)
    points = solo * 0.8 - abs(fmean(note.pitch for note in part.notes) - 68) / 14 * 0.6
    if VOICE_NAME.search(names):
        points += 1.4 if BACKING_NAME.search(names) else 3
    elif LEAD_NAME.search(names) and solo > 0.8:
        points += 1
    if len(score.lyrics) > 30:
        points += 4 * lyrics_match(score.lyrics, starts, score.ticks_per_beat / 6)
    if program in SOLO_PROGRAMS:
        points += 0.7
    if channel == KARAOKE_MELODY_CHANNEL and solo > 0.6 and len(part.notes) >= 60:
        points += 1.4
    if solo < 0.6:
        points -= 2
    if len(starts) * score.ticks_per_beat < score.length * 0.35:
        points -= 1
    return points


def find_melody(score: Score) -> tuple[float, PartKey] | None:
    rated = [
        (melody_points(score, key), key)
        for key, part in score.parts.items()
        if key[0] != DRUM_CHANNEL and key[1] not in BASS_PROGRAMS and len(part.notes) >= 30
    ]
    return max(rated, key=lambda candidate: candidate[0], default=None)


def is_reliable(points: float, melody: PartKey) -> bool:
    channel, program = melody
    return (
        points >= MIN_MELODY_POINTS
        or (channel == KARAOKE_MELODY_CHANNEL and points >= MIN_KARAOKE_MELODY_POINTS)
        or (program in SOLO_PROGRAMS and points >= MIN_SOLO_MELODY_POINTS)
    )


def note_count(layer: Layer) -> int:
    return sum(map(len, layer.parts.values()))


def find_bass(score: Score, melody: PartKey) -> list[PartKey]:
    pitched = {key: part.notes for key, part in score.parts.items() if key[0] != DRUM_CHANNEL and key != melody}
    bass = [key for key, notes in pitched.items() if key[1] in BASS_PROGRAMS and len(notes) > 30]
    if bass:
        return bass
    low = [
        (fmean(note.pitch for note in notes), key)
        for key, notes in pitched.items()
        if len(notes) > 60 and one_at_a_time(notes) > 0.8
    ]
    return [key for pitch, key in sorted(low)[:1] if pitch < 48]


def split_layers(score: Score, melody: PartKey) -> list[Layer] | None:
    notes = {key: part.notes for key, part in score.parts.items()}
    drums = [key for key in notes if key[0] == DRUM_CHANNEL and len(notes[key]) > 40]
    bass = find_bass(score, melody)
    voice = [key for key in notes if key[0] == melody[0]]
    accompaniment = split_accompaniment(
        {
            key: part
            for key, part in notes.items()
            if key[0] != DRUM_CHANNEL and key[1] not in BASS_PROGRAMS and key not in bass + voice and len(part) > 12
        }
    )
    if not drums or not bass or not accompaniment:
        return None
    return [
        Layer("Bateria", {key: notes[key] for key in drums}),
        Layer("Baixo", {key: notes[key] for key in bass}),
        *accompaniment,
        Layer("Melodia", {key: notes[key] for key in voice}),
    ]


def split_accompaniment(parts: dict[PartKey, list[Note]]) -> list[Layer]:
    families: dict[str, Layer] = {}
    for key, notes in parts.items():
        name = next(name for limit, name in FAMILIES if key[1] < limit)
        families.setdefault(name, Layer(name, {})).parts[key] = notes
    if len(families) == 1:
        return split_family(*families.values())
    ranked = sorted(families.values(), key=note_count, reverse=True)
    pair = ranked[:2]
    for layer in ranked[2:]:
        min(pair, key=note_count).parts.update(layer.parts)
    return sorted(pair, key=lambda layer: (layer.name in REVEALING_FAMILIES, note_count(layer)))


def split_family(family: Layer) -> list[Layer]:
    name, parts = family
    if len(parts) == 1:
        [(key, notes)] = parts.items()
        middle = median(note.pitch for note in notes)
        return [
            Layer(f"{name} grave", {key: [note for note in notes if note.pitch < middle]}),
            Layer(f"{name} agudo", {key: [note for note in notes if note.pitch >= middle]}),
        ]
    fullest = max(parts, key=lambda key: len(parts[key]))
    rest = {key: notes for key, notes in parts.items() if key != fullest}
    halves = sorted([Layer(name, {fullest: parts[fullest]}), Layer(name, rest)], key=note_count)
    return [Layer(f"{name} {number}", half.parts) for number, half in enumerate(halves, 1)]


def find_excerpt(score: Score, layers: list[Layer]) -> Excerpt | None:
    bar = score.ticks_per_bar
    total_bars = score.length // bar
    if total_bars > MAX_BARS:
        return None
    density = [[0] * (total_bars + 1) for _ in layers]
    for row, layer in zip(density, layers):
        for notes in layer.parts.values():
            for note in notes:
                row[note.start // bar] += 1

    def rate(first: int) -> tuple[Excerpt, list[float]] | None:
        begin = score.seconds(first * bar)
        bars = 4
        while bars < 24 and score.seconds((first + bars + 4) * bar) - begin <= IDEAL_SECONDS:
            bars += 4
        last = first + bars
        if last > total_bars + 1 or not MIN_SECONDS <= score.seconds(last * bar) - begin <= MAX_SECONDS:
            return None
        coverage = [sum(count > 0 for count in row[first:last]) / bars for row in density]
        melody = density[MELODY]
        points = (
            min(coverage) * 4 + sum(coverage) + coverage[MELODY] * 3 + min(sum(melody[first:last]) / bars, 8) * 0.18
        )
        points += 0.4 * (melody[first] > 0) + 0.15 * (first % 4 == 0)
        return Excerpt(points, first * bar, last * bar), coverage

    rated = filter(None, map(rate, range(max(1, total_bars - 3))))
    best = max(rated, key=lambda candidate: candidate[0].points, default=None)
    if not best or min(best[1]) < MIN_LAYER_COVERAGE or best[1][MELODY] < MIN_MELODY_COVERAGE:
        return None
    return best[0]


def arrange(source: Path) -> Arrangement | None:
    try:
        score = read_score(source)
    except Exception as error:
        print(f"  {source.name}: MIDI ilegível ({error or type(error).__name__})")
        return None
    melody = find_melody(score)
    if not melody or not is_reliable(*melody):
        return None
    layers = split_layers(score, melody[1])
    if not layers:
        return None
    excerpt = find_excerpt(score, layers)
    if not excerpt:
        return None
    points = excerpt.points + min(MAX_USEFUL_MELODY_POINTS, melody[0]) * 1.2
    return Arrangement(points, source, score, layers, excerpt)


def choose_best(sources: Iterable[Path]) -> Arrangement | None:
    return max(filter(None, map(arrange, sources)), key=lambda arrangement: arrangement.points, default=None)


def choose_timbre(program: int, layer: int, pitch: float) -> int:
    if layer == 1:
        program = SIMILAR_TIMBRES.get(program, program)
        return program if program in BASS_PROGRAMS else FINGERED_BASS
    if layer == MELODY and (program in SLOW_TIMBRES or program >= FIRST_EFFECT):
        return FLUTE if pitch >= 72 else SAXOPHONE
    if program >= FIRST_NOISE:
        return SAW_LEAD
    return SIMILAR_TIMBRES.get(program, program)


def choose_kit(score: Score, start: int) -> int:
    programs = [
        message.program
        for tick, message in score.events
        if message.type == "program_change"
        and message.channel == DRUM_CHANNEL
        and tick <= start + score.ticks_per_beat * 4
    ]
    return 25 if programs and programs[-1] in ELECTRONIC_KITS else 0


def write_track(events: list[TimedMessage], length: int) -> mido.MidiTrack:
    track = mido.MidiTrack()
    last = 0
    for tick, message in sorted(events, key=lambda event: (event[0], EVENT_ORDER.index(event[1].type))):
        track.append(message.copy(time=tick - last))
        last = tick
    track.append(mido.MetaMessage("end_of_track", time=length - last))
    return track


def write_tempo_track(score: Score, excerpt: Excerpt) -> mido.MidiTrack:
    length = excerpt.end - excerpt.start
    current = score.tempos[max(tick for tick in score.tempos if tick <= excerpt.start)]
    changes = {0: current} | {
        tick - excerpt.start: tempo for tick, tempo in score.tempos.items() if excerpt.start < tick < excerpt.end
    }
    loop = [(0, mido.MetaMessage("marker", text="loopStart")), (length, mido.MetaMessage("marker", text="loopEnd"))]
    return write_track(
        [*((tick, mido.MetaMessage("set_tempo", tempo=tempo)) for tick, tempo in changes.items()), *loop], length
    )


def read_gestures(score: Score, excerpt: Excerpt, source_channel: int) -> Gestures:
    gestures = Gestures(dict(DEFAULT_CONTROLS))
    selected = {RPN_MSB: 127, RPN_LSB: 127}
    last_move: dict[int, int] = {}
    for tick, message in score.events:
        if tick >= excerpt.end:
            break
        if message.channel != source_channel:
            continue
        if message.type == "pitchwheel":
            kind, spacing, essential = PITCH_WHEEL, score.ticks_per_beat // 32, message.pitch == 0
        elif message.type != "control_change":
            continue
        elif message.control in selected:
            selected[message.control] = message.value
            continue
        elif message.control == DATA_ENTRY and not any(selected.values()):
            gestures.bend_range = min(24, max(1, message.value))
            continue
        elif message.control in DEFAULT_CONTROLS:
            kind, spacing, essential = message.control, score.ticks_per_beat // 24, message.control == SUSTAIN
        else:
            continue
        if tick >= excerpt.start:
            if essential or kind not in last_move or tick - last_move[kind] >= spacing:
                gestures.moves.append((tick - excerpt.start, message))
                last_move[kind] = tick
        elif kind == PITCH_WHEEL:
            gestures.bend = message.pitch
        else:
            gestures.controls[kind] = message.value
    return gestures


def balance_volume(gestures: Gestures, mix: Mix) -> None:
    changes = [message for _, message in gestures.moves if message.is_cc(VOLUME)]
    peak = max(gestures.controls[VOLUME], *(message.value for message in changes), 1)
    scale = min(mix.loudest, max(mix.quietest, peak)) / peak
    gestures.controls[VOLUME] = round(gestures.controls[VOLUME] * scale)
    gestures.moves = [
        (tick, message.copy(value=round(message.value * scale)) if message.is_cc(VOLUME) else message)
        for tick, message in gestures.moves
    ]


def write_part_track(
    score: Score, excerpt: Excerpt, source_channel: int, notes: list[Note], channel: int, program: int, mix: Mix
) -> mido.MidiTrack:
    gestures = read_gestures(score, excerpt, source_channel)
    balance_volume(gestures, mix)
    controls = gestures.controls
    controls[REVERB] = min(70, controls[REVERB])
    if channel in MIXES[MELODY].channels:
        controls[EXPRESSION] = max(100, controls[EXPRESSION])
    bend_setup = [
        (RPN_MSB, 0),
        (RPN_LSB, 0),
        (DATA_ENTRY, gestures.bend_range),
        (DATA_ENTRY_LSB, 0),
        (RPN_MSB, 127),
        (RPN_LSB, 127),
    ]

    events: list[TimedMessage] = [
        (0, mido.Message("program_change", channel=channel, program=program)),
        *(
            (0, mido.Message("control_change", channel=channel, control=control, value=value))
            for control, value in [*bend_setup, *controls.items()]
        ),
        (0, mido.Message("pitchwheel", channel=channel, pitch=gestures.bend)),
        *((tick, message.copy(channel=channel)) for tick, message in gestures.moves),
    ]
    length = excerpt.end - excerpt.start
    gain = min(2.2, max(0.6, mix.velocity / fmean(note.velocity for note in notes)))
    for note in sorted(notes):
        on = note.start - excerpt.start
        off = max(on + 1, min(on + note.length, length - 1))
        velocity = max(1, min(127, round(note.velocity * gain)))
        events.append((on, mido.Message("note_on", channel=channel, note=note.pitch, velocity=velocity)))
        events.append((off, mido.Message("note_off", channel=channel, note=note.pitch, velocity=0)))
    return write_track(events, length)


def render(arrangement: Arrangement) -> tuple[bytes, list[str]]:
    score, excerpt = arrangement.score, arrangement.excerpt
    midi = mido.MidiFile(type=1, ticks_per_beat=score.ticks_per_beat)
    midi.tracks.append(write_tempo_track(score, excerpt))
    timbres: set[str] = set()
    for index, (layer, mix) in enumerate(zip(arrangement.layers, MIXES)):
        inside = {
            key: [note for note in notes if excerpt.start <= note.start < excerpt.end]
            for key, notes in layer.parts.items()
        }
        fullest = sorted((key for key in inside if inside[key]), key=lambda key: len(inside[key]), reverse=True)
        for channel, key in zip(mix.channels, fullest):
            notes = inside[key]
            if channel == DRUM_CHANNEL:
                program = choose_kit(score, excerpt.start)
                timbres.add(f"kit-{program}")
            else:
                program = choose_timbre(key[1], index, fmean(note.pitch for note in notes))
                timbres.add(f"som-{program}")
            midi.tracks.append(write_part_track(score, excerpt, key[0], notes, channel, program, mix))
    buffer = io.BytesIO()
    midi.save(file=buffer)
    return buffer.getvalue(), sorted(timbres)


def plain(text: str) -> str:
    letters = "".join(char for char in unicodedata.normalize("NFD", text.lower()) if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]+", " ", re.sub("['’]", "", letters)).strip()


def name_pieces(path: Path) -> set[str]:
    return {plain(re.sub(r"\.\d+$", "", piece)) for piece in re.split(" - |/", path.with_suffix("").as_posix())}


def matches(song: Song, pieces: set[str]) -> bool:
    titles = {plain(song.title), plain(re.sub(r"\(.*?\)", "", song.title))}
    return plain(song.artist) in pieces and not titles.isdisjoint(pieces)


def read_songs(text: str) -> Iterator[Song]:
    pack = ""
    for number, line in enumerate(text.splitlines(), 1):
        if line.startswith("#"):
            pack = line[1:].strip()
        elif line.strip():
            try:
                title, artist, year = (value.strip() for value in line.split("|"))
                yield Song(pack, title, artist, int(year))
            except ValueError:
                raise SystemExit(f"songs.txt, linha {number}: escreva Título | Artista | Ano.") from None


def quote(text: str) -> str:
    return "'" + text.replace("\\", "\\\\").replace("'", "\\'") + "'"


def append_answer(answers: str, song: Song, third: str, fourth: str) -> tuple[str, int]:
    pack = re.search(
        rf"^  arranged\({re.escape(quote(song.pack))}, .*?^(?=  \]\),$)", answers, re.MULTILINE | re.DOTALL
    )
    if not pack:
        raise SystemExit(f"O pacote {song.pack} não existe em {ANSWERS.name}.")
    entry = f"    [{quote(song.title)}, {quote(song.artist)}, {song.year}, {quote(third)}, {quote(fourth)}],\n"
    return answers[: pack.end()] + entry + answers[pack.end() :], pack[0].count("\n    [") + 1


def append_label(catalog: str, song: Song) -> str:
    header, *lines, footer = catalog.splitlines()
    line = f"  {quote(f'{song.title} · {song.artist}')},"
    if line not in lines:
        lines.append(line)
        lines.sort(key=lambda line: plain(line.replace("\\'", "'")))
    return "\n".join([header, *lines, footer, ""])


def add_song(song: Song, arrangement: Arrangement) -> tuple[int, list[str]]:
    midi, timbres = render(arrangement)
    answers, number = append_answer(
        ANSWERS.read_text(encoding="utf-8"), song, arrangement.layers[2].name, arrangement.layers[3].name
    )
    clip = CLIPS / song.pack / f"{number}.json"
    clip.parent.mkdir(exist_ok=True)
    clip.write_text(json.dumps({"timbres": timbres, "midi": base64.b64encode(midi).decode()}, separators=(",", ":")))
    CATALOG.write_text(append_label(CATALOG.read_text(encoding="utf-8"), song), encoding="utf-8", newline="\n")
    ANSWERS.write_text(answers, encoding="utf-8", newline="\n")
    return number, timbres


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Acrescenta ao jogo as músicas de scripts/songs.txt que ainda não estão nele."
    )
    parser.add_argument(
        "midis", type=Path, help="pasta com os arquivos, como Artista/Título.mid ou Artista - Título.mid"
    )
    folder: Path = parser.parse_args().midis
    if not folder.is_dir():
        parser.error(f"a pasta {folder} não existe")
    files = {
        path: name_pieces(path.relative_to(folder))
        for path in sorted(folder.rglob("*"))
        if path.suffix.lower() in {".mid", ".kar"}
    }

    needed: set[str] = set()
    for song in read_songs(SONG_LIST.read_text(encoding="utf-8")):
        if f"{quote(song.title)}, {quote(song.artist)}, " in ANSWERS.read_text(encoding="utf-8"):
            continue
        sources = [path for path, pieces in files.items() if matches(song, pieces)]
        if not sources:
            print(f"{song.title}: sem arquivo na pasta")
            continue
        arrangement = choose_best(sources)
        if not arrangement:
            print(
                f"{song.title}: nenhum dos {len(sources)} arquivos tem bateria, baixo, acompanhamento e melodia clara"
            )
            continue
        number, timbres = add_song(song, arrangement)
        needed.update(timbres)
        print(f"{song.title}: entrou como {song.pack}/{number}, de {arrangement.source.relative_to(folder)}")

    missing = sorted(name for name in needed if not (TIMBRES / f"{name}.sf3").exists())
    if missing:
        raise SystemExit(f"Faltam timbres. Rode: node scripts/timbres.mjs <fonte de som> {' '.join(missing)}")


if __name__ == "__main__":
    main()
