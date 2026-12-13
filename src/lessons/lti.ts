import 'katex/dist/katex.min.css';
import { firstPulse, tauSeconds } from '../superposition-model';
import { evaluateLinear } from '../math/linear-signal';
import { rcLowPass } from '../math/rc-low-pass';
import { mountPlot } from '../visualization/lesson-plot';
import { controls, displayNumber, element } from './dom';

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
  delayValue.value = displayNumber(delay.valueAsNumber) + ' ms';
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
const parameterLabel = element<HTMLElement>(contrast, 'label:has(#contrast-parameter) .field-title');
const parameterValue = element<HTMLOutputElement>(contrast, '#contrast-parameter-value');
const note = element<HTMLElement>(contrast, '#contrast-note');
const a = mountPlot(element(contrast, '#contrast-a'), 'Output with the change first');
const b = mountPlot(element(contrast, '#contrast-b'), 'Output with the system first');
const pulse = (t: number) => Math.max(0, 1 - Math.abs(t - 0.0045) / 0.0027);
const clock = (t: number) => Math.cos(2 * Math.PI * 210 * t);
function drawContrast() {
  const multiplyByClock = type.value === 'clock';
  const label = multiplyByClock ? 'Input delay' : 'Input scale';
  parameterLabel.firstChild!.textContent = label;
  parameter.setAttribute('aria-label', label);
  for (const item of contrast.querySelectorAll('[data-change]')) item.textContent = multiplyByClock ? 'Delay' : 'Scale by A';
  for (const item of contrast.querySelectorAll('[data-system-name]')) item.textContent = multiplyByClock ? 'Multiply by clock' : 'Square';
  for (const item of contrast.querySelectorAll('[data-system-kind]')) {
    item.textContent = multiplyByClock ? 'Linear but time-varying' : 'Nonlinear';
  }
  for (const item of contrast.querySelectorAll('[data-clock-glyph]')) item.toggleAttribute('hidden', !multiplyByClock);
  for (const item of contrast.querySelectorAll('[data-square-glyph]')) item.toggleAttribute('hidden', multiplyByClock);
  const value = parameter.valueAsNumber;
  parameterValue.value = displayNumber(value) + (multiplyByClock ? ' ms' : '×');
  const d = value / 1_000;
  const traceA = multiplyByClock ? (t: number) => pulse(t - d) * clock(t) : (t: number) => (value * pulse(t)) ** 2;
  const traceB = multiplyByClock ? (t: number) => pulse(t - d) * clock(t - d) : (t: number) => value * pulse(t) ** 2;
  const range = { ...window, y: multiplyByClock ? [-1.1, 1.1] as const : [-0.2, 7] as const };
  a.update({ ...range, traces: [{ evaluate: traceA, className: 'plot-blue' }] });
  b.update({ ...range, traces: [{ evaluate: traceB, className: 'plot-orange' }] });
  note.textContent = multiplyByClock
    ? 'Delay the input. Watch the clock stay fixed.'
    : 'Compare the output scaled by A² with the one scaled by A.';
}
type.addEventListener('change', () => {
  parameter.value = type.value === 'clock' ? '0.9' : '1.5';
  drawContrast();
});
parameter.addEventListener('input', drawContrast);
drawContrast();
