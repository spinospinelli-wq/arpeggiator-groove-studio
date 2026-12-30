# Phase 10 implementation state — Drum groove presets & editable patterns

Phase 10 is **implemented**, verified with unit tests and a production build. **Do not start Phase 11 or later without explicit user confirmation.**

## Final implemented design

- **Four editable one-bar pattern slots (`standard`, `fill4`, `fill8`, `fill16`):**
  - Each fill slot represents the **final turnaround bar only** (16 steps in `4/4`, 12 steps in `12/8`).
  - On a 4-, 8-, or 16-bar boundary (precedence `16 → 8 → 4`), an enabled fill slot **replaces** the standard groove for that bar so tracks can drop out naturally during a fill.
  - Clearing an enabled fill bar leaves it silent rather than falling back to the standard groove.
  - Audio scheduling in `tick()` is purely data-driven from the resolved active slot's step grid (no pattern-specific branches).
  - All four slots start distinct out of the box and adapt proportionally when toggling between `4/4` and `12/8`.
- **Single mixer source of truth:**
  - `drumTracks` owns track names, `volume`, `muted`, and per-track `effects` (`wet`, `dry`, `decaySeconds`, `reverbPreset`).
  - Pattern slots store step booleans only (plus `enabled` on `fill4`, `fill8`, and `fill16`), so switching slots or applying presets never duplicates or alters mixer settings.
- **Compact Groove UI & UX refinements:**
  - Deleted `p.eyebrow` across all views (`song`, `harmony`, `groove`, `library`, `settings`) and removed `.eyebrow` CSS.
  - Consolidated `div.meter-switch` into a preset-first control bar with `#groove-preset` (including each preset's description inside the `<option>` at `13px`) and `4/4` / `12/8` meter buttons.
  - Selecting a groove preset implies its meter (`4/4` or `12/8`, ready for future `3/4`).
  - Fill template dropdown options are constrained to the selected meter (no `/` paired names).
  - Selecting a groove preset or fill template applies immediately when the target slot is clean; when edited (`isDrumPatternDirty(slot)` via baseline step signature comparison), a centered modal confirmation dialog (`role="dialog" aria-modal="true"`) guards the custom edits, and canceling or pressing Escape restores the `<select>` value.
  - Removed groove/fill preview buttons, preview scheduling timers/signals, and the redundant `slot-summary` bar.
  - Compacted `.pattern-slots` (`min-height: 28px`, tighter padding/gaps, `11px` slot labels, `10px` On/Off toggles).
  - Starting playback immediately selects `standard` in `.pattern-slot`. While playing, `displayedDrumPatternSlot` tracks `playingDrumPatternSlot` so the step grid, highlight, and cursor display the live fill on boundary bars and return to `standard` afterward. `toggleDrumStep` and `clearDrums` continue targeting `activeDrumPatternSlot()` so edits mid-fill cannot wipe the wrong bar.
  - Each `div.drum-row` first `<span>` displays `name · volume% · Attivo/Muto` and toggles an inline `.drum-row-drawer` (with `▸` / `▾` arrow) containing that track's `<app-drum-mixer>` card; the standalone mixer grid below `Reset beat` was removed. Reverb and decay controls (`wet`, `dry`, `decaySeconds`, `reverbPreset`) render immediately inside the drawer without a second `<details>` click.
- **Counter display default:**
  - Changed the default of `Visualizzazione del contatore 1–2–3–4` (`counterDisplayMode`) from `'numbers'` to `'pie'` (`grafico a torta`) across `StudioStateService` (initial state, `newSong()`, `applySongFile()`), `song-file.ts` (serialization/legacy fallback), and `AGSONG_FORMAT.md`.
- **Persistence & backward compatibility:**
  - Added optional `drums.patterns` (`fill4`, `fill8`, `fill16` with `{ enabled, steps }`) in `.groove.json` while keeping `drums.tracks` (standard groove + mixer/effects) and `drums.fill` (template IDs `0`–`7`).
  - `library.component.ts` `createExportSource()` now exports `fill`, `drumFillPatterns`, and `counterDisplayMode`.
  - Legacy files without `drums.patterns` migrate seamlessly by seeding from `drums.fill` when present; malformed optional entries emit warnings without rejecting the song.
  - Browser-local persistence uses `agsong.drum-fills.v1` and `agsong.drum-patterns.v1` alongside recent recovery snapshots.

## Key files updated in Phase 10

- [src/app/drum-groove.ts](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/drum-groove.ts)
- [src/app/drum-presets.ts](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/drum-presets.ts)
- [src/app/drum-mixer.component.ts](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/drum-mixer.component.ts)
- [src/app/studio-state.service.ts](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/studio-state.service.ts)
- [src/app/groove.component.ts](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/groove.component.ts)
- [src/app/groove.component.html](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/groove.component.html)
- [src/app/library.component.ts](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/library.component.ts)
- [src/app/song-file.ts](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/song-file.ts)
- [src/app/song.component.html](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/song.component.html)
- [src/app/harmony.component.html](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/harmony.component.html)
- [src/app/library.component.html](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/library.component.html)
- [src/app/settings.component.html](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/settings.component.html)
- [src/app/app.css](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/app.css)
- [src/app/app.spec.ts](file:///home/spinelli/projects/arpeggiator-groove-studio/src/app/app.spec.ts)
- [AGSONG_FORMAT.md](file:///home/spinelli/projects/arpeggiator-groove-studio/AGSONG_FORMAT.md)
- [FUTURE_FEATURES_PROMPT.md](file:///home/spinelli/projects/arpeggiator-groove-studio/FUTURE_FEATURES_PROMPT.md)

## Latest verification

- **Tests:** `CI=true npm test -- --watch=false` — **91 / 91 passed** (`src/app/app.spec.ts`).
- **Production build:** `CI=true npm run build` — **succeeded** (`dist/arpeggiator-groove-studio`, initial bundle `387.72 kB` raw / `101.09 kB` est. transfer).
- **Pre-existing warning:** `src/app/app.css` is `14.45 kB` vs the `10.00 kB` warning budget (under the `16.00 kB` error limit).
- **Pending manual check:** automated Chrome viewport inspection could not connect (`DevToolsActivePort` missing). Verify the Groove view visually on desktop and smartphone portrait widths (overflow, drawer layout, modal confirmation box, live fill switching during playback, `.groove.json` round-trip).
