import 'katex/dist/katex.min.css';
import { phase, magnitude, tau } from '../math/complex';
import { makeSystem } from '../math/systems';
import { mountPlot } from '../visualization/lesson-plot';
import { controls, displayNumber, element } from './dom';

const one = element<HTMLElement>(document, '#one-tone');
const gain = element<HTMLInputElement>(one, '#tone-gain');
const shift = element<HTMLInputElement>(one, '#tone-phase');
const gainValue = element<HTMLOutputElement>(one, '#tone-gain-value');
const phaseValue = element<HTMLOutputElement>(one, '#tone-phase-value');
const status = element<HTMLElement>(one, '#tone-status');
const source = mountPlot(element(one, '#tone-input'), 'One steady sinusoidal input');
const filtered = mountPlot(element(one, '#tone-output'), 'Gain and phase shifted output with input as a reference');
const oneTone = (t: number) => Math.sin(tau * t);
const singleTime = { x: [0, 2.8] as const, y: [-1.7, 1.7] as const, guides: [1, 2] };

source.update({ ...singleTime, traces: [{ evaluate: oneTone, className: 'plot-blue' }] });
controls(one, () => {
  const ratio = gain.valueAsNumber;
  const degrees = shift.valueAsNumber;
  gainValue.value = displayNumber(ratio);
  phaseValue.value = displayNumber(degrees) + '°';
  filtered.update({ ...singleTime, traces: [
    { evaluate: oneTone, className: 'plot-reference' },
    { evaluate: (t) => ratio * Math.sin(tau * t + degrees * Math.PI / 180), className: 'plot-orange' },
  ] });
  status.textContent = ratio === 0 ? 'Zero output. Phase is undefined.' : '';
  status.hidden = ratio !== 0;
});

const mix = element<HTMLElement>(document, '#three-tones');
const phaseOnly = element<HTMLButtonElement>(mix, '#phase-only');
const tones = [...mix.querySelectorAll<HTMLInputElement>('[data-input-level]')].map((level, index) => {
  const order = index + 1;
  return {
    level,
    inputPhase: element<HTMLInputElement>(mix, '#mix-phase-' + order),
    phaseReadout: element<HTMLOutputElement>(mix, '#mix-phase-' + order + '-value'),
    omega: tau * order, color: ['plot-blue', 'plot-orange', 'plot-violet'][index],
    input: mountPlot(element(mix, '#mix-input-' + order), 'Tone ' + order + ' input waveform'),
    output: mountPlot(element(mix, '#mix-output-' + order), 'Tone ' + order + ' output waveform'),
  };
});
const inputSum = mountPlot(element(mix, '#mix-input'), 'Sum of the three input waveforms');
const outputSum = mountPlot(element(mix, '#mix-output'), 'Sum of the three individually filtered waveforms');
const time = { x: [0, 2] as const, y: [-1.11, 1.11] as const };
const mixTime = { ...time, y: [-3.08, 3.08] as const };
const cutoff = 1.35 * tau;
const circuit = makeSystem('rcLow', { omega: cutoff, quality: 1, delay: 0 });
let onlyPhase = false;

function drawMix() {
  const shapes = tones.map(({ level, inputPhase, phaseReadout, omega, color, input, output }) => {
    const amplitude = level.valueAsNumber;
    const degrees = inputPhase.valueAsNumber;
    const radians = degrees * Math.PI / 180;
    phaseReadout.value = displayNumber(degrees) + '°';
    const response = circuit.transfer({ re: 0, im: omega });
    const gain = onlyPhase ? 1 : magnitude(response);
    const angle = onlyPhase ? -2 * Math.atan(omega / cutoff) : phase(response)!;
    const before = (t: number) => amplitude * Math.sin(omega * t + radians);
    const after = (t: number) => amplitude * gain * Math.sin(omega * t + radians + angle);
    input.update({ ...time, traces: [{ evaluate: before, className: color }] });
    output.update({ ...time, traces: [
      { evaluate: before, className: 'plot-reference' },
      { evaluate: after, className: color },
    ] });
    return { before, after };
  });
  const before = (t: number) => shapes.reduce((sum, tone) => sum + tone.before(t), 0);
  const after = (t: number) => shapes.reduce((sum, tone) => sum + tone.after(t), 0);
  inputSum.update({ ...mixTime, traces: [{ evaluate: before, className: 'plot-neutral' }] });
  outputSum.update({ ...mixTime, traces: [
    { evaluate: before, className: 'plot-reference' },
    { evaluate: after, className: 'plot-neutral' },
  ] });
}

phaseOnly.addEventListener('click', () => {
  onlyPhase = !onlyPhase;
  phaseOnly.setAttribute('aria-pressed', String(onlyPhase));
  drawMix();
});
element(mix, '#mix-reset').addEventListener('click', () => {
  for (const { level, inputPhase } of tones) {
    level.value = level.defaultValue;
    inputPhase.value = inputPhase.defaultValue;
  }
  onlyPhase = false;
  phaseOnly.setAttribute('aria-pressed', 'false');
  drawMix();
});
controls(mix, drawMix);
