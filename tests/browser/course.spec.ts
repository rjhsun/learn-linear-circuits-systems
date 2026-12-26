import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';

const root = '/learn-linear-circuits-systems/';
const lessons = ['lti-fundamentals', 'frequency-response', 'complex-frequency', 'fourier-synthesis', 'fourier-to-laplace', 'transform-explorer', 'calculator'];
const lesson = (name: string) => name === lessons[0] ? root : root + 'lessons/' + name + '/';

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
  await expect(page.getByRole('heading', { name: 'LTI fundamentals', level: 1 })).toBeVisible();
  const navigation = page.getByRole('navigation', { name: 'Course', exact: true });
  const menu = page.locator('.course-header summary');
  if (isMobile) await menu.click();
  await expect(navigation.getByRole('link')).toHaveCount(7);
  for (const [index, chapter] of lessons.entries()) {
    expect((await page.goto(lesson(chapter)))?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
    // Figures stand alone. Only the course navigation links to other pages.
    await expect(page.locator('main a, .figure-prompt')).toHaveCount(0);
    const trace = chapter === 'complex-frequency' ? '#euler-helices .helix-track' : 'svg[role=img] path.series';
    await expect(page.locator(trace).first()).toHaveAttribute('d', /^M/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (isMobile) await menu.click();
    await expect(navigation.locator('a[aria-current="page"]')).toHaveAttribute('href', lesson(chapter));
    const chapterNavigation = page.getByRole('navigation', { name: 'Chapter navigation' });
    const previous = chapterNavigation.locator('[rel="prev"]');
    if (index === 0) await expect(previous).toHaveCount(0);
    else await expect(previous).toHaveAttribute('href', lesson(lessons[index - 1]));
    const next = chapterNavigation.locator('[rel="next"]');
    if (index + 1 < lessons.length) {
      await expect(next).toHaveAttribute('href', lesson(lessons[index + 1]));
    } else {
      await expect(next).toHaveCount(0);
    }
  }
  expect(failures).toEqual([]);
});

test('the contents menu closes on Escape and on an outside press', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 700 });
  await page.goto(lesson('frequency-response'));
  const summary = page.locator('.course-header summary');
  const menu = page.getByRole('navigation', { name: 'Course', exact: true });
  await summary.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(summary).toBeFocused();
  await summary.click();
  await expect(menu).toBeVisible();
  await page.locator('h1').click();
  await expect(menu).toBeHidden();
});

test('choosing an option leaves the other controls in place', async ({ page }) => {
  const top = (selector: string) => page.locator(selector).evaluate((node) => Math.round(node.getBoundingClientRect().top + scrollY));
  const left = (selector: string) => page.locator(selector).evaluate((node) => Math.round(node.getBoundingClientRect().left));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(lesson('calculator'));
  const systems = page.getByRole('group', { name: 'Choose system' });
  await expect(page.locator('#system-formula .katex')).toBeVisible();
  const before = [await top('#system-choices'), await top('.calculator-plots')];
  for (const name of ['RLC low-pass', 'RLC band-pass', 'Ideal delay', 'RC high-pass']) {
    await systems.getByRole('button', { name }).click();
    expect(Math.abs(await top('#system-choices') - before[0])).toBeLessThanOrEqual(2);
    expect(Math.abs(await top('.calculator-plots') - before[1])).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator('#system-formula .katex')).toBeVisible();
  const phone = [await top('#system-choices'), await top('#calc-omega')];
  for (const name of ['RLC low-pass', 'RLC band-pass', 'Ideal delay', 'RC high-pass']) {
    await systems.getByRole('button', { name }).click();
    expect(Math.abs(await top('#system-choices') - phone[0]), name).toBeLessThanOrEqual(2);
    expect(Math.abs(await top('#calc-omega') - phone[1]), name).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(lesson('fourier-synthesis'));
  const places = [await left('#series-component'), await left('#series-focus')];
  await expect(page.locator('#series-focus')).toBeDisabled();
  await page.locator('#series-component').check();
  await expect(page.locator('#series-focus')).toBeEnabled();
  await expect(page.locator('#series-focus-key')).toBeVisible();
  expect([await left('#series-component'), await left('#series-focus')]).toEqual(places);
});

test('sliders have names and speak the value they show', async ({ page }) => {
  for (const chapter of lessons) {
    await page.goto(lesson(chapter));
    // Sliders in closed panels get their values when the panel opens.
    const silent = await page.locator('main input[type=range]').evaluateAll((sliders) => (sliders as HTMLInputElement[])
      .filter((slider) => !slider.closest('[hidden], details'))
      .filter((slider) => !slider.hasAttribute('aria-valuetext')
        || !(slider.labels?.length || slider.ariaLabel || slider.hasAttribute('aria-labelledby'))).map((slider) => slider.outerHTML));
    expect(silent, chapter).toEqual([]);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(lesson('complex-frequency'));
  await expect(page.locator('#helix-omega-value')).toHaveText('4.71 rad/s');
  await expect(page.locator('#helix-omega')).toHaveAttribute('aria-valuetext', '4.71 radians per second');
});

test('system blocks show each stage of the Non-LTI examples', async ({ page, isMobile }) => {
  await page.goto(lesson('lti-fundamentals'));
  await expect(page.getByRole('heading', { name: 'LTI fundamentals', level: 1 })).toBeVisible();
  const superposition = page.locator('.demo');
  await expect(superposition.getByRole('heading', { name: 'Superposition', level: 2 })).toBeVisible();
  await expect(superposition.getByText('Linear system', { exact: true })).toHaveCount(3);
  const [plotHeight, figureHeight] = await superposition.evaluate((node) => [node.querySelector('#combined-output')!.clientHeight, node.clientHeight]);
  expect(plotHeight).toBeGreaterThanOrEqual(80);
  if (!isMobile) expect(figureHeight).toBeLessThanOrEqual(page.viewportSize()!.height);

  const shifted = page.locator('#shift-out .series.plot-orange');
  await expect(shifted).toHaveAttribute('d', /^M/);
  const first = await shifted.getAttribute('d');
  await setRange(page.locator('#shift-delay'), '2.2');
  await expect(shifted).not.toHaveAttribute('d', first!);

  if (isMobile) await page.setViewportSize({ width: 320, height: 650 });
  const contrast = page.getByRole('region', { name: 'Non-LTI example' });
  const settings = contrast.getByRole('combobox', { name: 'System' });
  const changeFirst = contrast.getByRole('group', { name: 'Change first' });
  const systemFirst = contrast.getByRole('group', { name: 'System first' });
  const classification = contrast.locator('[data-system-kind]');
  const stages = contrast.locator('svg.lesson-plot');
  await expect(settings).toHaveValue('square');
  await expect(contrast.getByRole('slider', { name: 'Input scale' })).toHaveValue('2');
  await expect(stages).toHaveCount(5);
  await expect(changeFirst.locator('[data-change]')).toHaveText('Scale ×2');
  await expect(systemFirst.locator('[data-system-name]')).toHaveText('Square');
  await expect(classification).toHaveText(['Nonlinear', 'Nonlinear']);
  await expect(contrast.getByText('Fixed clock', { exact: true })).toBeHidden();
  await expect(changeFirst.getByText('Scaled, then squared', { exact: true })).toBeVisible();
  await expect(systemFirst.getByText('Squared, then scaled', { exact: true })).toBeVisible();

  const traces = contrast.locator('path.series');
  await expect(traces).toHaveCount(5);
  const peaks = await traces.evaluateAll((paths) => paths.map((path) => {
    const heights = Array.from(path.getAttribute('d')!.matchAll(/[ML][-\d.]+ ([-\d.]+)/g), (point) => Number(point[1]));
    return heights[0] - Math.min(...heights);
  }));
  for (const [index, expected] of [1, 2, 4, 1, 2].entries()) {
    expect(peaks[index] / peaks[0]).toBeCloseTo(expected, 1);
  }

  const outputA = contrast.locator('#contrast-a svg');
  const outputB = contrast.locator('#contrast-b svg');
  if (isMobile) {
    expect((await outputA.boundingBox())?.y).toBeCloseTo((await outputB.boundingBox())!.y);
    expect((await outputA.boundingBox())?.x).toBeLessThan((await outputB.boundingBox())!.x);
  } else {
    expect((await outputA.boundingBox())?.x).toBeCloseTo((await outputB.boundingBox())!.x);
    expect((await outputA.boundingBox())?.y).toBeLessThan((await outputB.boundingBox())!.y);
  }

  await settings.selectOption('clock');
  const clockDelay = contrast.getByRole('slider', { name: 'Input delay' });
  await expect(clockDelay).toHaveValue('0.9');
  await expect(changeFirst.getByText('Delayed, then multiplied', { exact: true })).toBeVisible();
  await expect(systemFirst.getByText('Multiplied, then delayed', { exact: true })).toBeVisible();
  await expect(classification).toHaveText(['Linear but time-varying', 'Linear but time-varying']);
  await expect(changeFirst.locator('[data-change]')).toHaveText('Delay 0.9 ms');
  await expect(systemFirst.locator('[data-system-name]')).toHaveText('Multiply by clock');
  await expect(contrast.getByText('Fixed clock', { exact: true })).toBeVisible();
  await expect(contrast.locator('#contrast-input path.plot-reference')).toHaveCount(1);
  await expect(contrast.locator('#contrast-intermediate-a path.plot-reference')).toHaveCount(1);
  await expect(contrast.locator('path.plot-reference')).toHaveCount(2);
  const delayedPulse = contrast.locator('#contrast-intermediate-a path.plot-part-1');
  const clockProduct = contrast.locator('#contrast-intermediate-b path.plot-part-2');
  const beforeDelay = await delayedPulse.getAttribute('d');
  const beforeProduct = await clockProduct.getAttribute('d');
  await setRange(clockDelay, '2.4');
  await expect(delayedPulse).not.toHaveAttribute('d', beforeDelay!);
  await expect(clockProduct).toHaveAttribute('d', beforeProduct!);
  expect(await outputA.locator('path.plot-part-1').getAttribute('d')).not.toBe(await outputB.locator('path.plot-part-2').getAttribute('d'));
  await settings.selectOption('square');
  await expect(contrast.getByRole('slider', { name: 'Input scale' })).toHaveValue('2');
  await expect(contrast.locator('path.plot-reference')).toHaveCount(0);
});

test('one tone exposes live settings and three fixed inputs have independent LTI responses', async ({ page }) => {
  await page.goto(lesson('frequency-response'));
  const system = page.locator('#one-tone .system-box');
  const gain = system.getByRole('slider', { name: 'Gain', exact: true });
  const phase = system.getByRole('slider', { name: 'Phase shift', exact: true });
  const out = page.locator('#tone-output .series.plot-orange');
  const plane = page.getByRole('img', { name: /^Input and output phasors/ });
  const inputArrow = plane.locator('.phasor-shaft.plot-blue');
  const outputArrow = plane.locator('.phasor-shaft.plot-orange');
  await expect(out).toHaveAttribute('d', /^M/);
  await expect(outputArrow).toHaveAttribute('d', /^M/);
  const original = await out.getAttribute('d');
  const originalArrow = await outputArrow.getAttribute('d');
  const fixedArrow = await inputArrow.getAttribute('d');

  await setRange(phase, '90');
  await expect(system.locator('#tone-phase-value')).toHaveText('90°');
  await expect(out).not.toHaveAttribute('d', original!);
  await expect(outputArrow).not.toHaveAttribute('d', originalArrow!);
  await expect(inputArrow).toHaveAttribute('d', fixedArrow!);
  const shiftedWave = await out.getAttribute('d');
  const shiftedArrow = await outputArrow.getAttribute('d');

  await setRange(gain, '1');
  await expect(out).not.toHaveAttribute('d', shiftedWave!);
  await expect(outputArrow).not.toHaveAttribute('d', shiftedArrow!);
  await expect(page.locator('#tone-phasor-value annotation')).toHaveText(String.raw`Y=1\angle 90^\circ`);
  await setRange(phase, '0');
  await expect(outputArrow).toHaveAttribute('d', fixedArrow!);
  await expect(outputArrow).toHaveClass(/plot-component/);
  await expect(page.locator('#tone-status')).toHaveText('The phasors coincide.');

  await setRange(gain, '0');
  await expect(system.locator('#tone-gain-value')).toHaveText('0');
  await expect(outputArrow).toHaveCount(0);
  await expect(plane.locator('circle.stem-dot.plot-orange')).toBeVisible();
  await expect(page.locator('#tone-phasor-value annotation')).toHaveText('Y=0');
  await expect(page.locator('#tone-status')).toContainText('Phase is undefined');
  await expect(page.getByText('The period is 10 µs.', { exact: false })).toHaveCount(0);

  const handle = plane.locator('.phasor-reach');
  await setRange(gain, '0.5');
  await handle.scrollIntoViewIfNeeded();
  const grip = (await handle.boundingBox())!;
  const area = (await plane.boundingBox())!;
  const center = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
  const reach = grip.x + grip.width / 2 - center.x;
  const settings = async () => [await gain.inputValue(), await phase.inputValue()];
  const beforeGrab = await settings();
  await page.mouse.move(grip.x + grip.width / 2 + 12, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 + 12.4, grip.y + grip.height / 2);
  await page.mouse.up();
  const afterGrab = await settings();
  expect(Number(afterGrab[0])).toBeCloseTo(Number(beforeGrab[0]), 1);
  expect(Math.abs(Number(afterGrab[1]) - Number(beforeGrab[1]))).toBeLessThanOrEqual(2);
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(center.x, center.y - 2 * reach, { steps: 6 });
  await page.mouse.up();
  expect(await gain.evaluate((input: HTMLInputElement) => input.valueAsNumber)).toBeCloseTo(1, 1);
  expect(Math.abs(await phase.evaluate((input: HTMLInputElement) => input.valueAsNumber) - 90)).toBeLessThanOrEqual(3);

  const mix = page.locator('#three-tones');
  await expect(mix.getByRole('slider')).toHaveCount(6);
  await expect(mix.getByRole('combobox')).toHaveCount(0);
  await expect(mix.getByRole('img')).toHaveCount(8);

  const toneTwo = mix.locator('#mix-output-2 .series.plot-part-2');
  const toneThree = mix.locator('#mix-output-3 .series.plot-part-3');
  const sum = mix.locator('#mix-output .series.plot-orange');
  const toneTwoInput = mix.locator('#mix-input-2 .series.plot-part-2');
  const inputSum = mix.locator('#mix-input .series.plot-blue');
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
  const toneTwoSettings = mix.getByRole('group', { name: 'Tone 2 LTI settings' });
  const toneGain = toneTwoSettings.getByRole('slider', { name: 'Tone 2 gain' });
  const tonePhase = toneTwoSettings.getByRole('slider', { name: 'Tone 2 phase shift' });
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
  await expect(toneTwoSettings.locator('#mix-phase-2-value')).toHaveText('−55°');
  await setRange(tonePhase, '90');
  await expect(toneTwoSettings.locator('#mix-phase-2-value')).toHaveText('90°');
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

test('a finger drags the output phasor without scrolling the page', async ({ browser, browserName, baseURL }) => {
  test.skip(browserName !== 'chromium', 'Real touch input needs the Chromium protocol.');
  const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(lesson('frequency-response'));
  await page.locator('#tone-phasor-plane').evaluate((plane) => plane.scrollIntoView({ block: 'center' }));
  const plane = (await page.locator('#tone-phasor-plane').boundingBox())!;
  const grip = (await page.locator('.phasor-reach').boundingBox())!;
  const start = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 };
  const end = { x: plane.x + plane.width / 2 - 40, y: plane.y + plane.height / 2 };
  const scrolled = await page.evaluate(() => scrollY);
  const touch = await context.newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  for (let step = 1; step <= 12; step += 1) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{
      x: start.x + (end.x - start.x) * step / 12, y: start.y + (end.y - start.y) * step / 12,
    }] });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const phase = Number(await page.locator('#tone-phase').inputValue());
  expect(180 - Math.abs(phase)).toBeLessThanOrEqual(4);
  expect(await page.evaluate(() => scrollY)).toBe(scrolled);
  await context.close();
});

test('Euler’s formula links the helix sum to the end-on vectors', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(lesson('complex-frequency') + '#euler-formula');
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
  const cosineIdentity = euler.locator('#euler-identity [data-euler-content="cosine"]');
  const sineIdentity = euler.locator('#euler-identity [data-euler-content="sine"]');
  const legend = euler.getByRole('group', { name: 'Traces' });
  const legendTerms = legend.locator('[data-euler-content]:not([hidden]) .katex-mathml annotation');
  await expect(cosineIdentity).toBeVisible();
  await expect(sineIdentity).toBeHidden();
  await expect(cosineIdentity.locator('.katex-mathml annotation')).toHaveText(String.raw`\cos(\omega t)=\dfrac{e^{j\omega t}+e^{-j\omega t}}{2}`);
  await expect(legendTerms).toHaveText([String.raw`e^{j\omega t}/2`, String.raw`e^{-j\omega t}/2`]);
  await expect(legend.getByText('Sum', { exact: true })).toBeVisible();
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
  await expect(endOn.locator('.euler-vector-head.negative')).toHaveCount(1);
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
  await expect(sineIdentity).toBeVisible();
  await expect(cosineIdentity).toBeHidden();
  await expect(sineIdentity.locator('.katex-mathml annotation')).toHaveText(String.raw`\sin(\omega t)=\dfrac{e^{j\omega t}-e^{-j\omega t}}{2j}`);
  await expect(legendTerms).toHaveText([String.raw`e^{j\omega t}/(2j)`, String.raw`-e^{-j\omega t}/(2j)`]);
  await expect(sumTrack).not.toHaveAttribute('d', cosineTrack!);
  await expect(sumCursor).not.toHaveAttribute('cy', cosineHeight!);
  await expect(endOn.locator('.euler-zero.sum-track')).toBeVisible();
  await euler.getByRole('button', { name: 'Step' }).click();
  await expect(time).toHaveValue('0.05');
  await expect(endOn.locator('.euler-vector-head.sum-track')).toBeVisible();
  await cosine.click();
  await expect(cosineIdentity).toBeVisible();
  await expect(sineIdentity).toBeHidden();
  await expect(legendTerms).toHaveText([String.raw`e^{j\omega t}/2`, String.raw`e^{-j\omega t}/2`]);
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
  const camera = euler.getByRole('group', { name: 'Euler helix camera' });
  for (const [label, view] of [['Real', 'real'], ['Imaginary', 'imaginary'], ['End-on', 'end']]) {
    const button = camera.getByRole('button', { name: label, exact: true });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(helixView).toHaveAttribute('data-camera', view);
    await expect(sumTrack).not.toHaveAttribute('d', cosineTrack!);
  }
  await camera.getByRole('button', { name: '3D', exact: true }).click();
  await expect(sumTrack).toHaveAttribute('d', cosineTrack!);
  expect(await endOn.innerHTML()).toBe(endOnBeforeTurning);
});

test('quadrature, Fourier synthesis and the Laplace ROC expose the intended comparisons', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(lesson('complex-frequency'));
  await expect(page.getByRole('heading', { level: 1, name: 'Complex frequency' })).toBeVisible();
  await expect(page.locator('#helix-title')).toContainText('The complex exponential:');
  await expect(page.locator('#helix-title .katex-mathml annotation')).toHaveText(String.raw`e^{j\omega t}`);
  await expect(page.getByRole('heading', { name: 'Distinguishing positive and negative frequency' })).toBeVisible();
  const quadrature = page.locator('#quadrature');
  const stage = quadrature.locator('#carousel');
  const observers = quadrature.getByRole('group', { name: 'Observers' });
  const oneObserver = observers.getByRole('button', { name: 'One observer' });
  const bothObservers = observers.getByRole('button', { name: 'Both observers' });
  const reverse = quadrature.getByRole('button', { name: 'Reverse direction' });
  const sidePoint = stage.locator('[data-observer="side"] .observer-point');
  const orthogonalPoint = stage.locator('[data-observer="orthogonal"] .observer-point');
  const firstSpectrum = quadrature.locator('#observer-cosine-spectrum');
  const secondSpectrum = quadrature.locator('#observer-sine-spectrum');
  const vectorSpectrum = quadrature.locator('#observer-vector-spectrum');
  const sumSpectrum = quadrature.locator('#observer-sum-spectrum');
  const speed = quadrature.getByRole('slider', { name: 'Rotation speed' });
  await expect(oneObserver).toHaveAttribute('aria-pressed', 'true');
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
  await bothObservers.click();
  await expect(bothObservers).toHaveAttribute('aria-pressed', 'true');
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
  await oneObserver.click();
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
  const spectrumPlot = spectrum.locator('svg.scene');
  const marks = spectrumPlot.locator('[data-spectral-line]');
  await expect(signals.getByRole('button')).toHaveCount(3);
  await expect(signals.getByRole('button', { name: 'Three real tones' })).toHaveCount(0);
  await expect(activeSignal).toHaveText('Complex exponential');
  await expect(marks).toHaveCount(1);
  await expect(spectrum.locator('.inspector')).toHaveCount(0);
  await expect(spectrum.locator('#spectrum-gesture, #spectrum-meaning')).toHaveCount(0);
  await expect(page.locator('#time-component')).toHaveCount(0);
  await signals.getByRole('button', { name: 'Sine', exact: true }).press('Space');
  await expect(activeSignal).toHaveText('Sine');
  await expect(marks).toHaveCount(2);
  await expect(spectrum.getByRole('group', { name: 'Signed frequency' })).toHaveCount(0);
  await expect(spectrum.locator('.phase-scale .katex-mathml annotation')).toHaveText([
    String.raw`-\pi`, String.raw`-\pi/2`, '0', String.raw`\pi/2`, String.raw`\pi`,
  ]);
  const frequency = spectrum.getByRole('slider', { name: 'Frequency |ω|' });
  const phase = spectrum.getByRole('slider', { name: 'Phase', exact: true });
  const magnitude = spectrum.getByRole('slider', { name: 'Magnitude |cₖ|' });
  const coordinates = spectrum.getByRole('group', { name: 'Coefficient coordinates' });
  const negativeLine = spectrumPlot.locator('[data-spectral-line="0"]');
  const negativeShaft = negativeLine.locator('.spectral-shaft');
  await spectrumPlot.press('Enter');
  await expect(phase).toHaveValue('90');
  await expect(phase).toHaveAttribute('aria-valuetext', 'π/2 radians');
  const shaftBeforeFrequency = await negativeShaft.getAttribute('d');
  await frequency.press('End');
  await expect(frequency).toHaveValue('18');
  await expect(negativeLine).toHaveClass(/selected/);
  await expect(negativeShaft).not.toHaveAttribute('d', shaftBeforeFrequency!);
  const shaftBeforePhase = await negativeShaft.getAttribute('d');
  await phase.press('Home');
  await expect(phase).toHaveAttribute('aria-valuetext', '−π radians');
  await expect(negativeShaft).not.toHaveAttribute('d', shaftBeforePhase!);
  const shaftBeforeMode = await negativeShaft.getAttribute('d');
  await coordinates.getByRole('button', { name: 'Real / imaginary' }).click();
  await expect(phase).toBeHidden();
  const real = spectrum.getByRole('slider', { name: 'Real part Re cₖ' });
  const imaginary = spectrum.getByRole('slider', { name: 'Imaginary part Im cₖ' });
  await expect(real).toHaveAttribute('aria-valuetext', '−0.5');
  await expect(imaginary).toHaveAttribute('aria-valuetext', '0');
  await expect(negativeShaft).toHaveAttribute('d', shaftBeforeMode!);
  await setRange(real, '0.4');
  await setRange(imaginary, '0.3');
  await spectrumPlot.press('Enter');
  await expect(imaginary).toHaveAttribute('aria-valuetext', '−0.3');
  await coordinates.getByRole('button', { name: 'Magnitude / phase' }).click();
  await expect(magnitude).toHaveAttribute('aria-valuetext', '0.5');
  await expect(phase).toHaveAttribute('aria-valuetext', '−0.65 radians');
  const shaftBeforeMagnitude = await negativeShaft.getAttribute('d');
  await setRange(magnitude, '0.8');
  await expect(negativeShaft).not.toHaveAttribute('d', shaftBeforeMagnitude!);
  await negativeLine.click();
  await expect(phase).toHaveAttribute('aria-valuetext', '0.65 radians');
  await signals.getByRole('button', { name: 'Sine', exact: true }).click();
  await expect(negativeLine).toHaveClass(/selected/);

  await page.goto(lesson('fourier-synthesis'));
  const sum = page.locator('#series-time .plot-blue.series');
  await expect(sum).toHaveAttribute('d', /^M/);
  const startingSum = await sum.getAttribute('d');
  await setRange(page.locator('#series-count'), '15');
  await expect(sum).not.toHaveAttribute('d', startingSum!);
  await page.getByText('Show scaled envelope').click();
  await expect(page.locator('#train-spectrum .axis-caption').last()).toHaveText('Raw cₖ');
  await page.locator('#band-example').selectOption('burst');
  const burstSpectrum = page.locator('#band-spectrum');
  await expect(burstSpectrum.locator('path.series.plot-blue')).toHaveAttribute('d', /^M/);
  await page.getByText('Show all-time limit').click();
  await expect(burstSpectrum.locator('path.series.plot-blue')).toHaveCount(0);
  // Each impulse has a shaft and an arrowhead.
  await expect(burstSpectrum.locator('path.stem.plot-blue')).toHaveCount(4);

  await page.goto(lesson('fourier-to-laplace'));
  await expect(page.locator('#helix-title')).toContainText('Complex exponential with growth/decay:');
  await expect(page.locator('#helix-title .katex-mathml annotation')).toHaveText(String.raw`e^{st}=e^{\sigma t}e^{j\omega t}`);
  const weight = page.getByRole('region', { name: 'Why weight a signal?' });
  const sigma = weight.getByRole('slider', { name: 'Weighting σ' });
  const end = weight.getByRole('slider', { name: 'Observation end' });
  const input = weight.locator('#laplace-step-input path.series');
  const weighted = weight.locator('#step-weights');
  const area = weight.locator('#step-accumulation svg');
  const slice = weight.locator('#laplace-spectrum');
  await expect(sigma).toHaveValue('0');
  await expect(weight.locator('#step-limit-status')).toHaveText('No finite limit');
  await expect(weighted.locator('.step-area-strip')).toHaveCount(3);
  await expect(area).toHaveAccessibleName(/Area 3\. No finite limit/);
  await expect(slice).toBeHidden();
  await expect(input).toHaveAttribute('d', /^M/);
  const original = await input.getAttribute('d');

  if (!isMobile) {
    const grip = weighted.locator('.plot-cursor-grip');
    await grip.scrollIntoViewIfNeeded();
    const box = (await grip.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 22, box.y + box.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect.poll(async () => Number(await end.inputValue())).toBeGreaterThan(3);
  }

  await setRange(end, '7');
  await expect(weighted.locator('.step-area-strip')).toHaveCount(7);
  await expect(area).toHaveAccessibleName(/Area 7\. No finite limit/);
  await expect(weight.locator('#step-area-value')).toHaveText('Area 7 · No finite limit');
  await setRange(sigma, '1');
  await expect(weight.locator('#step-limit-status')).toHaveText('Finite limit');
  await expect(area).toHaveAccessibleName(/Area approximately 1\. Approaches 1/);
  await expect(weight.locator('#step-area-value')).toHaveText('Area 1 · Limit 1');
  await expect(area.locator('.plot-level')).toHaveAttribute('d', /^M/);
  await expect(input).toHaveAttribute('d', original!);

  await weight.getByText('Frequency slice', { exact: true }).click();
  await expect(slice.locator('.density-surface')).toHaveAttribute('d', /^M/);
  await expect(slice.locator('.density-curve')).not.toHaveCSS('stroke', 'none');
  await expect(weight.locator('#roc-plane .stem-dot')).toBeVisible();
  await setRange(sigma, '0');
  await expect(slice.locator('.panel-unavailable')).toContainText('no ordinary Fourier integral');
  await setRange(sigma, '-0.5');
  await expect(slice.locator('.panel-unavailable')).toContainText('outside');
  await expect(weight.locator('#step-weight-status')).toContainText('exceeds the plot range');
  await expect(weight.locator('#step-limit-status')).toHaveText('No finite limit');
});

test('explorer preserves signal identity on a view switch and reconstructs from a band', async ({ page }) => {
  await page.goto(lesson('transform-explorer'));
  await page.getByText('Mathematical details', { exact: true }).click();
  const formula = page.locator('#explorer-formula .katex-mathml annotation');
  await expect(formula.first()).toHaveText(String.raw`X(j\omega)=W e^{-j\omega t_0}\operatorname{sinc}(\omega W/2)`);
  const trace = page.locator('#explorer-time path.series');
  await expect(trace).toHaveAttribute('d', /^M/);
  const rectangle = await trace.getAttribute('d');
  await page.getByRole('button', { name: 'Magnitude', exact: true }).click();
  const curveHeight = () => page.locator('#explorer-spectrum .density-curve').evaluate((path: SVGPathElement) => path.getBBox().height);
  await setRange(page.locator('#explorer-width'), '2.4');
  await expect(page.locator('#explorer-spectrum .axis-label', { hasText: '2.4' })).toBeVisible();
  const wide = await curveHeight();
  await setRange(page.locator('#explorer-width'), '0.6');
  await expect.poll(async () => wide / await curveHeight()).toBeGreaterThan(3);
  await setRange(page.locator('#explorer-width'), '1');
  await page.getByRole('button', { name: 'Complex', exact: true }).click();
  await page.locator('#explorer-signal').selectOption('cosine');
  await expect(trace).not.toHaveAttribute('d', rectangle!);
  await expect(formula).toHaveText(String.raw`X(j\omega)=2\pi\sum_k c_k\delta(\omega-\omega_k)`);
  const original = await trace.getAttribute('d');
  await page.locator('#explorer-mode').selectOption('laplace');
  await expect(page.locator('#explorer-spectrum .panel-unavailable')).toContainText('no open region');
  await expect(trace).toHaveAttribute('d', original!);
  await expect(page.locator('#explorer-formula')).toContainText('No ordinary');
  await expect(formula).toHaveText('X(s)');
  await page.locator('#explorer-signal').selectOption('causalCosine');
  await expect(formula).toHaveText(String.raw`X(s)=\frac{s}{s^2+\omega_0^2}`);
  await expect(page.locator('#explorer-roc .katex-mathml annotation')).toHaveText(String.raw`\sigma > 0`);
  await expect(page.locator('#explorer-spectrum .density-surface')).toHaveAttribute('d', /^M/);
  await page.locator('#explorer-mode').selectOption('fourier');
  await expect(page.locator('#explorer-formula')).toContainText('No ordinary');
  await expect(formula.first()).toHaveText(String.raw`X(j\omega)`);
  await page.locator('#explorer-signal').selectOption('twoSided');
  await expect(formula.first()).toHaveText(String.raw`X(j\omega)=\frac{2a}{a^2+\omega^2}`);
  await page.locator('#explorer-mode').selectOption('laplace');
  await expect(formula).toHaveText(String.raw`X(s)=\frac{2a}{a^2-s^2}`);
  await expect(page.locator('#explorer-roc .katex-mathml annotation')).toHaveText(String.raw`-1 < \sigma < 1`);
  await page.locator('#explorer-signal').selectOption('rectangle');
  await expect(formula).toHaveText(String.raw`X(s)=W e^{-s t_0}\operatorname{sinhc}(sW/2)`);
  await page.getByText('Reconstruct a selected frequency band').click();
  await expect(page.locator('#reconstruction-spectrum .band')).toBeVisible();
  await expect(page.locator('#reconstruction-time .plot-blue')).toHaveAttribute('d', /^M/);
});

test('calculator keeps the physical waveform, reveals impulses, and loads validated shared settings', async ({ page }) => {
  await page.goto(lesson('calculator'));
  const example = page.getByRole('combobox', { name: 'Example', exact: true });
  const inputPicker = page.locator('.calculator-input-panel').getByRole('combobox', { name: 'Input signal' });
  const inputSettings = page.locator('.calculator-input-settings');
  const systemSettings = page.locator('.calculator-system-settings');
  await expect(example).toHaveValue('default');
  await expect(page.getByRole('button', { name: 'Copy example link' })).toBeVisible();
  await expect(inputPicker).toHaveValue('square');
  await expect(inputSettings.getByRole('slider', { name: /Input angular frequency/ })).toBeVisible();
  await expect(systemSettings.getByRole('slider', { name: /Cutoff angular frequency/ })).toBeVisible();
  const systems = page.getByRole('group', { name: 'Choose system' });
  await expect(systems.locator('button svg')).toHaveCount(5);
  await expect(systems.getByRole('button', { name: 'RC low-pass' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByText('Mathematical details', { exact: true }).click();
  const systemBlock = page.locator('.calculator-system-panel');
  const mode = page.getByRole('combobox', { name: 'Transform for the formula and spectra' });
  const transfer = systemBlock.locator('#system-formula .katex-mathml annotation');
  const product = page.locator('#system-product-formula .katex-mathml annotation');
  await expect(transfer).toHaveText(String.raw`H(j\omega)=\frac{\omega_c}{j\omega+\omega_c}`);
  await expect(product).toHaveText(String.raw`Y(j\omega)=H(j\omega)X(j\omega)`);
  const trace = page.locator('#calc-time-out path.series.plot-orange');
  await expect(trace).toHaveAttribute('d', /^M/);
  await expect(page.locator('#calc-time-in .plot-part-1')).toHaveCount(0);
  await page.getByText('Show selected tone in time plots', { exact: true }).click();
  await expect(page.locator('#calc-time-in .plot-part-1')).toHaveAttribute('d', /^M/);
  const steady = await trace.getAttribute('d');
  await mode.selectOption('laplace');
  await expect(transfer).toHaveText(String.raw`H(s)=\frac{\omega_c}{s+\omega_c}`);
  await expect(product).toHaveText('Y(s)=H(s)X(s)');
  await expect(page.locator('#calculator-input-transform annotation')).toHaveText('X(s)');
  await expect(page.locator('#calculator-output-transform annotation')).toHaveText('Y(s)');
  await expect(page.locator('#calc-spectrum .panel-unavailable')).toContainText('no open region');
  await expect(page.locator('#calc-sigma')).toBeHidden();
  await expect(trace).toHaveAttribute('d', steady!);
  await systems.getByRole('button', { name: 'RLC low-pass' }).click();
  await expect(systemBlock).toContainText('RLC low-pass');
  await expect(example).toHaveValue('custom');
  await expect(systemSettings.getByRole('slider', { name: /Quality factor/ })).toBeVisible();
  await expect(transfer).toHaveText(/^H\(s\)/);
  await mode.selectOption('fourier');
  await expect(transfer).toHaveText(/^H\(j/);
  await example.selectOption('pulse');
  await expect(inputSettings.getByRole('slider', { name: /Pulse width/ })).toBeVisible();
  await expect(systems.getByRole('button', { name: 'RC high-pass' })).toHaveAttribute('aria-pressed', 'true');
  await expect(transfer).toHaveText(String.raw`H(j\omega)=\frac{j\omega}{j\omega+\omega_c}`);
  await page.getByRole('button', { name: 'Show convolution' }).click();
  const convolution = page.locator('#convolution-panel');
  const convolutionToggle = page.locator('#convolution-toggle');
  await expect(convolution).toBeVisible();
  await expect(convolutionToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#convolution-note')).toContainText('impulse contribution');
  await expect(page.locator('#convolution-note .katex-mathml annotation')).toHaveCount(3);
  await expect(page.locator('#convolution-product .negative-area')).toHaveAttribute('d', /^M/);
  await expect(convolution.getByText('Input with flipped+shifted impulse response', { exact: true })).toBeVisible();
  await expect(convolution.getByText('Output', { exact: true })).toBeVisible();
  await expect(convolution.locator('.plot-key .plot-blue')).toBeVisible();
  await expect(convolution.locator('.plot-key .plot-violet')).toBeVisible();
  await expect(page.locator('#convolution-overlap .series.plot-violet')).toHaveAttribute('d', /^M/);
  await expect(page.locator('#convolution-product path.stem.plot-violet')).toHaveCount(2);
  const outputPoint = page.locator('#convolution-output .plot-point');
  const firstPosition = await outputPoint.getAttribute('cx');
  await setRange(page.locator('#convolution-time'), '1.3');
  await expect(outputPoint).not.toHaveAttribute('cx', firstPosition!);
  await expect(page.locator('#convolution-product path.stem.plot-violet')).toHaveCount(0);

  await example.selectOption('impulse');
  await expect(page.locator('#calc-time-out .stem')).toHaveCount(2);
  await expect(convolution).toBeHidden();
  await expect(convolutionToggle).toHaveAccessibleDescription('An impulse picks out one point of the shifted impulse response. Try a pulse or step to see a shaded overlap.');
  await example.selectOption('default');
  await expect(convolution).toBeHidden();
  await expect(convolutionToggle).toHaveAccessibleDescription('This input has no start time. The demo builds the overlap from when the input begins. Try a pulse or step.');
  await page.getByRole('button', { name: 'Try pulse example' }).click();
  await expect(example).toHaveValue('custom');
  await expect(inputPicker).toHaveValue('rectangle');
  await expect(systems.getByRole('button', { name: 'RC low-pass' })).toHaveAttribute('aria-pressed', 'true');
  await expect(convolution).toBeInViewport();
  await page.getByRole('button', { name: 'Hide convolution' }).click();
  await expect(convolution).toBeHidden();
  await example.selectOption('default');
  await mode.selectOption('laplace');
  await page.getByRole('button', { name: 'Try a unit step' }).click();
  await expect(inputPicker).toHaveValue('step');
  await expect(page.locator('#calc-spectrum .density-curve')).toBeVisible();
  await expect(page.locator('#calc-output-spectrum .density-curve')).toBeVisible();
  await mode.selectOption('fourier');
  await page.getByRole('button', { name: 'Use the Laplace transform' }).click();
  await expect(mode).toHaveValue('laplace');
  await expect(page.locator('#calc-spectrum .density-curve')).toBeVisible();
  await expect(page.locator('#calc-spectrum-help')).toBeHidden();
  await setRange(page.locator('#calc-sigma'), '-1');
  await example.selectOption('pulse');
  await expect(page.locator('#calc-sigma')).toHaveValue('0.55');
  await page.goto(lesson('calculator') + '?v=1&input=mixture&system=delay&w=9&d=99&view=fourier');
  await expect(page.locator('#calc-input')).toHaveValue('mixture');
  await expect(page.locator('#calc-omega')).toHaveValue('9');
  await expect(page.locator('#system-delay')).toHaveValue('0.38');
});

test('the fallback example link stays clear of the title', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The examples sit beside the title on wide screens only.');
  await page.setViewportSize({ width: 768, height: 800 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('blocked')) } }));
  await page.goto(lesson('calculator'));
  await page.getByRole('button', { name: 'Copy example link' }).click();
  const link = page.getByRole('textbox', { name: 'Example link' });
  await expect(link).toHaveValue(/input=square&system=rcLow/);
  const title = (await page.locator('h1').boundingBox())!;
  const example = (await page.locator('.calculator-example').boundingBox())!;
  expect((await link.boundingBox())!.y).toBeGreaterThanOrEqual(Math.max(title.y + title.height, example.y + example.height));
});

test('calculator spectra share the actual camera, amplitude scale and signed frequency', async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 650 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(lesson('calculator'));
  const input = page.locator('#calc-spectrum svg.scene');
  const output = page.locator('#calc-output-spectrum svg.scene');
  const camera = page.getByRole('group', { name: 'Shared spectrum camera' });
  const frequencyStatus = page.locator('#calculator-spectrum-status');
  await expect(page.getByText('Shared frequency', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Compare selected vectors', { exact: true })).toHaveCount(0);
  await expect(input.locator('.spectral-mark.selected.positive')).toBeVisible();
  await expect(output.locator('.spectral-mark.selected')).toBeVisible();
  await expect(page.locator('#system-impulse path.series.plot-violet')).toBeVisible();
  await expect(page.locator('#system-magnitude path.series.plot-violet')).toBeVisible();
  await expect(page.locator('#system-phase path.series.plot-violet')).toBeVisible();

  await camera.getByRole('button', { name: 'End-on' }).click();
  await expect(input).toHaveAttribute('data-camera', 'end');
  await expect(output).toHaveAttribute('data-camera', 'end');
  const shaftLength = (plot: Locator) => plot.locator('.selected .spectral-shaft')
    .evaluate((shaft: SVGPathElement) => shaft.getTotalLength());
  await expect.poll(async () => (await shaftLength(output)) / (await shaftLength(input)))
    .toBeCloseTo(8 / Math.hypot(8, 6.3), 2);

  const inputAxis = input.locator('.scene-axis').first();
  const outputAxis = output.locator('.scene-axis').first();
  const before = await inputAxis.getAttribute('d');
  await output.press('ArrowRight');
  await expect(input).toHaveAttribute('data-camera', 'custom');
  await expect(output).toHaveAttribute('data-camera', 'custom');
  await expect(inputAxis).not.toHaveAttribute('d', before!);
  await expect(outputAxis).toHaveAttribute('d', (await inputAxis.getAttribute('d'))!);

  await input.press('PageDown');
  await expect(frequencyStatus).toHaveText('Selected frequency −6.3 rad/s');
  await expect(input.locator('.selected.negative')).toBeVisible();
  await expect(output.locator('.selected.negative')).toBeVisible();
  const stepper = page.getByRole('group', { name: 'Selected frequency' });
  await expect(stepper.locator('output')).toHaveText('−6.3 rad/s');
  await stepper.getByRole('button', { name: 'Next frequency' }).click();
  await expect(stepper.locator('output')).toHaveText('6.3 rad/s');
  await expect(output.locator('.selected.positive')).toBeVisible();
  await stepper.getByRole('button', { name: 'Previous frequency' }).click();
  await expect(frequencyStatus).toHaveText('Selected frequency −6.3 rad/s');
  await expect(input.locator('.selected.negative')).toBeVisible();
  const selected = await input.locator('.selected').getAttribute('data-spectral-line');
  await expect(output.locator('.selected')).toHaveAttribute('data-spectral-line', selected!);
  const positive = output.locator('.spectral-mark.positive').first();
  const fromOutput = await positive.getAttribute('data-spectral-line');
  await positive.locator('.hit-line, .hit-circle').dispatchEvent('click');

  await expect(output.locator('.selected')).toHaveAttribute('data-spectral-line', fromOutput!);
  await expect(input.locator('.selected')).toHaveAttribute('data-spectral-line', fromOutput!);

  await page.locator('#calc-preset').selectOption('impulse');
  await page.locator('#calc-mode').selectOption('laplace');
  await setRange(page.locator('#system-omega'), String(Math.log10(2)));
  await setRange(page.locator('#calc-sigma'), '-5');
  await expect(input).toBeVisible();
  await expect(output).toBeHidden();
  await expect(page.locator('#calc-output-spectrum .panel-unavailable')).toContainText('outside the system ROC');
  const inputSample = input.locator('.sample-point');
  const initialSample = await inputSample.getAttribute('cx');
  await input.press('PageDown');
  await expect(frequencyStatus).toHaveText('Selected frequency 6 rad/s');
  await expect(inputSample).not.toHaveAttribute('cx', initialSample!);
  const currentSample = await inputSample.getAttribute('cx');
  await setRange(page.locator('#calc-sigma'), '0.55');
  await expect(output.locator('.sample-point')).toBeVisible();
  await expect(inputSample).toHaveAttribute('cx', currentSample!);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('calculator switches its center plot between Bode and the complex transfer function', async ({ page }) => {
  await page.goto(lesson('calculator'));
  const view = page.getByRole('combobox', { name: 'System plot' });
  const transfer = page.locator('#calculator-system-spectrum');
  const bode = page.locator('#calculator-bode');
  await expect(bode).toBeVisible();
  await expect(transfer).toBeHidden();
  await expect(page.getByText('Example component values', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Numerical details', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Inspect frequency', { exact: true })).toHaveCount(0);

  await view.selectOption('transfer');
  await expect(bode).toBeHidden();
  await expect(transfer.locator('.density-curve')).toBeVisible();
  await expect(page.locator('#calc-spectrum svg')).toBeVisible();
  await expect(page.locator('#calc-output-spectrum svg')).toBeVisible();
  const probe = transfer.locator('.sample-point');
  const initial = await probe.getAttribute('cx');
  await page.locator('#calc-spectrum svg').press('PageDown');
  await expect(probe).not.toHaveAttribute('cx', initial!);

  await page.locator('#calc-mode').selectOption('laplace');
  await expect(page.locator('#calc-spectrum .panel-unavailable')).toBeVisible();
  await expect(transfer.locator('.density-curve')).toBeVisible();
  await page.getByRole('button', { name: 'Real', exact: true }).click();
  await expect(transfer.locator('svg')).toHaveAttribute('data-camera', 'real');
  await setRange(page.locator('#system-omega'), '0');
  await setRange(page.locator('#calc-sigma'), '-5');
  await expect(transfer.locator('.panel-unavailable')).toBeVisible();
  await view.selectOption('bode');
  await expect(transfer).toBeHidden();
  await expect(bode.locator('#system-magnitude path.series.plot-violet')).toBeVisible();
});

test('calculator spans low and high cutoff and natural frequencies while keeping old shared links', async ({ page }) => {
  await page.goto(lesson('calculator') + '?v=1&wc=9.5');
  const range = page.locator('#system-omega');
  const readout = page.locator('#system-omega-value');
  const bode = page.locator('#system-magnitude');
  const systems = page.getByRole('group', { name: 'Choose system' });
  await expect(readout).toHaveText('9.5 rad/s');

  for (const name of ['RC low-pass', 'RC high-pass', 'RLC low-pass', 'RLC band-pass']) {
    await systems.getByRole('button', { name }).click();
    await setRange(range, '-2');
    await expect(readout).toHaveText('0.01 rad/s');
    await expect(bode.getByText('0.001', { exact: true })).toBeVisible();
    await setRange(range, '3');
    await expect(readout).toHaveText('1,000 rad/s');
    await expect(bode.getByText('10k', { exact: true })).toBeVisible();
    await expect(page.locator('#system-impulse .series')).toHaveAttribute('d', /^M/);
  }

  await page.locator('#calc-preset').selectOption('pulse');
  await systems.getByRole('button', { name: 'RC low-pass' }).click();
  await setRange(range, '3');
  await page.getByRole('button', { name: 'Show convolution' }).click();
  const product = page.locator('#convolution-product .band');
  await expect(product).toBeVisible();
  await expect.poll(() => product.evaluate((area: SVGPathElement) => area.getBBox().height)).toBeGreaterThan(5);

  await page.goto(lesson('calculator') + '?v=1&wc=1000');
  await expect(readout).toHaveText('1,000 rad/s');
  await systems.getByRole('button', { name: 'Ideal delay' }).click();
  await expect(range).toBeHidden();
});
