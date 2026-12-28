# /// script
# requires-python = ">=3.12"
# dependencies = ["mido==1.3.3"]
# ///
import io
from pathlib import Path
from tempfile import TemporaryDirectory

import mido
from arrange import Song, append_answer, append_label, arrange, find_melody, matches, name_pieces, read_score, render

BEAT = 480
BAR = 3 * BEAT
BARS = 40
WALTZ_TEMPO = 400_000


def track(name: str, channel: int, program: int, pitches: list[int], step: int) -> mido.MidiTrack:
    notes = mido.MidiTrack([mido.MetaMessage("track_name", name=name)])
    notes.append(mido.Message("program_change", channel=channel, program=program))
    for index in range(BARS * BAR // step):
        pitch = pitches[index % len(pitches)]
        notes.append(mido.Message("note_on", channel=channel, note=pitch, velocity=80))
        notes.append(mido.Message("note_off", channel=channel, note=pitch, time=step))
    return notes


def save_waltz(folder: str) -> Path:
    midi = mido.MidiFile(ticks_per_beat=BEAT)
    midi.tracks += [
        mido.MidiTrack(
            [
                mido.MetaMessage("set_tempo", tempo=WALTZ_TEMPO),
                mido.MetaMessage("time_signature", numerator=3, denominator=4),
            ]
        ),
        track("Bateria", 9, 0, [36, 42, 42], BEAT),
        track("Baixo", 1, 33, [36, 43], BEAT),
        track("Piano", 0, 0, [60, 64, 67, 72], BEAT // 2),
        track("Cordas", 2, 48, [55, 59], BAR),
        track("Voz", 4, 73, [67, 69, 71, 72], BEAT),
    ]
    path = Path(folder) / "waltz.mid"
    midi.save(path)
    return path


def test_picks_the_sung_track_over_the_busiest_one() -> None:
    with TemporaryDirectory() as folder:
        melody = find_melody(read_score(save_waltz(folder)))
    assert melody and melody[1] == (4, 73)


def test_cuts_whole_bars_at_the_original_tempo() -> None:
    with TemporaryDirectory() as folder:
        arrangement = arrange(save_waltz(folder))
    assert arrangement
    midi, timbres = render(arrangement)
    clip = mido.MidiFile(file=io.BytesIO(midi))
    length = sum(message.time for message in clip.tracks[0])
    assert length > 0 and length % BAR == 0
    assert 11 <= clip.length <= 34
    assert [message.tempo for message in clip.tracks[0] if message.type == "set_tempo"] == [WALTZ_TEMPO]
    channels = {message.channel for notes in clip.tracks for message in notes if message.type == "note_on"}
    assert channels == {9, 0, 1, 5, 10}
    assert timbres == ["kit-0", "som-0", "som-33", "som-48", "som-73"]


def test_new_song_goes_last_and_keeps_the_old_numbers() -> None:
    answers = "  arranged('pop', 'Pop', 4, [\n    ['A', 'B', 1990, 'Piano', 'Guitarra'],\n  ]),\n"
    updated, number = append_answer(answers, Song("pop", "Don't", "C", 2001), "Cordas", "Piano")
    assert number == 2
    assert updated == answers.replace("  ]),", "    ['Don\\'t', 'C', 2001, 'Cordas', 'Piano'],\n  ]),")


def test_new_label_enters_the_catalog_once_and_in_order() -> None:
    catalog = "export const catalog: readonly string[] = [\n  'Água · A',\n  'Casa · C',\n];\n"
    updated = append_label(catalog, Song("pop", "Bar", "B", 2001))
    assert updated == catalog.replace("  'Casa", "  'Bar · B',\n  'Casa")
    assert append_label(updated, Song("pop", "Bar", "B", 2001)) == updated


def test_file_and_folder_names_identify_the_song() -> None:
    song = Song("rock", "One", "AC/DC", 1990)
    assert matches(song, name_pieces(Path("AC_DC/One.2.mid")))
    assert matches(song, name_pieces(Path("ac dc - one/versao.mid")))
    assert not matches(song, name_pieces(Path("AC_DC/One Tree Hill.mid")))


if __name__ == "__main__":
    tests = [check for name, check in list(globals().items()) if name.startswith("test_")]
    for check in tests:
        check()
    print(f"{len(tests)} testes passaram")
