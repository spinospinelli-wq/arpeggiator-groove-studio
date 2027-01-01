# Canzone wrap-around viewport test

This test verifies that while playing the Canzone tab, the viewport follows the active
measure, including when playback wraps from the end of the song back to the first measure.

## Install

```bash
npm install
npx playwright install chromium
```

## Run

```bash
npm run test:e2e
```

The config starts `npm start` on port 4200 automatically when no server is already
running (set `CI=true` to force Playwright to manage the server). The viewport is
412×924, matching a small smartphone.

Playwright uses its bundled Chromium. If you only have a system Chrome installed and
want to reuse it, set `executablePath` in `playwright.config.ts` (for example
`/usr/bin/google-chrome`) instead of installing the bundled browser.

## What it covers

- Pastes the regression song into the notation editor and sets tempo to 240 BPM.
- Starts playback and waits for the active measure to wrap from the last measure back
  to the first.
- Asserts the active measure is near the top of the viewport and that the scroll
  position did not stay behind.

Run the unit/component tests with:

```bash
CI=true npm test -- --watch=false
```