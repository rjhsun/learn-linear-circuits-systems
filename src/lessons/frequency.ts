import 'katex/dist/katex.min.css';
import { tau } from '../math/complex';
import { mountPlot } from '../visualization/lesson-plot';
import { controls, displayNumber, element } from './dom';

const one = element<HTMLElement>(document, '#one-tone');
const gain = element<HTMLInputElement>(one, '#tone-gain');
const shift = element<HTMLInputElement>(one, '#tone-phase');
const units = element<HTMLSelectElement>(one, '#tone-units');
const source = mountPlot(element(one, '#tone-input'), 'One steady sinusoidal input');
const filtered = mountPlot(element(one, '#tone-output'), 'Gain and phase shifted output with input as a reference');
const oneTone = (t: number) => Math.cos(tau * t * 100_000);
const singleTime = { x: [0, 0.000029] as const, y: [-1.7, 1.7] as const, xLabel: 't (µs)', guides: [0, 0.00001, 0.00002] };
source.update({ ...singleTime, traces: [{ evaluate: oneTone, className: 'plot-blue' }] });
controls(one, () => {
  const ratio = gain.valueAsNumber;
  const degrees = shift.valueAsNumber;
  element<HTMLOutputElement>(one, '#tone-gain-value').value = displayNumber(ratio);
  element<HTMLOutputElement>(one, '#tone-phase-value').value = displayNumber(degrees) + '°';
  filtered.update({ ...singleTime, traces: [
    { evaluate: oneTone, className: 'plot-reference' },
    { evaluate: (t) => ratio * Math.cos(tau * t * 100_000 + degrees * Math.PI / 180), className: 'plot-orange' },
  ] });
  element(one, '#tone-status').textContent = ratio === 0
    ? 'The output is zero, so it has no phase or observable period.'
    : (units.value === 'hz' ? '100 kHz' : 'ω = 200,000π rad/s')
      + ' in both plots. The period is 10 µs.';
});

const mix = element<HTMLElement>(document, '#three-tones');
const active = element<HTMLSelectElement>(mix, '#tone-component');
const mixGain = element<HTMLInputElement>(mix, '#mix-gain');
const mixPhase = element<HTMLInputElement>(mix, '#mix-phase');
const inputMix = mountPlot(element(mix, '#mix-input'), 'Three constituent sinusoids and their sum');
const outputMix = mountPlot(element(mix, '#mix-output'), 'Three individually filtered sinusoids and their recombined sum');
const hues = ['plot-blue', 'plot-orange', 'plot-violet'];
const amplitudes = [0.9, 0.53, 0.36];
const settings = amplitudes.map(() => ({ gain: 1, phase: 0 }));
const x = [0, 0.002] as const;
const y = [-3, 3] as const;

function parts(output: boolean) {
  return amplitudes.map((amplitude, index) => (t: number) => amplitude * (output ? settings[index].gain : 1)
    * Math.cos(tau * (index + 1) * 1_000 * t + (output ? settings[index].phase : 0) * Math.PI / 180));
}
const originals = parts(false);
const inputSum = (t: number) => originals.reduce((sum, part) => sum + part(t), 0);
function drawMix() {
  const current = Number(active.value);
  const outputs = parts(true);
  const outputSum = (t: number) => outputs.reduce((sum, part) => sum + part(t), 0);
  const componentTraces = (list: ReturnType<typeof parts>) => list.map((evaluate, index) => ({
    evaluate,
    className: hues[index] + (index === current ? '' : ' plot-component'),
  }));
  inputMix.update({ x, y, xLabel: 't (ms)', traces: [...componentTraces(originals), { evaluate: inputSum, className: 'plot-neutral' }] });
  outputMix.update({ x, y, xLabel: 't (ms)', traces: [
    { evaluate: inputSum, className: 'plot-reference' },
    ...componentTraces(outputs), { evaluate: outputSum, className: 'plot-neutral' },
  ] });
  element<HTMLOutputElement>(mix, '#mix-gain-value').value = displayNumber(settings[current].gain);
  element<HTMLOutputElement>(mix, '#mix-phase-value').value = displayNumber(settings[current].phase) + '°';
  element(mix, '#mix-status').textContent = settings[current].gain === 0
    ? 'The selected constituent is absent from the output.'
    : settings.every((part) => part.gain === 1)
      ? 'All component magnitudes match the input. Any change in shape comes from phase.'
      : 'The output recombines only the original frequencies.';
}

function syncMixControls() {
  mixGain.value = String(settings[Number(active.value)].gain);
  mixPhase.value = String(settings[Number(active.value)].phase);
  drawMix();
}
active.addEventListener('change', syncMixControls);
for (const slider of [mixGain, mixPhase]) slider.addEventListener('input', () => {
  settings[Number(active.value)] = { gain: mixGain.valueAsNumber, phase: mixPhase.valueAsNumber };
  drawMix();
});
for (const [button, phases] of [
  ['#phase-only', [0, -110, 85]],
  ['#mix-reset', [0, 0, 0]],
] as const) {
  element(mix, button).addEventListener('click', () => {
    settings.forEach((_, index) => settings[index] = { gain: 1, phase: phases[index] });
    syncMixControls();
  });
}
drawMix();
