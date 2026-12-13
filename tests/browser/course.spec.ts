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

test('system blocks explain the signal paths and the counterexamples', async ({ page }) => {
  await page.goto(lesson('lti-fundamentals'));
  await expect(page.getByRole('heading', { name: 'LTI fundamentals', level: 1 })).toBeVisible();
  const superposition = page.locator('.demo');
  await expect(superposition.getByRole('heading', { name: 'Superposition', level: 2 })).toBeVisible();
  await expect(superposition.getByText('Linear system', { exact: true })).toHaveCount(3);
  const plotHeight = await superposition.locator('.plot').first().evaluate((node) => node.clientHeight);
  expect(plotHeight).toBeGreaterThanOrEqual(120);

  const shifted = page.locator('#shift-out .series.plot-orange');
  await expect(shifted).toHaveAttribute('d', /^M/);
  const first = await shifted.getAttribute('d');
  await setRange(page.locator('#shift-delay'), '2.2');
  await expect(shifted).not.toHaveAttribute('d', first!);

  await page.getByText('Compare two paths', { exact: true }).click();
  const changeFirst = page.locator('#contrasts .counter-path').first();
  const systemFirst = page.locator('#contrasts .counter-path').last();
  await expect(changeFirst.locator('[data-system-name]')).toHaveText('Multiply by clock');
  await expect(systemFirst.locator('[data-clock-glyph]')).toBeVisible();
  const classification = page.locator('#contrasts [data-system-block] [data-system-kind]');
  await expect(classification).toHaveText(['Linear but time-varying', 'Linear but time-varying']);
  await page.locator('#contrast-case').selectOption('square');
  await expect(changeFirst.locator('.pipeline-block').first()).toHaveText('Scale by A');
  await expect(systemFirst.locator('[data-system-name]')).toHaveText('Square');
  await expect(systemFirst.locator('[data-square-glyph]')).toBeVisible();
  await expect(classification).toHaveText(['Nonlinear', 'Nonlinear']);
  await expect(page.locator('#contrast-note')).toContainText('A²');
});

test('one tone exposes live settings and three fixed inputs have independent LTI responses', async ({ page }) => {
  await page.goto(lesson('frequency-response'));
  const system = page.locator('#one-tone .system-box');
  const gain = system.getByRole('slider', { name: 'Gain', exact: true });
  const phase = system.getByRole('slider', { name: 'Phase shift', exact: true });
  const out = page.locator('#tone-output .series.plot-orange');
  await expect(out).toHaveAttribute('d', /^M/);
  const original = await out.getAttribute('d');
  await setRange(phase, '90');
  await expect(system.locator('#tone-phase-value')).toHaveText('90°');
  await expect(out).not.toHaveAttribute('d', original!);
  await setRange(gain, '0');
  await expect(system.locator('#tone-gain-value')).toHaveText('0');
  await expect(page.locator('#tone-status')).toContainText('Phase is undefined');
  await expect(page.getByText('The period is 10 µs.', { exact: false })).toHaveCount(0);

  const mix = page.locator('#three-tones');
  await expect(mix.getByRole('slider')).toHaveCount(6);
  await expect(mix.getByRole('combobox')).toHaveCount(0);
  await expect(mix.getByRole('img')).toHaveCount(8);

  const toneTwo = mix.locator('#mix-output-2 .series.plot-orange');
  const toneThree = mix.locator('#mix-output-3 .series.plot-violet');
  const sum = mix.locator('#mix-output .series.plot-neutral');
  const toneTwoInput = mix.locator('#mix-input-2 .series.plot-orange');
  const inputSum = mix.locator('#mix-input .series.plot-neutral');
  await expect(toneTwo).toHaveAttribute('d', /^M/);
  await expect(toneThree).toHaveAttribute('d', /^M/);
  await expect(sum).toHaveAttribute('d', /^M/);
  await expect(toneTwoInput).toHaveAttribute('d', /^M/);
  await expect(inputSum).toHaveAttribute('d', /^M/);
  const second = await toneTwo.getAttribute('d');
  const third = await toneThree.getAttribute('d');
  const summed = await sum.getAttribute('d');
  const fixedTone = await toneTwoInput.getAttribute('d');
  const fixedSum = await inputSum.getAttribute('d');
  const settings = mix.getByRole('group', { name: 'Tone 2 LTI settings' });
  const toneGain = settings.getByRole('slider', { name: 'Tone 2 gain' });
  const tonePhase = settings.getByRole('slider', { name: 'Tone 2 phase shift' });
  await setRange(toneGain, '0');
  await expect(toneTwo).not.toHaveAttribute('d', second!);
  await expect(toneThree).toHaveAttribute('d', third!);
  await expect(sum).not.toHaveAttribute('d', summed!);
  await expect(toneTwoInput).toHaveAttribute('d', fixedTone!);
  await expect(inputSum).toHaveAttribute('d', fixedSum!);

  const reset = mix.getByRole('button', { name: 'Reset' });
  await reset.click();
  await expect(toneGain).toHaveValue('0.56');
  await expect(sum).toHaveAttribute('d', summed!);
  await tonePhase.press('ArrowRight');
  await expect(settings.locator('#mix-phase-2-value')).toHaveText('−55°');
  await setRange(tonePhase, '90');
  await expect(settings.locator('#mix-phase-2-value')).toHaveText('90°');
  await expect(toneTwo).not.toHaveAttribute('d', second!);
  await expect(toneThree).toHaveAttribute('d', third!);
  await expect(sum).not.toHaveAttribute('d', summed!);
  await expect(toneTwoInput).toHaveAttribute('d', fixedTone!);
  await expect(inputSum).toHaveAttribute('d', fixedSum!);
  await expect(toneGain).toHaveValue('0.56');

  await mix.getByRole('button', { name: 'Phase only' }).click();
  for (const i of [1, 2, 3]) await expect(mix.getByRole('slider', { name: 'Tone ' + i + ' gain' })).toHaveValue('1');
  await expect(tonePhase).toHaveValue('90');
  await expect(inputSum).toHaveAttribute('d', fixedSum!);
  await reset.click();
  await expect(tonePhase).toHaveValue('-56');
  await expect(sum).toHaveAttribute('d', summed!);
});

test('Euler’s formula links the helix sum to the end-on vectors', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(lesson('complex-exponentials') + '#euler-formula');
  const euler = page.locator('#euler-formula');
  await expect(page.locator('#euler-formula + #quadrature')).toHaveCount(1);
  await expect(euler.getByRole('heading', { name: 'Euler’s formula' })).toBeVisible();
  const time = euler.getByRole('slider', { name: 'Position in cycle' });
  const cosine = euler.getByRole('button', { name: 'Cosine', exact: true });
  const sine = euler.getByRole('button', { name: 'Sine', exact: true });
  const sumTrack = euler.locator('.helix-track.sum-track');
  const sumCursor = euler.locator('[data-helix-tip="sum-track"] .cursor-dot');
  const helixView = euler.locator('#euler-helices');
  const endOn = euler.locator('#euler-end-on');
  const identities = euler.getByRole('group', { name: 'Sine and cosine identities' });
  await expect(identities.locator('.katex-mathml annotation')).toHaveText([
    String.raw`\cos(\omega t)=\dfrac{e^{j\omega t}+e^{-j\omega t}}{2}`,
    String.raw`\sin(\omega t)=\dfrac{e^{j\omega t}-e^{-j\omega t}}{2j}`,
  ]);
  await expect(cosine).toHaveAttribute('aria-pressed', 'true');
  await expect(euler.locator('.helix-track')).toHaveCount(3);
  const timeAxes = page.locator('#complex-helix .scene-axis.primary-axis, #euler-helices .scene-axis.primary-axis');
  await expect(timeAxes).toHaveCount(2);
  const [standaloneAngle, eulerAngle] = await timeAxes.evaluateAll((paths) => paths.map((node) => {
    const path = node as SVGPathElement;
    const start = path.getPointAtLength(0);
    const tip = path.getPointAtLength(path.getTotalLength());
    return Math.atan2(tip.y - start.y, tip.x - start.x);
  }));
  expect(eulerAngle).toBeCloseTo(standaloneAngle, 2);
  const positiveTip = euler.locator('[data-helix-tip="positive"] .cursor-dot');
  const negativeTip = euler.locator('[data-helix-tip="negative"] .cursor-dot');
  const endOnVector = endOn.locator('.euler-vector-head.positive');
  const positiveStart = await positiveTip.getAttribute('cx');
  const negativeStart = await negativeTip.getAttribute('cx');
  const vectorStart = await endOnVector.getAttribute('d');
  await expect(positiveTip).not.toHaveAttribute('cx', positiveStart!);
  await expect(negativeTip).not.toHaveAttribute('cx', negativeStart!);
  await expect(endOnVector).not.toHaveAttribute('d', vectorStart!);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const cosineTrack = await sumTrack.getAttribute('d');
  await time.press('Home');
  await expect(endOn.locator('.euler-vector-head.sum-track')).toBeVisible();
  const cosineHeight = await sumCursor.getAttribute('cy');
  await sine.press('Space');
  await expect(sine).toHaveAttribute('aria-pressed', 'true');
  await expect(sumTrack).not.toHaveAttribute('d', cosineTrack!);
  await expect(sumCursor).not.toHaveAttribute('cy', cosineHeight!);
  await expect(endOn.locator('.euler-zero.sum-track')).toBeVisible();
  await euler.getByRole('button', { name: 'Step' }).click();
  await expect(time).toHaveValue('0.05');
  await expect(endOn.locator('.euler-vector-head.sum-track')).toBeVisible();
  await cosine.click();
  await expect(sumTrack).toHaveAttribute('d', cosineTrack!);
  await expect(time).toHaveValue('0.05');
  const endOnBeforeTurning = await endOn.innerHTML();
  if (isMobile) {
    await helixView.press('ArrowRight');
  } else {
    await helixView.scrollIntoViewIfNeeded();
    const chart = (await helixView.boundingBox())!;
    await page.mouse.move(chart.x + chart.width / 2, chart.y + chart.height / 2);
    await page.mouse.down();
    await page.mouse.move(chart.x + chart.width / 2 + 50, chart.y + chart.height / 2 + 12, { steps: 5 });
    await page.mouse.up();
  }
  await expect(helixView).toHaveAttribute('data-camera', 'custom');
  await expect(sumTrack).not.toHaveAttribute('d', cosineTrack!);
  expect(await endOn.innerHTML()).toBe(endOnBeforeTurning);
  await helixView.press('Home');
  await expect(helixView).toHaveAttribute('data-camera', 'oblique');
  await expect(sumTrack).toHaveAttribute('d', cosineTrack!);
});

test('quadrature, Fourier synthesis and the Laplace ROC expose the intended comparisons', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(lesson('complex-exponentials'));
  await expect(page.locator('#helix-title .katex-mathml annotation')).toHaveText('e^{j\\omega t}');
  await expect(page.getByRole('heading', { name: 'Distinguishing positive and negative frequency' })).toBeVisible();
  const quadrature = page.locator('#quadrature');
  const stage = quadrature.locator('#carousel');
  const orthogonal = quadrature.getByRole('checkbox', { name: 'Show orthogonal observer' });
  const reverse = quadrature.getByRole('button', { name: 'Reverse direction' });
  const sidePoint = stage.locator('[data-observer="side"] .observer-point');
  const orthogonalPoint = stage.locator('[data-observer="orthogonal"] .observer-point');
  const firstSpectrum = quadrature.locator('#observer-cosine-spectrum');
  const secondSpectrum = quadrature.locator('#observer-sine-spectrum');
  const vectorSpectrum = quadrature.locator('#observer-vector-spectrum');
  const sumSpectrum = quadrature.locator('#observer-sum-spectrum');
  const speed = quadrature.getByRole('slider', { name: 'Rotation speed' });
  await expect(quadrature.getByRole('checkbox')).toHaveCount(1);
  await expect(orthogonal).not.toBeChecked();
  await expect(stage).toHaveAccessibleName(/Counterclockwise rotation.*First observer/);
  await expect(stage.locator('circle.observer-orbit')).toBeVisible();
  await expect(stage.locator('.observer-arrow')).toBeVisible();
  await expect(orthogonalPoint).toHaveCount(0);
  await expect(firstSpectrum.locator('[data-observer-frequency]')).toHaveCount(2);
  await expect(secondSpectrum).toBeHidden();
  await expect(vectorSpectrum).toBeHidden();
  await expect(sumSpectrum).toBeHidden();
  await expect(sidePoint).toHaveAttribute('cx', /\d/);
  const originalX = await sidePoint.getAttribute('cx');
  await reverse.click();
  await expect(sidePoint).toHaveAttribute('cx', originalX!);
  await orthogonal.check();
  await expect(stage).toHaveAccessibleName(/^Clockwise rotation/);
  await expect(stage.locator('.observer-arrow')).toBeVisible();
  await expect(sidePoint).toHaveAttribute('cx', originalX!);
  await expect(orthogonalPoint).toBeVisible();
  await expect(page.locator('#observer-sum-title .katex-mathml annotation')).toHaveText(String.raw`\cos(\omega t) + j\sin(\omega t)`);
  await expect(secondSpectrum.locator('[data-observer-frequency]')).toHaveCount(2);
  await expect(vectorSpectrum.locator('.observer-weight-head.observer-weight-cosine')).toHaveCount(2);
  await expect(vectorSpectrum.locator('.observer-weight-head.observer-weight-quadrature')).toHaveCount(2);
  await expect(vectorSpectrum.locator('.observer-weight-sum')).toHaveCount(0);
  await expect(sumSpectrum.locator('.observer-weight-head')).toHaveCount(1);
  await expect(sumSpectrum.locator('.observer-weight-head.observer-weight-sum')).toHaveCount(1);
  await expect(sumSpectrum.locator('[data-result="impulse"]')).toHaveAttribute('data-observer-frequency', '-1.7');
  const originalFirstMarks = await firstSpectrum.locator('[data-observer-frequency]').evaluateAll((marks) => marks.map((mark) => mark.innerHTML));
  const originalSecondMarks = await secondSpectrum.locator('[data-observer-frequency]').evaluateAll((marks) => marks.map((mark) => mark.innerHTML));
  const originalOrthogonal = await orthogonalPoint.getAttribute('d');
  await reverse.click();
  await expect(stage).toHaveAccessibleName(/^Counterclockwise rotation/);
  await expect(sidePoint).toHaveAttribute('cx', originalX!);
  await expect(orthogonalPoint).not.toHaveAttribute('d', originalOrthogonal!);
  await expect(sumSpectrum.locator('[data-result="impulse"]')).toHaveAttribute('data-observer-frequency', '1.7');
  expect(await firstSpectrum.locator('[data-observer-frequency]').evaluateAll((marks) => marks.map((mark) => mark.innerHTML))).toEqual(originalFirstMarks);
  expect(await secondSpectrum.locator('[data-observer-frequency]').evaluateAll((marks) => marks.map((mark) => mark.innerHTML))).not.toEqual(originalSecondMarks);
  await speed.press('End');
  await expect(sumSpectrum.locator('[data-result="impulse"]')).toHaveAttribute('data-observer-frequency', '3.2');
  await expect(secondSpectrum.locator('[data-observer-frequency="-3.2"]')).toBeVisible();
  await expect(sidePoint).toHaveAttribute('cx', originalX!);
  const firstAxis = firstSpectrum.locator('.scene-axis.primary-axis');
  const axisBeforeRotation = await firstAxis.getAttribute('d');
  await sumSpectrum.press('ArrowRight');
  for (const plot of [firstSpectrum, secondSpectrum, vectorSpectrum, sumSpectrum]) {
    await expect(plot).toHaveAttribute('data-camera', 'custom');
  }
  await expect(firstAxis).not.toHaveAttribute('d', axisBeforeRotation!);
  const camera = quadrature.getByRole('group', { name: 'Observer spectrum camera' });
  await camera.getByRole('button', { name: 'Real', exact: true }).click();
  await expect(firstSpectrum.locator('.observer-weight-shaft')).toHaveCount(2);
  await expect(secondSpectrum.locator('.observer-weight-shaft')).toHaveCount(0);
  await camera.getByRole('button', { name: 'Imaginary', exact: true }).click();
  await expect(firstSpectrum.locator('.observer-weight-shaft')).toHaveCount(0);
  await expect(secondSpectrum.locator('.observer-weight-shaft')).toHaveCount(2);
  await camera.getByRole('button', { name: '3D', exact: true }).click();
  await expect(firstSpectrum).toHaveAttribute('data-camera', 'oblique');
  await orthogonal.uncheck();
  await expect(orthogonalPoint).toHaveCount(0);
  await expect(vectorSpectrum).toBeHidden();
  await expect(sumSpectrum).toBeHidden();
  await expect(stage.locator('circle.observer-orbit')).toBeVisible();
  await expect(stage.locator('.observer-arrow')).toBeVisible();
  await expect(sidePoint).toBeVisible();
  await expect(stage).toHaveAccessibleName(/Counterclockwise rotation.*First observer/);
  const spectrum = page.locator('#complex-spectrum');
  const signals = spectrum.getByRole('group', { name: 'Signal', exact: true });
  const activeSignal = signals.getByRole('button', { pressed: true });
  const marks = spectrum.locator('[data-spectral-line]');
  await expect(signals.getByRole('button')).toHaveCount(4);
  await expect(activeSignal).toHaveText('Complex exponential');
  await expect(marks).toHaveCount(1);
  await expect(spectrum.locator('.inspector')).toHaveCount(0);
  await signals.getByRole('button', { name: 'Three real tones', exact: true }).click();
  await expect(activeSignal).toHaveText('Three real tones');
  await expect(marks).toHaveCount(6);
  await signals.getByRole('button', { name: 'Sine', exact: true }).press('Space');
  await expect(activeSignal).toHaveText('Sine');
  await expect(marks).toHaveCount(2);
  await spectrum.getByRole('button', { name: '−ω₀', exact: true }).click();
  await expect(page.locator('#component-note')).toContainText('−ω₀');
  await signals.getByRole('button', { name: 'Sine', exact: true }).click();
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
  await expect(page.locator('#band-note')).toContainText('lobes narrow');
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
