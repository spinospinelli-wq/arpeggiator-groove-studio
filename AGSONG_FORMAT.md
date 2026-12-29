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

## Example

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
    "counterDisplayMode": "numbers"
  }
}
```

The `notation.sections` example is abbreviated; exported files contain a structured entry for every parsed measure.

## Drum data

The `drums.tracks` array preserves:

- track ID;
- track name;
- every step, including inactive steps;
- track volume;
- the drum enable state.

Steps use one boolean per drum grid position. A `4/4` song normally has 16 steps; a `12/8` song normally has 12 steps.

## Validation and migration

- Invalid JSON is rejected with a readable error.
- A required `notation.text` or legacy `progression` field must contain the chord notation.
- Tempo values outside `40–240` BPM are clamped.
- Unknown meters fall back to `4/4`.
- Missing or malformed drum tracks produce warnings.
- Unknown future format versions produce a migration warning and are validated as best-effort data.
- The app restores the latest unsaved sessions from browser local storage.
- `mixer.counterDisplayMode` accepts `numbers` or `pie`; older files without it default to `numbers`.

## Local file workflow

- **New song:** resets the title, key, tempo, meter, notation, and playback state.
- **Open:** uses the browser File System Access API when available, with a file input fallback.
- **Save:** uses the native save picker when available, with a `.groove.json` download fallback.
- **Recent sessions:** stores up to five browser-local recovery snapshots. It never stores audio.

## Structured section data

- `notation.sections` is authoritative when loading a file.
- `notation.text` is generated as a human-readable preview from `notation.sections` when saving.
- If the two representations conflict, loading uses `notation.sections` and reports a warning.
