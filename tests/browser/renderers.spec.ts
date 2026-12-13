import { expect, test } from '@playwright/test';

const path = '/learn-linear-circuits-systems/review/renderers/';

test('signed impulse selection persists through camera and spectrum views', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  expect((await page.goto(path))?.status()).toBe(200);
  const spectrum = page.locator('#complex-spectrum');
  const view = spectrum.locator('svg.scene');
  const signal = spectrum.getByLabel('Signal');
  const readout = spectrum.locator('#spectrum-readout');
  await expect(view.locator('[data-mark=arrow]')).toHaveCount(2);
  await spectrum.getByRole('button', { name: '−ω₀', exact: true }).click();
  const readoutMath = readout.locator('.katex-mathml annotation');
  await expect(readoutMath).toHaveText([String.raw`-\omega_0`, String.raw`W=j\pi`]);
  const positiveMark = view.locator('[data-spectral-line="1"] .spectral-head');
  await positiveMark.click();
  await expect(readoutMath).toHaveText([String.raw`+\omega_0`, String.raw`W=-j\pi`]);
  await spectrum.getByRole('button', { name: '−ω₀', exact: true }).click();
  await spectrum.getByRole('button', { name: 'Real', exact: true }).click();
  await expect(view.locator('[data-mark=edge]')).toHaveCount(2);
  await expect(spectrum.locator('#spectrum-state')).toContainText('nonzero');
  await spectrum.getByRole('button', { name: 'Phase', exact: true }).click();
  await expect(view).toHaveAttribute('data-spectrum-view', 'phase');
  await expect(spectrum.getByRole('button', { name: '−ω₀', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await spectrum.getByRole('button', { name: 'Complex', exact: true }).click();
  await signal.selectOption('multiple');
  await spectrum.getByRole('button', { name: 'End-on', exact: true }).click();
  await expect(spectrum.locator('#spectrum-state')).toContainText('overlap');
  await spectrum.getByRole('button', { name: '−2ω₀', exact: true }).click();
  await expect(readoutMath.first()).toHaveText(String.raw`-2\omega_0`);
  await view.press('ArrowRight');
  await expect(view).toHaveAttribute('data-camera', 'custom');
  await view.press('Home');
  await expect(view).toHaveAttribute('data-camera', 'oblique');

  await signal.selectOption('zero');
  await expect(view.locator('[data-mark=zero]')).toHaveCount(1);
  await expect(spectrum.locator('#spectrum-state')).toContainText('Zero weight');
  await signal.selectOption('complex');
  await expect(view.locator('[data-mark=arrow]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('continuous spectrum updates width, delay and probe across spectrum views', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(path);
  const spectrum = page.locator('#complex-spectrum');
  const svg = spectrum.locator('svg.scene');
  const curve = svg.locator('.density-curve');
  await spectrum.getByLabel('Signal').selectOption('pulse');
  await expect(svg.locator('.density-surface')).toHaveAttribute('d', /^M/);
  const original = await curve.getAttribute('d');
  await spectrum.getByLabel('Pulse width').press('ArrowRight');
  await expect(curve).not.toHaveAttribute('d', original!);
  const delayed = await curve.getAttribute('d');
  await spectrum.getByText('Delay the pulse').click();
  await expect(curve).not.toHaveAttribute('d', delayed!);
  const readout = spectrum.locator('#spectrum-readout');
  const before = await readout.textContent();
  await spectrum.getByLabel('Frequency ω').press('ArrowRight');
  await expect(readout).not.toHaveText(before!);
  const chosen = await readout.textContent();
  await spectrum.getByRole('button', { name: 'Magnitude', exact: true }).click();
  await expect(svg.locator('.density-surface')).toHaveCount(0);
  await spectrum.getByRole('button', { name: 'Phase', exact: true }).click();
  await expect(curve).toHaveAttribute('d', /^M.+M/);
  await expect(readout).toHaveText(chosen!);
});

test('helix rotation, pair synthesis, growth presets, and playback settings', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(path + '#complex-helix');
  const helix = page.locator('#complex-helix');
  const view = helix.locator('svg.scene');
  const signal = helix.getByLabel('Signal');
  const cursor = helix.getByRole('slider', { name: 'Time', exact: true });
  await expect(view).toHaveAttribute('data-playing', 'false');
  await expect(view.locator('.helix-track')).toHaveAttribute('d', /^M/);
  const oblique = await view.locator('.helix-track').getAttribute('d');
  await helix.getByRole('button', { name: 'Real', exact: true }).click();
  await expect(view.locator('.helix-track')).not.toHaveAttribute('d', oblique!);
  const real = await view.locator('.helix-track').getAttribute('d');
  await signal.selectOption('negative');
  await expect(view.locator('.helix-track')).toHaveAttribute('d', real!);
  await helix.getByRole('button', { name: 'Imaginary', exact: true }).click();
  await expect(view.locator('.helix-track')).not.toHaveAttribute('d', real!);
  await signal.selectOption('sine');
  await expect(view.locator('.helix-track')).toHaveCount(3);
  await expect(view.locator('[data-helix-tip=sum-track]')).toHaveCount(1);

  await signal.selectOption('laplace');
  await helix.getByRole('button', { name: 'Pure exponential', exact: true }).click();
  await expect(helix.getByRole('slider', { name: 'Rotation speed |ω|' })).toHaveValue('0');
  await helix.getByRole('button', { name: 'Pure rotation', exact: true }).click();
  await expect(helix.getByRole('slider', { name: 'Growth rate σ' })).toHaveValue('0');

  await view.scrollIntoViewIfNeeded();
  await helix.getByRole('button', { name: 'Play', exact: true }).click();
  await view.scrollIntoViewIfNeeded();
  await expect(view).toHaveAttribute('data-playing', 'true');
  await cursor.press('ArrowRight');
  await expect(view).toHaveAttribute('data-playing', 'false');
  const paused = await cursor.inputValue();
  await expect(cursor).toHaveValue(paused);
  await expect(helix.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('helix clock pauses offscreen and the review fits a narrow phone', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  if (isMobile) await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(path);
  const view = page.locator('#complex-helix svg.scene');
  await expect(view).toHaveAttribute('data-playing', 'false');
  await view.scrollIntoViewIfNeeded();
  await expect(view).toHaveAttribute('data-playing', 'true');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(view).toHaveAttribute('data-playing', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
