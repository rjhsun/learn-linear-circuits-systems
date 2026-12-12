import 'katex/dist/katex.min.css';
import { combineLinear, evaluateLinear } from './math/linear-signal';
import type { LinearSignal } from './math/linear-signal';
import { rcLowPass } from './math/rc-low-pass';
import { setTrace, tracePath } from './visualization/time-plot';
import type { TimePoint } from './visualization/time-plot';

import { durationSeconds, tauSeconds, firstPulse, secondPulse } from './superposition-model';

const firstResponse = rcLowPass(firstPulse, tauSeconds);
const secondResponse = rcLowPass(secondPulse, tauSeconds);

function sampleInput(signal: LinearSignal): TimePoint[] {
  const points: TimePoint[] = [{ seconds: 0, value: evaluateLinear(signal, 0) }];
  let previous = { startSeconds: 0, value: points[0].value, slopePerSecond: 0 };
  for (const piece of signal) {
    // Repeat time at a discontinuity to draw its instantaneous transition.
    points.push({
      seconds: piece.startSeconds,
      value: previous.value + previous.slopePerSecond * (piece.startSeconds - previous.startSeconds),
    });
    points.push({ seconds: piece.startSeconds, value: piece.value });
    previous = piece;
  }
  points.push({ seconds: durationSeconds, value: evaluateLinear(signal, durationSeconds) });
  return points;
}

const sampleTimes = [...new Set([
  ...Array.from({ length: 241 }, (_, index) => durationSeconds * index / 240),
  ...[...firstPulse, ...secondPulse].map((piece) => piece.startSeconds),
])].sort((before, after) => before - after);

function sampleResponse(response: (t: number) => number): TimePoint[] {
  return sampleTimes.map((seconds) => ({ seconds, value: response(seconds) }));
}

function required<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error('Missing superposition element ' + selector);
  return element;
}

function draw(plot: HTMLElement, trace: string, points: TimePoint[]): void {
  setTrace(plot, trace, tracePath(points, durationSeconds));
}

const a = required<HTMLInputElement>('#weight-a');
const b = required<HTMLInputElement>('#weight-b');
const aValue = required<HTMLOutputElement>('#weight-a-value');
const bValue = required<HTMLOutputElement>('#weight-b-value');
const combinedInput = required<HTMLElement>('#combined-input');
const combinedOutput = required<HTMLElement>('#combined-output');
const description = required<HTMLElement>('#response-description');

const weights = new Intl.NumberFormat('en', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const formatWeight = (value: number) => weights.format(value).replace('-', '−');

const firstSamples = sampleResponse(firstResponse);
const secondSamples = sampleResponse(secondResponse);
const firstInputSamples = sampleInput(firstPulse);
const secondInputSamples = sampleInput(secondPulse);
const firstOutput = required<HTMLElement>('#first-output');
const secondOutput = required<HTMLElement>('#second-output');
draw(required('#first-input'), 'main', firstInputSamples);
draw(firstOutput, 'reference', firstInputSamples);
draw(firstOutput, 'main', firstSamples);
draw(required('#second-input'), 'main', secondInputSamples);
draw(secondOutput, 'reference', secondInputSamples);
draw(secondOutput, 'main', secondSamples);

function render(): void {
  const left = a.valueAsNumber;
  const right = b.valueAsNumber;
  aValue.value = formatWeight(left);
  bValue.value = formatWeight(right);

  const input = combineLinear(firstPulse, secondPulse, left, right);
  const response = rcLowPass(input, tauSeconds);
  const inputSamples = sampleInput(input);
  draw(combinedInput, 'main', inputSamples);
  draw(combinedOutput, 'reference', inputSamples);

  draw(combinedOutput, 'first', firstSamples.map(({ seconds, value }) => ({ seconds, value: left * value })));
  draw(combinedOutput, 'second', secondSamples.map(({ seconds, value }) => ({ seconds, value: right * value })));
  draw(combinedOutput, 'main', sampleResponse(response));
}

function describeResponse(): void {
  const left = a.valueAsNumber;
  const right = b.valueAsNumber;
  if (left === 0 && right === 0) {
    description.textContent = 'Both weights are zero. The combined input and output are flat.';
  } else if (left === -right) {
    description.textContent = 'The input pulses cancel where their flat sections overlap. The output retains the decaying response to the earlier input.';
  } else {
    description.textContent = 'The solid output adds the two dashed responses at each instant. Weight A is '
      + formatWeight(left) + ' and weight B is ' + formatWeight(right) + '.';
  }
}

for (const slider of [a, b]) {
  slider.addEventListener('input', render);
  slider.addEventListener('change', describeResponse);
}

required('#reset-weights').addEventListener('click', () => {
  a.value = a.defaultValue;
  b.value = b.defaultValue;
  render();
  describeResponse();
});

render();
