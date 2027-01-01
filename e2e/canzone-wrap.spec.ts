import { expect, test } from '@playwright/test';

const song = `A: Cm7 | Ddim G7b9| Cm7 | Adim D7b9 |
G7 | Adim D7b0 | Gm7 Gb7 | Fm7 Bb7b9 |
B: Eb7 | Eb7 | Ab7 | Ab7 |
B7  | B7  | Bb7 | Ddim G7b9 |
A: Cm7 | Ddim G7b9| Cm7 | Adim D7b9 |
G7 | Adim D7b0 | Gm7 Gb7 | Fm7 Bb7b9 |
C: Ebmaj7 |Gmin7 C7b9 | Fmin7 | Abmin7 Db7 |
Ebmaj7 G7 | Cmin7 F7 | Fmin7 Bb7 | Eb6 G7b9 |`;

interface PlayState {
  activeIndex: string | null;
  activeTop: number | null;
  activeBottom: number | null;
  scrollY: number;
  viewportHeight: number;
  headerBottom: number;
}

async function readState(page: import('@playwright/test').Page): Promise<PlayState> {
  return page.evaluate(() => {
    const active = document.querySelector<HTMLElement>('.measure.active');
    const rect = active?.getBoundingClientRect();
    return {
      activeIndex: active?.getAttribute('data-measure-index') ?? null,
      activeTop: rect ? Math.round(rect.top) : null,
      activeBottom: rect ? Math.round(rect.bottom) : null,
      scrollY: Math.round(window.scrollY),
      viewportHeight: window.innerHeight,
      headerBottom: Math.max(
        document.querySelector('.app-header')?.getBoundingClientRect().bottom ?? 0,
        document.querySelector('.app-nav')?.getBoundingClientRect().bottom ?? 0
      )
    };
  });
}

test('Canzone viewport follows playback when the song wraps around the end', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/song');
  await expect(page.locator('#chord-input')).toBeVisible();

  await page.locator('#chord-input').fill(song);
  await page.locator('input.tempo-number').fill('240');
  await page.waitForTimeout(300);

  await page.locator('button.transport').click();

  for (const index of ['6', '7']) {
    await page.waitForFunction(
      (target) => document.querySelector('.measure.active')?.getAttribute('data-measure-index') === target,
      index,
      { timeout: 60_000 }
    );
    const bar = await readState(page);
    expect(bar.activeTop).toBeGreaterThanOrEqual(bar.headerBottom);
    expect(bar.activeBottom).toBeLessThanOrEqual(bar.viewportHeight);
  }

  let previous: PlayState | null = null;
  let wrapped = false;

  await expect.poll(async () => {
    const state = await readState(page);
    if (previous && state.activeIndex === '0' && previous.activeIndex !== '0') wrapped = true;
    if (wrapped) {
      return state.activeTop !== null && state.activeTop >= state.headerBottom - 1;
    }
    previous = state;
    return false;
  }, { timeout: 120_000, intervals: [250, 500, 1000] }).toBe(true);

  expect(wrapped).toBe(true);
  const finalState = await readState(page);
  expect(finalState.activeTop).toBeGreaterThanOrEqual(finalState.headerBottom);
});