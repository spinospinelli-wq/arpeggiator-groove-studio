# Phase 10 continuation prompt — Drum groove presets

Continue implementation in this workspace from the current code. Read this file and `FUTURE_FEATURES_PROMPT.md` first. **Do not start another phase.** Preserve existing playback, 4/4 and 12/8 support, drum tracks, saved songs, presets, fill behavior, and effect defaults.

## Phase 10 requirements

Phase 10 asks for meter-aware built-in groove presets, safe preview/apply without silently overwriting custom patterns, editable sequencer data, four editable patterns (standard, 4-bar fill, 8-bar fill, 16-bar fill) with a shared step grid and pattern-specific preview/apply controls, plus per-instrument reverb/decay settings persisted in song files.

## Already implemented

- `src/app/drum-presets.ts`: local explicit boolean-step groove catalog for straight rock, hard rock, shuffle and four-on-the-floor/pulse patterns for 4/4 and 12/8; proportional meter adaptation; pattern-to-current-tracks conversion. Presets are locally encoded from generic groove descriptions, not downloaded assets. The 4/4 shuffle is an approximation on this app's 16-step grid.
- `src/app/groove.component.html` / `.ts`: meter-agnostic preset chooser, description and meter adaptation notice, one-bar preview, explicit replace confirmation/cancel, fill audition controls.
- `src/app/studio-state.service.ts`: preview scheduling, safe apply that preserves per-track volume/mute/effect data, cancellation/guards, per-track effects state, and synthesized reverb/decay routing.
- `src/app/drum-mixer.component.ts`: per-track wet/dry, decay, reverb preset controls.
- `src/app/song-file.ts`: optional per-track effects parsing/serialization, clamping values and tolerating older tracks without effect fields.
- `AGSONG_FORMAT.md`: documents effect and preset behavior.
- `src/app/app.spec.ts`: tests catalog/meter data, adaptation, preservation of mixer state, preview guards/timing, fill audition, effect validation/legacy data, export persistence, and confirmation cancellation.
- Prior validation reported passing tests and successful production build; build warns that `src/app/app.css` exceeds configured CSS budget. Verify again after changes.

## Work still required

The remaining explicit gap is the four **editable** patterns in the prompt. Current fill patterns are existing selector-driven playback overlays from `src/app/drum-groove.ts`; their new preview buttons audition them, but they are not separate editable patterns using the shared sequencer grid. Implement a small coherent increment that:

1. Models standard, 4-bar, 8-bar and 16-bar pattern data explicitly using the existing `DrumTrack`/step vocabulary. Respect both meters and keep pattern playback data-driven (no pattern-specific branches in the audio scheduler).
2. Provides pattern-specific select/preview/apply controls and a clear shared editing model. Clarify in UI whether a multi-bar fill pattern edits the final bar only or provides multiple bars; do not falsely label a one-bar fill overlay as an editable 4/8/16-bar sequence.
3. Makes preview deterministic and consistent with what the shared sequencer grid represents. Applying requires explicit replace confirmation and must preserve mixer levels, mute state, and effect settings unless explicitly opted in.
4. Keeps saved-song compatibility and avoid schema changes unless necessary. If multi-bar custom data must be saved, negotiate/document its serialization and implement validation/migration plus tests; do not silently stash user patterns outside browser-local storage.
5. Adds tests for pattern distinctness, both meters, boundaries/timing and index correctness, preview, non-destructive/cancel/apply behavior, and relevant persistence. Re-test phase-10 effects.

## Suggested investigation

Inspect current `src/app/drum-presets.ts`, `src/app/drum-groove.ts`, `src/app/groove.component.html`, `src/app/groove.component.ts`, `src/app/studio-state.service.ts`, `src/app/song-file.ts`, `src/app/app.spec.ts`, and `FUTURE_FEATURES_PROMPT.md`. Confirm current workspace/test state before editing. Existing service fills use `buildDrumFill(meter, pattern)` as one-bar events and `getFillEvents(measureIndex)` for 4/8/16-bar boundaries; preserve this playback behavior unless tests justify a targeted correction.

## Delivery rules

Make only Phase 10 changes. Run the complete test suite and production build; report any pre-existing or remaining CSS budget warning. Inspect the Groove view on desktop and smartphone width and check for horizontal overflow. Then summarize the increment, list changed files, request manual testing and confirmation, and stop—do not proceed beyond Phase 10 without user confirmation.
