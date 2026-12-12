import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';

const root = '/learn-linear-circuits-systems/';
const lessons = ['lti-fundamentals', 'frequency-response', 'complex-exponentials', 'fourier-synthesis', 'laplace', 'transform-explorer', 'calculator'];
const lesson = (name: string) => root + 'lessons/' + name + '/';

async function setRange(control: Locator, value: string) {
  await control.evaluate((input: HTMLInputElement, next) => {
    input.value = next;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test('all seven chapters deep-link, initialize and fit without horizontal overflow', async ({ page, isMobile, baseURL }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (isMobile) await page.setViewportSize({ width: 320, height: 650 });
  const failures: string[] = [];
  const origin = new URL(root, baseURL).origin;
  page.on('request', (request) => { if (new URL(request.url()).origin !== origin) failures.push(request.url()); });
  page.on('pageerror', (error) => failures.push(error.message));
  page.on('response', (response) => { if (response.status() >= 400) failures.push(response.url()); });
  await page.goto(root);
  await expect(page.locator('.chapter-index a')).toHaveCount(7);
  for (const chapter of lessons) {
    expect((await page.goto(lesson(chapter)))?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('svg[role=img] path.series').first()).toHaveAttribute('d', /^M/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator('nav [aria-current=page]').first()).toHaveAttribute('href', lesson(chapter));
  }
  expect(failures).toEqual([]);
});

test('time invariance, counterexamples, and per-frequency phase and gain controls', async ({ page }) => {
  await page.goto(lesson('lti-fundamentals'));
  const shifted = page.locator('#shift-out .series.plot-orange');
  await expect(shifted).toHaveAttribute('d', /^M/);
  const first = await shifted.getAttribute('d');
  await setRange(page.locator('#shift-delay'), '2.2');
  await expect(shifted).not.toHaveAttribute('d', first!);
  await page.getByText('Explore the counterexamples').click();
  await page.locator('#contrast-case').selectOption('square');
  await expect(page.locator('#contrast-note')).toContainText('A²');

  await page.goto(lesson('frequency-response'));
  await setRange(page.locator('#tone-gain'), '0');
  await expect(page.locator('#tone-status')).toContainText('no phase');
  await page.getByRole('button', { name: 'Phase-only example' }).click();
  await expect(page.locator('#mix-status')).toContainText('component magnitudes match');
  await page.locator('#tone-component').selectOption('2');
  await expect(page.locator('#mix-phase')).toHaveValue('85');
  await setRange(page.locator('#mix-gain'), '0');
  await expect(page.locator('#mix-status')).toContainText('absent');
});

test('quadrature, Fourier synthesis and the Laplace ROC expose the intended comparisons', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(lesson('complex-exponentials'));
  const top = page.locator('#carousel .observer-point');
  const original = await top.getAttribute('cx');
  await page.getByRole('button', { name: 'Reverse direction' }).click();
  await expect(top).toHaveAttribute('cx', original!);
  await page.getByText('Show orthogonal observer', { exact: true }).click();
  await expect(page.locator('#observer-two svg')).toBeVisible();
  await page.locator('#spectrum-example').selectOption('sine');
  await page.getByRole('button', { name: '−ω₀', exact: true }).click();
  await expect(page.locator('#component-note')).toContainText('−ω₀');

  await page.goto(lesson('fourier-synthesis'));
  const sum = page.locator('#series-time .plot-blue.series');
  await expect(sum).toHaveAttribute('d', /^M/);
  const startingSum = await sum.getAttribute('d');
  await setRange(page.locator('#series-count'), '15');
  await expect(sum).not.toHaveAttribute('d', startingSum!);
  await page.getByText('Show scaled envelope').click();
  await expect(page.locator('#train-note')).toContainText('raw series coefficients');
  await page.locator('#band-example').selectOption('burst');
  await expect(page.locator('#band-note')).toContainText('11 rad/s');
  await page.getByText('Show all-time limit').click();
  await expect(page.locator('#band-note')).toContainText('two weighted impulses');

  await page.goto(lesson('laplace'));
  await expect(page.locator('#slice-status')).toContainText('inside the ROC');
  await setRange(page.locator('#slice-sigma'), '-0.5');
  await expect(page.locator('#slice-status')).toContainText('outside');
  await expect(page.locator('#laplace-spectrum .panel-unavailable')).toBeVisible();
  await setRange(page.locator('#slice-sigma'), '1');
  await expect(page.locator('#laplace-spectrum .density-surface')).toHaveAttribute('d', /^M/);
  await expect(page.locator('#laplace-spectrum .density-curve')).not.toHaveCSS('stroke', 'none');
});

test('explorer preserves signal identity on a view switch and reconstructs from a band', async ({ page }) => {
  await page.goto(lesson('transform-explorer'));
  const trace = page.locator('#explorer-time path.series');
  await expect(trace).toHaveAttribute('d', /^M/);
  const rectangle = await trace.getAttribute('d');
  await page.locator('#explorer-signal').selectOption('cosine');
  await expect(trace).not.toHaveAttribute('d', rectangle!);
  const original = await trace.getAttribute('d');
  await page.locator('#explorer-mode').selectOption('laplace');
  await expect(page.locator('#explorer-spectrum .panel-unavailable')).toContainText('no open region');
  await expect(trace).toHaveAttribute('d', original!);
  await page.locator('#explorer-signal').selectOption('causalCosine');
  await expect(page.locator('#explorer-spectrum .density-surface')).toHaveAttribute('d', /^M/);
  await page.locator('#explorer-signal').selectOption('rectangle');
  await page.getByText('Reconstruct a selected band').click();
  await expect(page.locator('#reconstruction-spectrum .band')).toBeVisible();
  await expect(page.locator('#reconstruction-time .plot-blue')).toHaveAttribute('d', /^M/);
});

test('calculator keeps the physical waveform, reveals impulses, and loads validated shared settings', async ({ page }) => {
  await page.goto(lesson('calculator'));
  await expect(page.locator('#calc-input')).toHaveValue('square');
  await expect(page.locator('#system-choices [data-system=rcLow]')).toHaveAttribute('aria-pressed', 'true');
  const trace = page.locator('#calc-time-out path.series.plot-orange');
  await expect(trace).toHaveAttribute('d', /^M/);
  await expect(page.locator('#calc-time-in .plot-violet')).toHaveCount(0);
  await page.getByText('Show selected tone in time plots', { exact: true }).click();
  await expect(page.locator('#calc-time-in .plot-violet')).toHaveAttribute('d', /^M/);
  const steady = await trace.getAttribute('d');
  await page.locator('#calc-mode').selectOption('laplace');
  await expect(page.locator('#calc-spectrum .panel-unavailable')).toContainText('no open region');
  await expect(trace).toHaveAttribute('d', steady!);
  await page.locator('#calc-preset').selectOption('pulse');
  await expect(page.locator('#system-choices [data-system=rcHigh]')).toHaveAttribute('aria-pressed', 'true');
  await page.getByText('Visualize convolution').click();
  await expect(page.locator('#convolution-note')).toContainText('impulse contribution');
  await expect(page.locator('#convolution-product .negative-area')).toHaveAttribute('d', /^M/);
  await page.locator('#calc-preset').selectOption('impulse');
  await expect(page.locator('#calc-time-out .stem')).toHaveCount(2);
  await page.goto(lesson('calculator') + '?v=1&input=mixture&system=delay&w=9&d=99&view=fourier');
  await expect(page.locator('#calc-input')).toHaveValue('mixture');
  await expect(page.locator('#calc-omega')).toHaveValue('9');
  await expect(page.locator('#system-delay')).toHaveValue('0.38');
});
