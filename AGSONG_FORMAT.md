# `.groove.json` song format

The Arpeggiator & Groove Studio uses a hybrid, versioned JSON format for local song files. Files use the `.groove.json` extension, although `.json` is accepted during import.

## Design

- The format is versioned JSON for reliable validation and migration.
- `notation.text` is an editable, human-readable text field.
- `notation.sections` is structured metadata generated from the text notation.
- For stored JSON, structured section data is authoritative; `notation.text` is the editable presentation and preview.
- Section labels use the required `A:` syntax, including a trailing colon.
- The text format is diff-friendly and line-oriented.
- Comments beginning with `#` are allowed in `notation.text`.
- Missing or ambiguous legacy data may be migrated with warnings.
- Audio is never stored in the file.

## Top-level fields

| Field | Type | Description |
|---|---|---|
| `format` | string | Always `ArpeggiatorGrooveStudio`. |
| `version` | integer | Format version. The current version is `1`. |
| `title` | string | User-facing song title. |
| `key` | string | Song key or tonalità, for example `C`, `G`, or `Fm`. |
| `meter` | `4/4` or `12/8` | Playback and drum meter. |
| `tempo` | number | Tempo in BPM. |
| `notation` | object | Human-readable text and structured measure metadata. |
| `progression` | string | Backward-compatible copy of the notation text. |
| `drums` | object | Drum enable state and complete track data. |
| `mixer` | object | Master volume, playback style, and display preferences. |

## Text notation syntax

Section labels are standalone lines ending in a colon:

```text
A:
| Cmaj7 | Am7 Dm7 G7 |
| Fmaj7 | Bm7b5 E7 |

B:
|: Am7 D7 | Gmaj7 :|

Verso:
| C | G | Am | F |
```

Comments begin with `#`:

```text
# This is a comment
A:
| C | G | Am | F |
```

Legacy pipe-separated notation remains supported. Repeat marks, multiple endings, and section labels can be represented in the text:

```text
A:
|: C | 1. G G7 | 2. F Dm :|
```

The parser recognizes:

- `|:` for repeat start
- `:|` for repeat end
- `1.` and `2.` for multiple endings
- `A:`, `B:`, `C:`, and custom labels such as `Verso:`
- `#` comment lines

## Recognized chord symbols

A chord root is a note letter `A`–`G`, optionally followed by an ASCII sharp (`#`) or flat (`b`), such as `F#`, `Bb`, or `Cb`. Chord-quality suffixes are case-insensitive. A slash bass can be added to any recognized quality, for example `C/E`, `Dm7/A`, or `F7b9/A`; it uses the same root-note spelling rules.

The parser recognizes these exact quality suffixes and aliases. Interval numbers are semitones above the root; they describe the notes included in the chord before any slash bass is added. Add the chosen suffix directly after any valid root. A slash bass may then be appended independently.

| Quality | Accepted suffixes | Intervals |
|---|---|---|
| Major triad | *(no suffix)*, `maj` | 0, 4, 7 |
| Minor triad | `m`, `min`, `-` | 0, 3, 7 |
| Power chord | `5` | 0, 7 |
| Major sixth | `6` | 0, 4, 7, 9 |
| Minor sixth | `m6`, `min6` | 0, 3, 7, 9 |
| Dominant seventh | `7`, `dom7` | 0, 4, 7, 10 |
| Major seventh | `maj7` | 0, 4, 7, 11 |
| Minor seventh | `m7`, `min7` | 0, 3, 7, 10 |
| Dominant ninth | `9` | 0, 4, 7, 10, 14 |
| Minor ninth | `m9` | 0, 3, 7, 10, 14 |
| Major ninth | `maj9` | 0, 4, 7, 11, 14 |
| Added ninth | `add9` | 0, 4, 7, 14 |
| Dominant flat ninth | `7b9`, `7♭9`, `dom7b9`, `dom7♭9` | 0, 4, 7, 10, 13 |
| Suspended second | `sus2` | 0, 2, 7 |
| Suspended fourth | `sus4` | 0, 5, 7 |
| Diminished seventh (legacy `dim` spelling) | `dim` | 0, 3, 6, 9 |
| Diminished triad | `°` | 0, 3, 6 |
| Diminished seventh | `dim7`, `°7` | 0, 3, 6, 9 |
| Half-diminished seventh | `m7b5`, `ø`, `ø7`, `semidim`, `half-diminished7`, `half diminished7` | 0, 3, 6, 10 |

The existing `dim` suffix intentionally retains its four-note diminished-seventh voicing for backward compatibility; use `°` when a three-note diminished triad is intended. Unrecognized quality suffixes currently fall back to a major triad, so use one of the listed spellings to avoid a silent change in chord meaning.

## Example voicings for C

The notes below show the same recognized qualities with a fixed C root. Octave placement is omitted.

| Quality | Accepted suffixes | Notes with root C |
|---|---|---|
| Major triad | *(no suffix)*, `maj` | C, E, G |
| Minor triad | `m`, `min`, `-` | C, E♭, G |
| Power chord | `5` | C, G |
| Major sixth | `6` | C, E, G, A |
| Minor sixth | `m6`, `min6` | C, E♭, G, A |
| Dominant seventh | `7`, `dom7` | C, E, G, B♭ |
| Major seventh | `maj7` | C, E, G, B |
| Minor seventh | `m7`, `min7` | C, E♭, G, B♭ |
| Dominant ninth | `9` | C, E, G, B♭, D |
| Minor ninth | `m9` | C, E♭, G, B♭, D |
| Major ninth | `maj9` | C, E, G, B, D |
| Added ninth | `add9` | C, E, G, D |
| Dominant flat ninth | `7b9`, `7♭9`, `dom7b9`, `dom7♭9` | C, E, G, B♭, D♭ |
| Suspended second | `sus2` | C, D, G |
| Suspended fourth | `sus4` | C, F, G |
| Diminished seventh (legacy `dim` spelling) | `dim` | C, E♭, G♭, A |
| Diminished triad | `°` | C, E♭, G♭ |
| Diminished seventh | `dim7`, `°7` | C, E♭, G♭, A |
| Half-diminished seventh | `m7b5`, `ø`, `ø7`, `semidim`, `half-diminished7`, `half diminished7` | C, E♭, G♭, B♭ |

## Example format

```json
{
  "format": "ArpeggiatorGrooveStudio",
  "version": 1,
  "title": "Autumn Leaves",
  "key": "G",
  "meter": "4/4",
  "tempo": 120,
  "notation": {
    "text": "A:\n| Cm7 F7 | Bbmaj7 Ebmaj7 | Am7b5 D7 | Gm6 |\n\nB:\n| Am7b5 D7 | Gm6 |",
    "sections": [
      {
        "chords": ["Cm7", "F7"],
        "sectionLabel": "A"
      }
    ]
  },
  "progression": "A:\n| Cm7 F7 | Bbmaj7 Ebmaj7 | Am7b5 D7 | Gm6 |\n\nB:\n| Am7b5 D7 | Gm6 |",
  "drums": {
    "enabled": true,
    "tracks": [
      {
        "id": "kick",
        "name": "Kick Drum",
        "steps": [true, false, false, false, true, false, false, false],
        "volume": 75
      }
    ]
  },
  "mixer": {
    "volume": 80,
    "playbackStyle": "block",
    "counterDisplayMode": "pie"
  }
}
```

The `notation.sections` example is abbreviated; exported files contain a structured entry for every parsed measure.

## Drum data

The `drums` section preserves:

- the drum enable state (`drums.enabled`);
- `drums.tracks`, the authoritative Standard groove steps and mixer state:
  - track ID;
  - track name;
  - every step, including inactive steps;
  - track volume and mute state;
  - optional per-track `effects` settings (`wet`, `dry`, `decaySeconds`, and `reverbPreset`); absent settings retain the original sound defaults;
- optional `drums.fill` (`fill4Pattern`, `fill8Pattern`, `fill16Pattern`) storing the selected Phase 5 fill template IDs (`0`–`7`);
- optional `drums.patterns` storing the three editable turnaround-bar fill slots (`fill4`, `fill8`, `fill16`). Each slot contains:
  - `enabled` (boolean);
  - `steps` (map of track ID → boolean array matching the song meter length: 16 in `4/4`, 12 in `12/8`).

On a 4-, 8-, or 16-bar boundary (precedence `16 → 8 → 4`), an enabled fill slot **replaces** the Standard groove for that final turnaround bar so individual tracks can drop out during a fill. Mixer levels, mute states, and effects always come from `drums.tracks`.

Steps use one boolean per drum grid position. A `4/4` song normally has 16 steps; a `12/8` song normally has 12 steps.

The app's built-in straight rock, hard rock, shuffle, and four-pulse presets are local step-grid data, not remotely fetched assets. Selecting a groove preset implies its meter (`4/4` or `12/8`) and applies immediately when the target slot is unedited; selecting a preset or fill template for an edited slot opens a modal confirmation dialog. Track mixer values, mute states, and effects are always preserved. Older files without `drums.patterns` migrate seamlessly by seeding fill slots from `drums.fill` when present; malformed optional entries produce warnings without rejecting the song.

## Validation and migration

- Invalid JSON is rejected with a readable error.
- A required `notation.text` or legacy `progression` field must contain the chord notation.
- Tempo values outside `40–240` BPM are clamped.
- Unknown meters fall back to `4/4`.
- Missing or malformed drum tracks produce warnings.
- Unknown future format versions produce a migration warning and are validated as best-effort data.
- The app restores the latest unsaved sessions from browser local storage.
- `mixer.counterDisplayMode` accepts `numbers` or `pie`; older files without it default to `pie`.

## Local file workflow

- **New song:** resets the title, key, tempo, meter, notation, and playback state.
- **Open:** uses the browser File System Access API when available, with a file input fallback.
- **Save:** uses the native save picker when available, with a `.groove.json` download fallback.
- **Recent sessions:** stores up to five browser-local recovery snapshots. It never stores audio.

## Structured section data

- `notation.sections` is authoritative when loading a file.
- `notation.text` is generated as a human-readable preview from `notation.sections` when saving.
- If the two representations conflict, loading uses `notation.sections` and reports a warning.
