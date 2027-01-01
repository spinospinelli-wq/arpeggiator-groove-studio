# Progressive implementation prompt

Implement the following features in `arpeggiator-groove-studio` one phase at a time. Do not implement several unrelated phases in a single change. Preserve all existing behavior, the real-time chord/arpeggio playback, the drum machine, presets, and 4/4 and 12/8 meter support.

After completing each phase:
- explain what changed;
- list changed files;
- add or update automated tests;
- run the relevant tests and production build;
- ask for confirmation and request manual testing of the completed work;
- stop and wait for your confirmation before implementing or reporting the next phase.

Use the Angular 22 architecture already present in the workspace. Prefer explicit TypeScript data models and pure helper functions for parsing, notation, and musical calculations. Keep UI components responsive and usable on a smartphone.

## Implementation status

| Phase | Status | Evidence |
|---|---|---|
| 1 — Separate views and navigation | **Implemented** — route/page components and templates (`6151bd6`) |
| 2 — Foundation and chord extension support | **Implemented** — chord dictionary, slash chords, tests (`c10fa83`) |
| 3 — Notation and song structure | **Implemented** — repeats, sections, endings, and repeat regression fix (`9ec6df4`, `72004ad`) |
| 4 — File-based song storage | **Implemented** after format negotiation — `.groove.json`, save/load/recovery, fixtures (`6748d14`) |
| 5 — Drum instruments and musician-oriented fills | **Implemented** — crash, cowbell, brush snare, fills, 12/8 (`a5bfb92`) |
| 6 — Harmony analysis and alternate voicing | **Implemented** — key analysis, Roman numerals, voicing fixes (`bf9d5f2`, `e56fd30`, `12c9615`) |
| 7 — Standalone browser and smartphone support | **Not implemented** — no PWA manifest, service worker, icons, or deployment config yet |
| 8 — iReal compatibility | **Not implemented** — no iReal parser/exporter yet |
| 9 — Metronome training | **Not implemented** — no practice/tempo-change mode yet |
| 10 — Drum groove presets | **Implemented** — presets, editable fill slots, effects, `PHASE_10_IMPLEMENTATION_STATE.md` (`aad4a08`) |
| 11 — Bass-clef chord voicing notation | **Not implemented** |
| 12 — Canzone tab revision | **Not implemented** |

## Phase 1 — Separate views and navigation

Split the monolithic UI into separate Angular route/page components and templates:
- `Song` / progression and notation editor;
- `Harmony` / key and voicing settings;
- `Groove` / drum sequencer and mixer;
- `Library` / load, save, iReal import/export;
- `Settings` / tempo, meter, playback, and PWA controls.

Each view should have its own HTML template file and a focused component. This phase is the first implementation step because route-based separation simplifies every later feature.

Shared data must live in services or signals with clear ownership. Remove duplicate parsing and playback logic. Add route tests and regression tests proving the phase does not break playback, file handling, or drum sequencing.

If the app remains offline, ensure every route works after a static production build and has a valid fallback route.

## Phase 2 — Foundation and chord extension support

Expand chord parsing and the chord dictionary to support:
- sixth chords: `6`, `m6`, `min6`;
- diminished chords: `dim`, `°`, `dim7`, `°7`;
- half-diminished: `m7b5`, `ø`, `ø7`; invent a clearer code, such as `semidim`;
- ninth chords: `9`, `m9`, `maj9`, `add9`;
- slash chords, for example `C/E`, `Dm/A`, `G7/B`, with or without additional chord qualities;
- existing major, minor, seventh, sus, and flat-ninth chords.

Represent slash chords separately from their quality so the bass note can be computed independently. Add unit tests for parsing, transposition if applicable, voicing, and both common ASCII and Unicode spellings.

## Phase 3 — Notation and song structure

Introduce a song structure model that supports measures, sections, repeats, labels, and multiple endings:
- measure-based data;
- repeat signs (`ritornello` / repeat barlines); a good choice would be `|:` and `:|`;
- repeat with multiple endings: `1.` and `2.`;
- section labels: `A`, `B`, `C`, and custom labels; these labels must be shown in small type in the upper left corner of the first cell, just like 1. and 2. for multiple endings
- an optional section label shown above the relevant measures.

## Phase 4 — File-based song storage

Before implementing this phase, stop and negotiate the format and workflow with the developer. The final design must explicitly choose and document whether saved songs use:
- human-readable text notation;
- versioned JSON;
- a text-oriented chord-sheet format;
- or a hybrid format.

Confirm requirements for direct editing in a text editor, including syntax simplicity, comments, line-oriented structure, diff friendliness, backward compatibility, and migration behavior. Do not silently choose a format or begin implementation until that agreement is reached.

Once negotiated, implement controls for:
- new song;
- open/load from a local file;
- save/export a local file;
- browser-native validation and error reporting;
- recent-session recovery in browser storage.

The format must include title, key/tonality, meter, tempo, chord progression, section notation, drum tracks, drum steps, and mixer volumes. Include sample song fixtures and import/export tests. Never persist audio or state unexpectedly outside the browser's local storage.

## Phase 5 — Drum instruments and musician-oriented fills

Extend the drum mixer with:
- crash cymbal;
- cowbell;
- brushes on snare.

Add audio synthesis or assets appropriate to each instrument, with volume and mute behavior integrated into the existing mixer. Preserve the current drum track model and add a migration default for older sessions.

Add deterministic turnaround fills at the end of 4-, 8-, or 16-bar sections:
- fill only on the final bar of the group unless disabled;
- make a single fill event model shared by playback and the grid preview;
- support 4/4 and 12/8-aware patterns;
- provide intensity and instrument/style options;
- allow user enable/disable and preview.

Add tests for boundary detection, fill timing, and 12/8 step indexing.

## Phase 6 — Harmony analysis and alternate voicing

Add a tonality/key setting for the song with major and minor keys.

For every recognized chord, calculate and display:
- Roman-numeral grade for diatonic chords, for example `I`, `ii`, `V7`, `vii°`;
- secondary dominant notation such as `V/ii` and `V/vi`;
- slash-bass notation in standard music notation;
- relative and accidentals in a clear, concise way.

For bass voicing, add an option to omit the root of the chord and use the best available voicing:
- bass should use the slash-bass note when present;
- otherwise use the harmonic root or tonic according to song tonality;
- upper voices should omit the duplicated root where the option is enabled;
- preserve existing voicing behavior as the default until the user enables the new mode.

Display grade and chord name together without cluttering the playback cards. Add tests for key calculations, secondary dominants, enharmonic spellings, and root omission.

## Phase 7 — Standalone browser and smartphone support

Make the application directly usable from a static build without running the Angular project:
- add PWA metadata, manifest, icons, service worker/cache strategy, and install instructions;
- support offline loading of a previously opened app;
- make all primary controls large enough for touch;
- verify portrait and landscape layouts on small phones;
- provide safe-area and orientation handling;
- avoid horizontal page overflow in the notation and drum views;
- ensure browsers expose the local-file load/save controls correctly.

Add a production static deployment configuration and instructions for serving `dist` over HTTPS. Do not introduce a server dependency for core features.

## Phase 8 — iReal compatibility

Add support for iReal-compatible songs:
- first implement a read-only iReal import parser for the iReal URL/text format commonly used for playlists and songs;
- preserve title, composer/author when available, key, meter, tempo, sections, chord symbols, repeat bars, and alternate endings;
- normalize unsupported or ambiguous chord symbols into an editable representation instead of silently dropping them;
- show an import preview and a warning list before loading the song;
- add iReal export for the app's supported subset of notation;
- document unsupported constructs and data-loss limitations.

Because iReal formats are not fully standardized, isolate parsing/export code in dedicated pure TypeScript modules and test it with several fixtures. Do not contact external services or require an API key.

## phase 9 — Metronome training

Add practice modes that help musicians develop tempo independence:
- **Automatic tempo changes:** gradually increase or decrease the BPM during playback by a configurable amount and interval (for example, change by a selected number of BPM every selected number of bars). Allow a target BPM, direction, and optional limit; keep the tempo change deterministic and visible.
- **Silent/visual practice:** mute the metronome click and/or its visual beat indicator for a configurable number of bars, then restore them for a configurable number of bars. Allow the user to choose whether sound, display, or both are muted, and keep the underlying song and drum playback behavior explicit.
- Provide clear start/stop controls, current tempo and practice-state feedback, and sensible validation for bar counts and BPM limits. Do not change the song's saved base tempo unexpectedly.
- Respect the selected meter, including 4/4 and 12/8, and keep all audio initialization behind an explicit user action when required by browser policies.
- Add deterministic tests for tempo-step boundaries, BPM limits, silent/visible bar intervals, and transitions when playback stops or restarts.

## phase 10 — Drum groove presets

Add a selectable library of ready-to-use drum patterns, including styles such as shuffle, hard rock, straight rock, and four-on-the-floor:
- Store presets as explicit pattern data using the existing drum track and step model; avoid embedding preset-specific playback logic.
- Let users preview and apply a preset, then edit it in the existing sequencer. Applying a preset must not silently overwrite a user's custom groove; provide a clear replace/keep choice or equivalent safe behavior.
- Support the existing 4/4 and 12/8 meters, with clear handling for patterns that need adaptation to the selected meter.
- Preserve existing mixer volumes and mute settings unless the user explicitly chooses to load preset mix settings. Keep user-created grooves usable alongside built-in presets.
- Add tests for preset pattern data, meter compatibility/adaptation, preview behavior, and preservation of custom steps and mixer settings.
- Provide four editable, distinct patterns — standard groove, 4-bar fill, 8-bar fill, and 16-bar fill — with a shared step grid and pattern-specific preview/apply controls.
- provide per-instrument reverb and decay controls for the drum instruments, including independent wet/dry mix, decay/release length, and optional reverb presets; preserve the existing mixer defaults until explicitly changed.  Add these setting to the save and load format.

## phase 11 — Bass-clef chord voicing notation

Add an optional musical staff visualization for the current chord using standard bass-clef notation:
- render the resolved voicing as notes on a bass clef, while retaining the note-name synopsis;
- show the slash-bass note and upper chord tones with their correct relative octaves;
- support accidentals, clef staff lines, and a compact smartphone layout;
- keep the text/name display available as an accessible fallback;
- use no heavy notation library unless it is necessary and justified; pure SVG rendering is preferred;
- add tests for pitch-to-staff-position mapping, octave spelling, accidentals, and slash-bass notes.

## phase 12 — Canzone tab revision

Revisit the `Canzone` view as a complete musician-oriented song workspace:
- redesign the progression and measure layout for faster editing on desktop and smartphones;
- present section labels, repeats, first/second endings, and measure numbers clearly;
- improve large-song navigation, measure selection, and visual playback following;
- make chord editing, transposition, measure insertion/deletion, and section changes explicit and undoable;
- reconcile the text notation editor and structured notation representation with a clear source-of-truth workflow;
- improve empty, invalid, repeat-expansion, and large-progression states;
- preserve existing playback, metering, drum, and saved-song behavior;
- add route, parsing, editing, accessibility, and responsive viewport regression tests.

## phase 13 - Count-in

Add a two-measure count-in with ticks when the play button is pressed, before the song actually starts.

## Known bugs
1. when playing a song in the tab Canzone, if the current bar is below the window viewport, the viewport scrolls correctly. But when the song wraps around the end, the viewport does not move.

   - Covered by `e2e/canzone-wrap.spec.ts` (Playwright, 412×924 viewport); the test fails when the scroll uses `block: 'nearest'` and passes with the fixed `block: 'start'` targeting.

- Fixed: the original repeat-support bug (repeat notation and playback expansion, including multiple endings) was corrected in `72004ad`, with regression coverage in `src/app/app.spec.ts`.

2. The `-` for minor chord is currently not supported.  For instance it should be, `G-7` == `Gmin7` == `G Bb D F` ; this is quite different from `Gmaj7` == `G B D F#`

3. Future fix (not implemented): when following playback, the top of the viewport should align with the top of the measure cell, not with the active chord text. The current fix avoids covering the cell with the sticky header/nav, but exact cell alignment is deferred — better is the enemy of good.


## Decisions
- In the Canzone notation editor, focusing the edit area must not copy or otherwise alter the system clipboard. Provide an explicit copy icon/button positioned outside the edit area on the top-right corner; copy the notation only when the user activates it.
- Prefer 8 measure cells per row on wide layouts and 4 measure cells per row on narrower layouts; use rectangular cards rather than forcing square dimensions;
- Phase 10 (implemented — see `PHASE_10_IMPLEMENTATION_STATE.md`):
  - The 4/8/16-bar editable fill slots edit only the final turnaround bar and **replace** the standard groove on boundary bars (`16 → 8 → 4` precedence). During playback, starting play immediately selects `standard`, and boundary fill bars display the sounding fill grid instead of the standard groove.
  - Saved songs store optional `drums.patterns` (`fill4`, `fill8`, `fill16` step maps + `enabled`) while keeping `drums.tracks` as the authoritative standard groove and mixer/effects source of truth.
  - `p.eyebrow` labels are removed across all tabs, and `slot-summary` and groove/fill preview buttons/logic are removed to save space.
  - Groove presets live inside the expanded `div.meter-switch` bar (with descriptions inside the `<select>`), imply the selected meter, constrain fill template names to that meter (no `/` pairs), and apply immediately unless the target slot has been edited—in which case a modal confirmation dialog protects edits.
  - Each `div.drum-row` first `<span>` displays name, volume %, and `Attivo`/`Muto`, and toggles an inline drawer containing that track's mixer card with reverb/decay controls immediately visible (no extra click).
  - The default four-bar counter display (`counterDisplayMode`) is `pie` (`grafico a torta`).

## Delivery rules

- Start with the smallest useful increment in each phase.
- Never silently change a chord's meaning.
- Use clear code names; preserve type safety and accessibility.
- Avoid adding a heavy external music library unless it is necessary and justified.
- Include loading, empty, disabled, and error states for new UI.
- Keep all web audio initialization behind an explicit user action when required by browser policies.
- Verify the final app on a desktop browser and at least one smartphone-size viewport.
- Run the e2e suite with `npm run test:e2e` (Playwright, mobile 412×924 viewport) for
  changes that affect playback scrolling, routing, responsive layout, or the Canzone view;
  it must pass before reporting completion. Run `npx playwright install chromium` once if
  the browser is not installed yet.
- Each implementation action should increment the third element of the semantic version. The program should display near `Arpeggiator & Groove Studio` the three-compoment version number.
