import { magnitude, phase, polar, tau } from '../math/complex';
import { mountPlot } from '../visualization/lesson-plot';
import { mountPhasorPlane } from '../visualization/phasor-plane';
import { controls, displayNumber, element, showValue } from './dom';
import { mathNumber, renderMathText } from './math-text';

const one = element<HTMLElement>(document, '#one-tone');
const gain = element<HTMLInputElement>(one, '#tone-gain');
const shift = element<HTMLInputElement>(one, '#tone-phase');
const gainValue = element<HTMLOutputElement>(one, '#tone-gain-value');
const phaseValue = element<HTMLOutputElement>(one, '#tone-phase-value');
const status = element<HTMLElement>(one, '#tone-status');
const phasorValue = element<HTMLElement>(one, '#tone-phasor-value');
const phasorPlane = element<SVGSVGElement>(one, '#tone-phasor-plane');
const phasors = mountPhasorPlane(phasorPlane, Number(gain.max), (output) => {
  gain.value = String(magnitude(output));
  const angle = phase(output);
  if (angle !== null) shift.value = String(angle * 180 / Math.PI);
  drawTone();
});
const source = mountPlot(element(one, '#tone-input'), 'One steady sinusoidal input');
const filtered = mountPlot(element(one, '#tone-output'), 'Gain and phase shifted output with input as a reference');
const oneTone = (t: number) => Math.sin(tau * t);
const singleTime = { x: [0, 2.8] as const, y: [-1.7, 1.7] as const, guides: [1, 2] };

source.update({ ...singleTime, traces: [{ evaluate: oneTone, className: 'plot-blue' }] });
function drawTone() {
  const ratio = gain.valueAsNumber;
  const degrees = shift.valueAsNumber;
  const radians = degrees * Math.PI / 180;
  const output = polar(ratio, radians);
  showValue(gain, gainValue, displayNumber(ratio));
  showValue(shift, phaseValue, displayNumber(degrees) + '°');
  filtered.update({ ...singleTime, traces: [
    { evaluate: oneTone, className: 'plot-reference' },
    { evaluate: (t) => output.re * oneTone(t) + output.im * Math.cos(tau * t), className: 'plot-orange' },
  ] });
  phasors.update(output, radians);
  const angle = ratio === 0 ? '' : String.raw`\angle ${mathNumber(degrees)}^\circ`;
  renderMathText(phasorValue, String.raw`\(Y=${mathNumber(ratio)}${angle}\)`);
  phasorPlane.setAttribute('aria-label', 'Input and output phasors. Input has magnitude 1 and phase 0 degrees. Output has magnitude '
    + displayNumber(ratio) + (ratio === 0 ? ' and undefined phase.' : ' and phase ' + displayNumber(degrees) + ' degrees.'));
  const message = ratio === 0 ? 'Zero output. Phase is undefined.'
    : ratio === 1 && degrees === 0 ? 'The phasors coincide.' : '';
  if (status.textContent !== message) status.textContent = message;
  status.hidden = message === '';
}
controls(one, drawTone);

const mix = element<HTMLElement>(document, '#three-tones');
const time = { x: [0, 2] as const, y: [-1.5, 1.5] as const };
const mixTime = { ...time, y: [-3.6, 3.6] as const };
const tones = [...mix.querySelectorAll<HTMLElement>('[data-tone]')].map((row, index) => {
  const order = index + 1;
  const omega = tau * order;
  const amplitude = [0.88, 0.72, 0.58][index];
  const color = ['plot-part-1', 'plot-part-2', 'plot-part-3'][index];
  const before = (t: number) => amplitude * Math.sin(omega * t);
  const input = mountPlot(element(row, '#mix-input-' + order), 'Tone ' + order + ' input waveform');
  input.update({ ...time, traces: [{ evaluate: before, className: color }] });
  return {
    omega, amplitude, color, before,
    gain: element<HTMLInputElement>(row, '#mix-gain-' + order),
    phaseShift: element<HTMLInputElement>(row, '#mix-phase-' + order),
    gainReadout: element<HTMLOutputElement>(row, '#mix-gain-' + order + '-value'),
    phaseReadout: element<HTMLOutputElement>(row, '#mix-phase-' + order + '-value'),
    output: mountPlot(element(row, '#mix-output-' + order), 'Tone ' + order + ' output waveform'),
  };
});
const inputSum = mountPlot(element(mix, '#mix-input'), 'Sum of the three input waveforms');
const outputSum = mountPlot(element(mix, '#mix-output'), 'Sum of the three individually filtered waveforms');
const sumInput = (t: number) => tones.reduce((sum, tone) => sum + tone.before(t), 0);
inputSum.update({ ...mixTime, traces: [{ evaluate: sumInput, className: 'plot-blue' }] });

function drawMix() {
  const responses = tones.map(({ gain, phaseShift, gainReadout, phaseReadout, omega, amplitude, color, before, output }) => {
    const ratio = gain.valueAsNumber;
    const degrees = phaseShift.valueAsNumber;
    const radians = degrees * Math.PI / 180;
    showValue(gain, gainReadout, displayNumber(ratio));
    showValue(phaseShift, phaseReadout, displayNumber(degrees) + '°');
    const after = (t: number) => amplitude * ratio * Math.sin(omega * t + radians);
    output.update({ ...time, traces: [
      { evaluate: before, className: 'plot-reference' },
      { evaluate: after, className: color },
    ] });
    return after;
  });
  const sumOutput = (t: number) => responses.reduce((sum, response) => sum + response(t), 0);
  outputSum.update({ ...mixTime, traces: [
    { evaluate: sumInput, className: 'plot-reference' },
    { evaluate: sumOutput, className: 'plot-orange' },
  ] });
}

element(mix, '#phase-only').addEventListener('click', () => {
  for (const { gain } of tones) gain.value = '1';
  drawMix();
});
element(mix, '#mix-reset').addEventListener('click', () => {
  for (const { gain, phaseShift } of tones) {
    gain.value = gain.defaultValue;
    phaseShift.value = phaseShift.defaultValue;
  }
  drawMix();
});
controls(mix, drawMix);
