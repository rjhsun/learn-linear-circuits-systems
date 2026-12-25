import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const calculator = '/learn-linear-circuits-systems/lessons/calculator/';

/** Fingerprints the drawing so that a test can tell when it changes. */
const drawing = (page: Page) => page.locator('.surface-stage canvas').evaluate((canvas: HTMLCanvasElement) => {
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
  let print = 0;
  for (let i = 0; i < data.length; i += 13) print = (print * 31 + data[i]) | 0;
  return print;
});

async function openSurface(page: Page, query = '') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(calculator + '?v=1&plot=surface' + query);
  await expect(page.locator('.surface-point')).toBeVisible();
}

test('the surface opens under the menu and leaves the spectra in place', async ({ page }) => {
  await page.goto(calculator);
  const surface = page.locator('#calculator-surface');
  await expect(surface).toBeHidden();
  const place = () => page.locator('#calc-spectrum .scene').evaluate((plot) => plot.getBoundingClientRect().top + scrollY);
  const before = await place();
  const view = page.getByRole('combobox', { name: 'System plot' });
  await view.selectOption('surface');
  await expect(surface).toBeVisible();
  await expect(page.locator('#system-magnitude')).toBeVisible();
  await expect(page.locator('#system-phase')).toBeHidden();
  expect(await place()).toBeCloseTo(before, 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await view.selectOption('bode');
  await expect(surface).toBeHidden();
  await expect(page.locator('#system-phase')).toBeVisible();
});

test('the cut edge, the Bode plot and the spectra share one frequency', async ({ page }) => {
  await openSurface(page, '&input=square&system=rcLow&wc=8');
  const value = page.locator('#surface-value');
  const plot = page.locator('.surface-stage svg');
  await expect(value).toHaveText('−2.1 dB at 6.3 rad/s');
  await expect(page.locator('#system-magnitude .plot-point')).toHaveCount(1);
  await plot.press('PageUp');
  await expect(value).toHaveText('−8.18 dB at 18.9 rad/s');
  await expect(page.locator('#calc-spectrum .selected')).toHaveAttribute('data-spectral-line', '3');

  await page.locator('#calc-input').selectOption('rectangle');
  const point = page.locator('.surface-point');
  // Scroll to the plot because each redraw replaces the point.
  await plot.scrollIntoViewIfNeeded();
  const dot = (await point.boundingBox())!;
  await page.mouse.move(dot.x + dot.width / 2, dot.y + dot.height / 2);
  await page.mouse.down();
  await page.mouse.move(dot.x + dot.width / 2 - 45, dot.y + dot.height / 2 + 8, { steps: 6 });
  await page.mouse.up();
  await expect(value).not.toHaveText('−8.18 dB at 18.9 rad/s');
  await expect(page.locator('#calculator-surface')).toHaveAttribute('data-surface-view', 'oblique');
  const [decibels, omega] = (await value.textContent())!.replaceAll('−', '-').match(/-?[\d.]+/g)!.map(Number);
  expect(decibels).toBeCloseTo(20 * Math.log10(8 / Math.hypot(8, omega)), 1);
});

test('each system marks its own poles and zeros', async ({ page }) => {
  await openSurface(page, '&input=square&system=rcLow&wc=8&q=1');
  const systems = page.getByRole('group', { name: 'Choose system' });
  for (const [name, roots, poles, zeros] of [
    ['RC low-pass', 'Pole −8', 1, 0], ['RC high-pass', 'Pole −8 · Zero 0', 1, 1],
    ['RLC low-pass', 'Poles −4 ± 6.93j', 2, 0], ['RLC band-pass', 'Poles −4 ± 6.93j · Zero 0', 2, 1],
    ['Ideal delay', 'No poles', 0, 0],
  ] as const) {
    await systems.getByRole('button', { name }).click();
    await expect(page.locator('#surface-roots')).toHaveText(roots);
    await expect(page.locator('.surface-pole')).toHaveCount(poles);
    await expect(page.locator('.surface-zero')).toHaveCount(zeros);
  }
});

test('the Laplace slice moves the cut and reports the region of convergence', async ({ page }) => {
  await openSurface(page, '&input=step&system=rcLow&wc=4&view=laplace&sigma=0.5');
  const slice = page.locator('#calc-sigma');
  const move = (value: string) => slice.evaluate((input: HTMLInputElement, next) => {
    input.value = next;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  await expect(page.locator('#surface-value')).toContainText('s = 0.5 + ');
  const inside = await drawing(page);
  await move('-3');
  await expect(page.locator('#surface-value')).toContainText('s = −3 + ');
  await expect.poll(() => drawing(page)).not.toBe(inside);
  await move('-5');
  await expect(page.locator('#surface-value')).toHaveText('Slice outside the ROC');
  // The cut now passes to the left of the pole.
  await expect(page.locator('.surface-pole')).toHaveCount(0);
  await page.getByText('Whole surface').click();
  await expect(page.locator('.surface-pole')).toHaveCount(1);
});

test('the whole surface reaches equally far on both sides of the frequency axis', async ({ page }) => {
  await openSurface(page, '&input=square&system=rcLow&wc=8');
  await page.getByRole('button', { name: 'Above' }).click();
  // From above, the frequency axis is vertical and its label sits on it.
  const offCenter = () => page.locator('.surface-stage svg').evaluate((svg) => {
    const name = [...svg.querySelectorAll('text')].find((text) => text.textContent === 'jω')!;
    return Math.abs(Number(name.getAttribute('x')) - svg.clientWidth / 2);
  });
  await expect.poll(offCenter).toBeGreaterThan(20);
  await page.getByText('Whole surface').click();
  await expect.poll(offCenter).toBeLessThan(1);
});

test('the surface turns, resets and follows the theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openSurface(page, '&input=square&system=rlcLow&wc=10&q=2');
  const plot = page.locator('.surface-stage svg');
  const views = page.getByRole('group', { name: 'Surface view' });
  const start = await drawing(page);
  await plot.press('ArrowLeft');
  await expect(views.getByRole('button', { pressed: true })).toHaveCount(0);
  await expect.poll(() => drawing(page)).not.toBe(start);
  await plot.press('Home');
  await expect(views.getByRole('button', { name: '3D' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => drawing(page)).toBe(start);
  for (const name of ['Above', 'Along σ']) {
    await views.getByRole('button', { name }).click();
    await expect(views.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => drawing(page)).not.toBe(start);
  }
  await views.getByRole('button', { name: '3D' }).click();
  await expect.poll(() => drawing(page)).toBe(start);
  await page.getByRole('combobox', { name: 'Color theme' }).selectOption('dark');
  await expect.poll(() => drawing(page)).not.toBe(start);
});

test('an example link reopens the surface', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('blocked')) } }));
  await openSurface(page, '&input=square&system=rlcBand&wc=10&q=2');
  await page.getByRole('button', { name: 'Copy example link' }).click();
  const link = await page.getByRole('textbox', { name: 'Example link' }).inputValue();
  expect(link).toContain('plot=surface');
  await page.goto(link);
  await expect(page.locator('#calculator-surface')).toBeVisible();
  await expect(page.locator('#surface-roots')).toHaveText('Poles −2.5 ± 9.68j · Zero 0');
});
