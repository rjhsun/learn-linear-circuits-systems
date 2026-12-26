import 'katex/dist/katex.min.css';
import { firstPulse, tauSeconds } from '../superposition-model';
import { evaluateLinear } from '../math/linear-signal';
import { rcLowPass } from '../math/rc-low-pass';
import { mountPlot } from '../visualization/lesson-plot';
import type { Trace } from '../visualization/lesson-plot';
import { controls, displayNumber, element, showValue } from './dom';

const original = (t: number) => evaluateLinear(firstPulse, t);
const response = rcLowPass(firstPulse, tauSeconds);
const breaks = firstPulse.map((piece) => piece.startSeconds);
const window = { x: [0, 0.014] as const, y: [-0.18, 1.2] as const, xLabel: 't (ms)' };

const shift = element<HTMLElement>(document, '#time-shift');
const delay = element<HTMLInputElement>(shift, '#shift-delay');
const delayValue = element<HTMLOutputElement>(shift, '#shift-delay-value');
const input = mountPlot(element(shift, '#shift-in'), 'Original and delayed rectangular inputs on the same time axis');
const output = mountPlot(element(shift, '#shift-out'), 'Original and delayed RC responses on the same time axis');

controls(shift, () => {
  const seconds = delay.valueAsNumber / 1_000;
  showValue(delay, delayValue, displayNumber(delay.valueAsNumber) + ' ms');
  input.update({ ...window, traces: [
    { evaluate: original, breaks, className: 'plot-reference' },
    { evaluate: (t) => original(t - seconds), breaks: breaks.map((t) => t + seconds), className: 'plot-blue' },
  ] });
  output.update({ ...window, traces: [
    { evaluate: response, className: 'plot-reference' },
    { evaluate: (t) => response(t - seconds), className: 'plot-orange' },
  ] });
});

const contrast = element<HTMLElement>(document, '#contrasts');
const type = element<HTMLSelectElement>(contrast, '#contrast-case');
const parameter = element<HTMLInputElement>(contrast, '#contrast-parameter');
const parameterLabel = element<HTMLElement>(contrast, '#contrast-parameter-label');
const parameterValue = element<HTMLOutputElement>(contrast, '#contrast-parameter-value');
const clockKey = element<HTMLElement>(contrast, '#contrast-clock-key');
const changeBlocks = contrast.querySelectorAll('[data-change]');
const systemBlocks = contrast.querySelectorAll('[data-system-name]');
const changeFirst = element<HTMLElement>(contrast, '[data-order=change-first]');
const systemFirst = element<HTMLElement>(contrast, '[data-order=system-first]');
const classifications = contrast.querySelectorAll('[data-system-kind]');
const sharedInput = mountPlot(element(contrast, '#contrast-input'), 'Shared triangular input');
const changed = mountPlot(element(contrast, '#contrast-intermediate-a'), 'Intermediate waveform after the change');
const transformed = mountPlot(element(contrast, '#contrast-intermediate-b'), 'Intermediate waveform after the system');
const a = mountPlot(element(contrast, '#contrast-a'), 'Output A: change, then system');
const b = mountPlot(element(contrast, '#contrast-b'), 'Output B: system, then change');

const pulseCenter = 0.0045;
const pulseHalfWidth = 0.0027;
const pulseBreaks = [pulseCenter - pulseHalfWidth, pulseCenter, pulseCenter + pulseHalfWidth];
const pulse = (t: number) => Math.max(0, 1 - Math.abs(t - pulseCenter) / pulseHalfWidth);
const clock = (t: number) => Math.cos(2 * Math.PI * 210 * t);
const clockTrace: Trace = { evaluate: clock, className: 'plot-reference' };
type Waveform = (t: number) => number;
const defaultScale = 2;
const defaultDelay = 0.9;

function drawContrast() {
  const clockMode = type.value === 'clock';
  const value = parameter.valueAsNumber;
  const formatted = displayNumber(value);
  const delaySeconds = value / 1_000;
  const change = clockMode ? (waveform: Waveform) => (t: number) => waveform(t - delaySeconds)
    : (waveform: Waveform) => (t: number) => value * waveform(t);
  const system = clockMode ? (waveform: Waveform) => (t: number) => waveform(t) * clock(t)
    : (waveform: Waveform) => (t: number) => waveform(t) ** 2;

  parameterLabel.textContent = clockMode ? 'Input delay' : 'Input scale';
  if (clockMode) showValue(parameter, parameterValue, formatted + ' ms');
  else showValue(parameter, parameterValue, '×' + formatted, formatted + ' times');
  for (const block of changeBlocks) block.textContent = clockMode ? 'Delay ' + formatted + ' ms' : 'Scale ×' + formatted;
  for (const block of systemBlocks) block.textContent = clockMode ? 'Multiply by clock' : 'Square';
  for (const label of classifications) label.textContent = clockMode ? 'Linear but time-varying' : 'Nonlinear';
  changeFirst.textContent = clockMode ? 'Delayed, then multiplied' : 'Scaled, then squared';
  systemFirst.textContent = clockMode ? 'Multiplied, then delayed' : 'Squared, then scaled';
  clockKey.hidden = !clockMode;
  for (const plot of [sharedInput, changed]) {
    if (clockMode) plot.svg.setAttribute('aria-describedby', clockKey.id);
    else plot.svg.removeAttribute('aria-describedby');
  }

  const intermediateA = change(pulse);
  const intermediateB = system(pulse);
  const changedBreaks = clockMode ? pulseBreaks.map((t) => t + delaySeconds) : pulseBreaks;
  const range = { ...window, y: clockMode ? [-1.1, 1.1] as const : [-0.18, 1.08 * Math.max(defaultScale ** 2, value ** 2)] as const };
  const overlay = clockMode ? [clockTrace] : [];

  sharedInput.update({ ...range, traces: [...overlay, { evaluate: pulse, breaks: pulseBreaks, className: 'plot-neutral' }] });
  changed.update({ ...range, traces: [...overlay, { evaluate: intermediateA, breaks: changedBreaks, className: 'plot-part-1' }] });
  transformed.update({ ...range, traces: [{ evaluate: intermediateB, breaks: pulseBreaks, className: 'plot-part-2' }] });
  a.update({ ...range, traces: [{ evaluate: system(intermediateA), breaks: changedBreaks, className: 'plot-part-1' }] });
  b.update({ ...range, traces: [{ evaluate: change(intermediateB), breaks: changedBreaks, className: 'plot-part-2' }] });
}

type.addEventListener('change', () => {
  parameter.value = String(type.value === 'clock' ? defaultDelay : defaultScale);
  drawContrast();
});
parameter.addEventListener('input', drawContrast);
drawContrast();
