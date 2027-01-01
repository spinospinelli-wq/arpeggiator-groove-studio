# AGENTS.md — Arpeggiator & Groove Studio

## Read first (mandatory)

Before making changes, read these files in full:

- `@FUTURE_FEATURES_PROMPT.md` — the 12-phase progressive implementation plan, delivery rules, known bugs (song repeat support), and finalized decisions (clipboard behavior, measure layout, Phase 10 state).
- `@AGSONG_FORMAT.md` — the `.groove.json` format, text notation syntax, chord qualities/aliases, drum data, validation/migration rules, and local file workflow.

Also read `@PHASE_10_IMPLEMENTATION_STATE.md` before starting Phase 11 or later: Phase 10 is implemented and verified (91/91 tests, production build). Do not start later phases without explicit user confirmation. Phase 4 (file storage) requires negotiation with the developer before implementation; the current `.groove.json` hybrid format is already documented there and should not be silently changed.

## Project

Angular 22 app (`ArpeggiatorGrooveStudio`) for chord/arpeggiator playback, drum machine, song library, and harmony. Preserve real-time playback, drum sequencing, presets, and 4/4 + 12/8 support. Use explicit TypeScript models and pure helper functions for parsing, notation, and musical math. Keep UI responsive on smartphones.

Key modules in `src/app/`:

- `studio-state.service.ts` — shared app state/song model/playback state (signals/services).
- `song-file.ts` — `.groove.json` parse/serialize/validate/migrate.
- `song-notation.ts` — text notation parsing and structured measures/sections.
- `harmony-analysis.ts` — harmony/key analysis.
- `drum-groove.ts`, `drum-presets.ts` — drum step data, presets, fills, mixer effects.
- Route/page components: `song`, `harmony`, `groove`, `library`, `settings`, plus `app` shell; tests in `app.spec.ts`.

## Commands

- Dev server: `npm start` (or `ng serve`), open `http://localhost:4200/`.
- Tests: `CI=true npm test -- --watch=false` (Vitest).
- Production build: `CI=true npm run build`.
- Lint/format: Prettier is configured (`.prettierrc`); match existing formatting.

## Delivery rules (from the prompt)

- Implement one phase at a time; do not combine unrelated phases.
- After each phase: explain changes, list changed files, add/update tests, run relevant tests and the production build, ask for confirmation and manual testing, then stop and wait.
- Smallest useful increment; never silently change a chord meaning; use clear names, type safety, accessibility; include loading/empty/disabled/error states.
- Web Audio initialization only behind an explicit user action.
- Each implementation should increment the third semantic-version element and display the three-part version near `Arpeggiator & Groove Studio`.
- Verify desktop and at least one smartphone viewport; check repeat/ending expansion, file round-trips, and drum sequencing regressions.

## Known decisions

- Canzone notation editor focus must not copy/alter the clipboard; explicit copy button outside the edit area (top-right) only.
- Measure cards: 8 per row wide, 4 per row narrow; rectangular, not square.
- `notation.sections` is authoritative for structured data; `notation.text` is the editable/preview text. Section labels use `Label:` syntax. Legacy `progression` is a fallback.
- `.groove.json` is versioned JSON (`version: 1`) with human-readable `notation.text`; audio is never stored. Recent sessions stay in browser local storage only.
- Phase 10: fill slots edit the final turnaround bar and replace the standard groove on 4/8/16-bar boundaries (`16 → 8 → 4`); mixer/mute/effects remain in `drums.tracks`; presets imply their meter and protect edited slots via confirmation. `counterDisplayMode` defaults to `pie`.
