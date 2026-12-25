import { expect, test } from '@playwright/test';

const root = '/learn-linear-circuits-systems/';
const lesson = root;

test('loads from the project path and keeps reference traces fixed when either weight changes', async ({ page, baseURL }) => {
  const origin = new URL(lesson, baseURL).origin;
  const errors: string[] = [];
  const unexpectedRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    const url = request.url();
    if (new URL(url).origin !== origin) unexpectedRequests.push(url);
  });

  const response = await page.goto(lesson);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'Superposition' })).toBeVisible();
  const first = page.locator('#first-output [data-trace=main]');
  const second = page.locator('#second-output [data-trace=main]');
  const input = page.locator('#combined-input [data-trace=main]');
  const output = page.locator('#combined-output [data-trace=main]');
  await expect(output).toHaveAttribute('d', /^M/);

  const initialFirst = await first.getAttribute('d');
  const initialSecond = await second.getAttribute('d');
  const initialInput = await input.getAttribute('d');
  const initialOutput = await output.getAttribute('d');
  const weightA = page.getByRole('slider', { name: 'First pulse A' });
  const weightB = page.getByRole('slider', { name: 'Second pulse B' });
  await weightA.press('ArrowLeft');
  await expect(weightA).toHaveValue('0.95');
  await expect(output).not.toHaveAttribute('d', initialOutput!);
  await expect(input).not.toHaveAttribute('d', initialInput!);
  const afterA = await output.getAttribute('d');
  await weightB.press('ArrowRight');
  await expect(weightB).toHaveValue('0.7');
  await expect(output).not.toHaveAttribute('d', afterA!);
  await expect(first).toHaveAttribute('d', initialFirst!);
  await expect(second).toHaveAttribute('d', initialSecond!);

  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(output).toHaveAttribute('d', initialOutput!);
  await expect(input).toHaveAttribute('d', initialInput!);

  const explanation = page.locator('#superposition .math-details');
  await explanation.getByText('Mathematical details', { exact: true }).click();
  await expect(explanation.locator('.math-body .katex-display').first()).toBeVisible();
  await expect(explanation.locator('.math-body .katex-mathml')).not.toHaveCount(0);
  expect(errors).toEqual([]);
  expect(unexpectedRequests).toEqual([]);
});

test('shifts the two pulses independently and resets their timing', async ({ page }) => {
  await page.goto(lesson + '#superposition');
  const firstInput = page.locator('#first-input [data-trace=main]');
  const firstResponse = page.locator('#first-output [data-trace=main]');
  const secondInput = page.locator('#second-input [data-trace=main]');
  const secondResponse = page.locator('#second-output [data-trace=main]');
  const sum = page.locator('#combined-output [data-trace=main]');
  const secondComponent = page.locator('#combined-output [data-trace=second]');
  await expect(sum).toHaveAttribute('d', /^M/);
  const before = await Promise.all(
    [firstInput, firstResponse, secondInput, secondResponse, sum, secondComponent].map((trace) => trace.getAttribute('d')),
  );
  const shiftA = page.getByRole('slider', { name: 'First pulse time shift' });
  const shiftB = page.getByRole('slider', { name: 'Second pulse time shift' });
  await shiftA.press('ArrowLeft');
  await expect(shiftA).toHaveValue('-0.1');
  await expect(firstInput).not.toHaveAttribute('d', before[0]!);
  await expect(firstResponse).not.toHaveAttribute('d', before[1]!);
  await expect(secondInput).toHaveAttribute('d', before[2]!);
  await expect(secondResponse).toHaveAttribute('d', before[3]!);
  await expect(sum).not.toHaveAttribute('d', before[4]!);
  await expect(secondComponent).toHaveAttribute('d', before[5]!);

  const shiftedFirst = await firstResponse.getAttribute('d');
  await shiftB.press('ArrowRight');
  await expect(shiftB).toHaveValue('0.1');
  await expect(secondInput).not.toHaveAttribute('d', before[2]!);
  await expect(secondResponse).not.toHaveAttribute('d', before[3]!);
  await expect(secondComponent).not.toHaveAttribute('d', before[5]!);
  await expect(firstResponse).toHaveAttribute('d', shiftedFirst!);

  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(shiftA).toHaveValue('0');
  await expect(shiftB).toHaveValue('0');
  await expect(firstInput).toHaveAttribute('d', before[0]!);
  await expect(secondInput).toHaveAttribute('d', before[2]!);
  await expect(sum).toHaveAttribute('d', before[4]!);
});

test('supports light, dark and system colors across reloads and local chapter links', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto(lesson);
  const theme = page.getByRole('combobox', { name: 'Color theme' });
  const html = page.locator('html');
  await expect(theme).toHaveValue('system');
  const systemPage = await html.evaluate((element) => getComputedStyle(element).backgroundColor);

  await theme.selectOption('light');
  await expect(html).toHaveAttribute('data-theme', 'light');
  expect(await html.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 255, 255)');
  await page.reload();
  await expect(theme).toHaveValue('light');
  await theme.selectOption('dark');
  expect(await html.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(systemPage);

  const menu = page.locator('.course-header summary');
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation', { name: 'Course' }).getByRole('link', { name: 'Frequency response' }).click();
  await expect(page).toHaveURL(new RegExp(root + 'lessons/frequency-response/$'));
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('link', { name: 'Linear Circuits & Systems', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(root + '$'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('the paired plots stay aligned on narrow screens and the slider responds to touch', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Touch check uses the mobile test project.');
  await page.setViewportSize({ width: 320, height: 650 });
  await page.goto(lesson);
  const left = await page.locator('#combined-input').boundingBox();
  const right = await page.locator('#combined-output').boundingBox();
  expect(left?.y).toBe(right?.y);
  expect(left?.width).toBeCloseTo(right?.width ?? 0, 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const slider = page.getByRole('slider', { name: 'First pulse A' });
  await slider.tap({ position: { x: 12, y: 20 } });
  await expect(slider).not.toHaveValue('1');
});
