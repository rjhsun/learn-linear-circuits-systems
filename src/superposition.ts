import 'katex/dist/katex.min.css';
import { showValue } from './lessons/dom';
import { combineLinear, evaluateLinear, shiftLinear } from './math/linear-signal';
import type { LinearSignal } from './math/linear-signal';
import { rcLowPass } from './math/rc-low-pass';
import { durationSeconds, tauSeconds, firstPulse, secondPulse } from './superposition-model';
import { setTrace, tracePath } from './visualization/time-plot';
import type { TimePoint } from './visualization/time-plot';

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

const sampleTimes = Array.from({ length: 281 }, (_, index) => durationSeconds * index / 280);

function sampleResponse(signal: LinearSignal): TimePoint[] {
  const response = rcLowPass(signal, tauSeconds);
  const times = [...new Set([...sampleTimes, ...signal.map((piece) => piece.startSeconds)])]
    .sort((before, after) => before - after);
  return times.map((seconds) => ({ seconds, value: response(seconds) }));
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
const shiftA = required<HTMLInputElement>('#shift-a');
const shiftB = required<HTMLInputElement>('#shift-b');
const shiftAValue = required<HTMLOutputElement>('#shift-a-value');
const shiftBValue = required<HTMLOutputElement>('#shift-b-value');
const firstInput = required<HTMLElement>('#first-input');
const firstOutput = required<HTMLElement>('#first-output');
const secondInput = required<HTMLElement>('#second-input');
const secondOutput = required<HTMLElement>('#second-output');
const combinedInput = required<HTMLElement>('#combined-input');
const combinedOutput = required<HTMLElement>('#combined-output');
const description = required<HTMLElement>('#response-description');

const signedNumbers = new Intl.NumberFormat('en', { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
const formatSigned = (value: number) => signedNumbers.format(value).replace('-', '−');

function drawPulse(signal: LinearSignal, input: HTMLElement, output: HTMLElement): TimePoint[] {
  const inputSamples = sampleInput(signal);
  const responseSamples = sampleResponse(signal);
  draw(input, 'main', inputSamples);
  draw(output, 'reference', inputSamples);
  draw(output, 'main', responseSamples);
  return responseSamples;
}

function render(): void {
  const left = a.valueAsNumber;
  const right = b.valueAsNumber;
  showValue(a, aValue, formatSigned(left));
  showValue(b, bValue, formatSigned(right));
  showValue(shiftA, shiftAValue, formatSigned(shiftA.valueAsNumber) + ' ms');
  showValue(shiftB, shiftBValue, formatSigned(shiftB.valueAsNumber) + ' ms');

  const first = shiftLinear(firstPulse, shiftA.valueAsNumber / 1_000);
  const second = shiftLinear(secondPulse, shiftB.valueAsNumber / 1_000);
  const firstSamples = drawPulse(first, firstInput, firstOutput);
  const secondSamples = drawPulse(second, secondInput, secondOutput);

  const input = combineLinear(first, second, left, right);
  const inputSamples = sampleInput(input);
  draw(combinedInput, 'main', inputSamples);
  draw(combinedOutput, 'reference', inputSamples);
  draw(combinedOutput, 'first', firstSamples.map(({ seconds, value }) => ({ seconds, value: left * value })));
  draw(combinedOutput, 'second', secondSamples.map(({ seconds, value }) => ({ seconds, value: right * value })));
  draw(combinedOutput, 'main', sampleResponse(input));
}

function describeResponse(): void {
  const left = a.valueAsNumber;
  const right = b.valueAsNumber;
  const shifts = 'First pulse shift: ' + shiftAValue.value + '. Second pulse shift: ' + shiftBValue.value + '. ';
  if (left === 0 && right === 0) {
    description.textContent = shifts + 'Both weights are zero. The combined input and output are flat.';
  } else if (left === -right) {
    description.textContent = shifts + 'Opposite weights cancel wherever the inputs have the same height.';
  } else {
    description.textContent = shifts + 'The solid output adds the two dashed responses at each instant. Weight A is '
      + formatSigned(left) + ' and weight B is ' + formatSigned(right) + '.';
  }
}

const sliders = [a, b, shiftA, shiftB];
for (const slider of sliders) {
  slider.addEventListener('input', render);
  slider.addEventListener('change', describeResponse);
}

required('#reset-weights').addEventListener('click', () => {
  for (const slider of sliders) slider.value = slider.defaultValue;
  render();
  describeResponse();
});

render();
