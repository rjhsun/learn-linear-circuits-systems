import { magnitude, phase, scale, tau } from '../math/complex';
import type { Complex } from '../math/complex';
import { makeSignal, periodicBreaks, signalSpectrum, synthesise } from '../math/signals';
import type { Signal, SignalKey } from '../math/signals';
import { causalConvolution, filteredSpectrum, hAt, makeSystem, systemNames, systemOutput } from '../math/systems';
import type { System, SystemKey, SystemSettings, TimeResponse } from '../math/systems';
import { inRoc } from '../math/transforms';
import type { SpectrumData } from '../math/transforms';
import { mountPlot } from '../visualization/lesson-plot';
import type { Trace, XY } from '../visualization/lesson-plot';
import { drawVectorPair, miniatureResponse, schematic } from './calculator-diagram';
import { displayNumber, element } from './dom';
import { complexTex, frequencyTex, mathNumber, renderMathText } from './math-text';
import { mountSpectralPanel } from './spectral-panel';

const root = element<HTMLElement>(document, '#calculator');
const preset = element<HTMLSelectElement>(root, '#calc-preset');
const inputChoice = element<HTMLSelectElement>(root, '#calc-input');
const inputOmega = element<HTMLInputElement>(root, '#calc-omega');
const inputWidth = element<HTMLInputElement>(root, '#calc-width');
const systemOmega = element<HTMLInputElement>(root, '#system-omega');
const q = element<HTMLInputElement>(root, '#system-q');
const delay = element<HTMLInputElement>(root, '#system-delay');
const mode = element<HTMLSelectElement>(root, '#calc-mode');
const sigma = element<HTMLInputElement>(root, '#calc-sigma');
const role = element<HTMLSelectElement>(root, '#calc-spectrum-role');
const convolutionTime = element<HTMLInputElement>(root, '#convolution-time');
const highlightTone = element<HTMLInputElement>(root, '#calc-highlight-tone');
const toneKey = element<HTMLElement>(root, '#calc-tone-key');
const responseDetails = element<HTMLElement>(root, '#system-magnitude').closest('details')!;
const convolutionDetails = convolutionTime.closest('details')!;
const frequencyPanels = {
  input: mountPlot(element(root, '#calc-time-in'), 'Calculator input waveform'),
  output: mountPlot(element(root, '#calc-time-out'), 'Calculator output waveform with input reference'),
  magnitude: mountPlot(element(root, '#system-magnitude'), 'System magnitude in decibels'),
  phase: mountPlot(element(root, '#system-phase'), 'System phase in degrees'),
  impulse: mountPlot(element(root, '#system-impulse'), 'System impulse response with impulse weights'),
  overlap: mountPlot(element(root, '#convolution-overlap'), 'Input and shifted opposite-time impulse response'),
  product: mountPlot(element(root, '#convolution-product'), 'Area of the signed convolution product'),
  convolution: mountPlot(element(root, '#convolution-output'), 'Calculator output and selected convolution time'),
};
const vect = element<SVGSVGElement>(root, '#calc-vectors');
const xTime = [-1.05, 3.2] as const;
let systemKey: SystemKey = 'rcLow';
let input: Signal;
let system: System;
let output: TimeResponse;
let spectrumX: SpectrumData;
let spectrumY: SpectrumData;
let spectrumH: SpectrumData;
let currentSlice = 0;
let currentFrequency = 6.3;
let omegaLimit = 25;
let timeRange: readonly [number, number] = [-1.5, 1.5];
let fourier: SpectrumData;

const inputs = new Set([...inputChoice.options].map((entry) => entry.value));
const presets: Record<string, { input: SignalKey; system: SystemKey; omega: number; width: number; cutoff: number; q: number; delay: number }> = {
  default: { input: 'square', system: 'rcLow', omega: 6.3, width: 1, cutoff: 8, q: 1, delay: 0.38 },
  pulse: { input: 'rectangle', system: 'rcHigh', omega: 6.3, width: 1, cutoff: 6.5, q: 1, delay: 0.38 },
  step: { input: 'step', system: 'rlcLow', omega: 6.3, width: 1, cutoff: 9, q: 1.4, delay: 0.38 },
  burst: { input: 'burst', system: 'rlcBand', omega: 10.5, width: 1.2, cutoff: 9.5, q: 2, delay: 0.38 },
  delay: { input: 'mixture', system: 'delay', omega: 6.3, width: 1, cutoff: 8, q: 1, delay: 0.38 },
  impulse: { input: 'impulse', system: 'rcHigh', omega: 6.3, width: 1, cutoff: 8, q: 1, delay: 0.38 },
};

const choices = element<HTMLElement>(root, '#system-choices');
for (const key of Object.keys(systemNames) as SystemKey[]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.system = key;
  button.innerHTML = '<svg viewBox="0 0 120 38" aria-hidden="true">' + schematic(key) + '</svg>'
    + '<span>' + systemNames[key] + '</span><svg class="response-thumb" viewBox="0 0 120 27" aria-hidden="true">'
    + miniatureResponse(key) + '</svg>';
  choices.append(button);
  button.addEventListener('click', () => {
    systemKey = key;
    markCustom();
    recompute();
  });
}

const panel = mountSpectralPanel(element(root, '#calc-spectrum'), {
  name: 'Complex spectrum of the selected calculator quantity',
  onProbe(frequency, value) {
    if (value) currentFrequency = frequency;
    updateProbe();
  },
});

function applyPreset(name: string) {
  const patch = presets[name];
  if (!patch) return;
  inputChoice.value = patch.input;
  systemKey = patch.system;
  inputOmega.value = String(patch.omega);
  inputWidth.value = String(patch.width);
  systemOmega.value = String(patch.cutoff);
  q.value = String(patch.q);
  delay.value = String(patch.delay);
  currentFrequency = patch.omega;
  role.value = 'input';
  mode.value = 'fourier';
}

function markCustom() {
  preset.value = 'custom';
  element<HTMLButtonElement>(root, '#calc-share').textContent = 'Copy experiment link';
  element<HTMLInputElement>(root, '#calc-share-url').hidden = true;
}

const shareFields = { w: inputOmega, width: inputWidth, wc: systemOmega, q, d: delay, sigma };
function restore() {
  const query = new URLSearchParams(location.search);
  if (query.get('v') !== '1') return;
  const signal = query.get('input');
  const key = query.get('system');
  if (signal && inputs.has(signal)) inputChoice.value = signal;
  if (key && Object.hasOwn(systemNames, key)) systemKey = key as SystemKey;
  for (const [name, field] of Object.entries(shareFields)) {
    const encoded = query.get(name);
    if (encoded === null || encoded.trim() === '') continue;
    const value = Number(encoded);
    if (Number.isFinite(value) && value >= Number(field.min) && value <= Number(field.max)) field.value = String(value);
  }
  if (query.get('view') === 'laplace') mode.value = 'laplace';
  currentFrequency = inputOmega.valueAsNumber;
  markCustom();
}

function share() {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('v', '1');
  url.searchParams.set('input', inputChoice.value);
  url.searchParams.set('system', systemKey);
  url.searchParams.set('view', mode.value);
  for (const [name, field] of Object.entries(shareFields)) url.searchParams.set(name, field.value);
  const box = element<HTMLInputElement>(root, '#calc-share-url');
  const button = element<HTMLButtonElement>(root, '#calc-share');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url.toString());
      button.textContent = 'Link copied';
    } catch {
      box.hidden = false;
      box.value = url.toString();
      box.focus();
      box.select();
    }
  };
  void copy();
}

function chooseTimeRange(): readonly [number, number] {
  let maximum = Math.max(input.key === 'mixture' ? 1.9 : 1.36,
    ...output.atoms.map((atom) => Math.abs(atom.weight) * 1.2));
  for (let n = 0; n <= 72; n += 1) {
    maximum = Math.max(maximum, Math.abs(output.value(xTime[0] + (xTime[1] - xTime[0]) * n / 72)) * 1.13);
  }
  return [-maximum, maximum];
}
function timeTraces() {
  const breaks = input.periodic
    ? periodicBreaks(input.periodic.omega, ...xTime, input.periodic.wave === 'square')
    : input.breaks;
  const tracesInput: Trace[] = [{ evaluate: (t) => input.at(t).re, breaks, className: 'plot-blue' }];
  const tracesOutput: Trace[] = [
    { evaluate: (t) => input.at(t).re, breaks, className: 'plot-reference' },
    { evaluate: output.value, breaks: output.breaks, className: 'plot-orange', samples: output.samples },
  ];
  let showKey = false;
  if (highlightTone.checked && fourier.kind === 'lines') {
    const selected = fourier.terms.filter((term) => Math.abs(Math.abs(term.omega) - Math.abs(currentFrequency)) < 1e-6);
    if (selected.length) {
      showKey = true;
      const response = selected.map((term) => ({
        omega: term.omega,
        coefficient: filteredTerm(term.coefficient, term.omega),
      }));
      tracesInput.push({ evaluate: (t) => synthesise(selected, t).re, className: 'plot-violet plot-component' });
      tracesOutput.push({ evaluate: (t) => synthesise(response, t).re, className: 'plot-violet plot-component' });
    }
  }
  toneKey.hidden = !showKey;
  return { tracesInput, tracesOutput };
}

function filteredTerm(coefficient: Complex, omega: number): Complex {
  const h = system.transfer({ re: 0, im: omega });
  return { re: h.re * coefficient.re - h.im * coefficient.im,
    im: h.re * coefficient.im + h.im * coefficient.re };
}

function drawTime() {
  const { tracesInput, tracesOutput } = timeTraces();
  const time = { x: xTime, y: timeRange, xLabel: 't (s)', stemsAreImpulses: true } as const;
  frequencyPanels.input.update({ ...time, traces: tracesInput,
    stems: input.atoms.map((atom) => ({ x: atom.t, y: atom.weight, className: 'plot-blue' })) });
  frequencyPanels.output.update({ ...time, traces: tracesOutput,
    stems: output.atoms.map((atom) => ({ x: atom.t, y: atom.weight, className: 'plot-orange' })) });
}

function valueAt(data: SpectrumData, frequency: number): Complex | null {
  if (data.kind === 'density') return data.at(frequency);
  if (data.kind === 'lines') {
    const term = data.terms.find((item) => Math.abs(item.omega - frequency) < 1e-6);
    return term ? scale(term.coefficient, tau) : null;
  }
  return null;
}

function updateProbe() {
  const source = valueAt(spectrumX, currentFrequency);
  const result = valueAt(spectrumY, currentFrequency);
  const h = hAt(system, currentSlice, currentFrequency);
  const sourceMagnitude = source ? magnitude(source) : 0;
  const targetMagnitude = result ? magnitude(result) : 0;
  // Retain the input scale for attenuation and expand equally for both vectors when needed.
  const standard = spectrumX.kind === 'lines' ? Math.PI : 1;
  drawVectorPair(vect, source, result, Math.max(standard, sourceMagnitude, targetMagnitude));
  const location = String.raw`\(${frequencyTex(currentFrequency)}\)`;
  const phi = h ? phase(h) : null;
  const phaseValue = phi === null ? 'undefined' : String.raw`\(${mathNumber(phi * 180 / Math.PI)}^\circ\)`;
  const vectorDetails = source && result && h
    ? String.raw`\(X=${complexTex(source)}\) · \(Y=${complexTex(result)}\) · \(|H|=${mathNumber(magnitude(h))}\) · phase ${phaseValue}`
    : spectrumX.kind === 'lines' && !source ? 'No input line at this frequency.'
      : 'Input or output transform unavailable on this slice.';
  renderMathText(element(root, '#calc-vector-values'), location + ' · ' + vectorDetails);
  drawTime();
}

function updateSpectrum() {
  const laplace = mode.value === 'laplace';
  const formula = laplace ? system.transferFunctionTex : system.frequencyResponseTex;
  const argument = laplace ? 's' : String.raw`j\omega`;
  renderMathText(element(root, '#system-formula'), String.raw`\(${formula}\)`);
  renderMathText(element(root, '#system-product-formula'), String.raw`\(Y(${argument})=H(${argument})X(${argument})\)`);
  currentSlice = laplace ? sigma.valueAsNumber : 0;
  sigma.closest('label')!.hidden = !laplace;
  highlightTone.closest('label')!.hidden = fourier.kind !== 'lines';
  element<HTMLOutputElement>(root, '#calc-sigma-value').value = displayNumber(sigma.valueAsNumber) + ' s⁻¹';
  spectrumX = signalSpectrum(input, laplace ? 'laplace' : 'fourier', currentSlice, omegaLimit);
  spectrumY = filteredSpectrum(spectrumX, system, currentSlice);
  spectrumH = inRoc(system.roc, currentSlice)
    ? { kind: 'density', at: (omega) => system.transfer({ re: currentSlice, im: omega }) }
    : { kind: 'unavailable', reason: 'This slice falls outside the causal ROC of the system.' };
  const selected = role.value === 'input' ? spectrumX : role.value === 'output' ? spectrumY : spectrumH;
  panel.set(selected, omegaLimit, currentFrequency);
}

function auxiliary() {
  if (!responseDetails.open) return;
  const logWindow = [-0.65, 2] as const;
  const h = (x: number) => system.transfer({ re: 0, im: 10 ** x });
  const phaseMin = system.key === 'delay' ? Math.min(-180, -100 * system.settings.delay * 180 / Math.PI) : -180;
  frequencyPanels.magnitude.update({ x: logWindow, y: [-45, 15], xLabel: 'ω (log rad/s)', yLabel: 'dB',
    traces: [{ className: 'plot-blue', evaluate(x) {
      const amplitude = magnitude(h(x));
      return amplitude <= 10 ** (-45 / 20) ? null : 20 * Math.log10(amplitude);
    } }],
  });
  frequencyPanels.phase.update({ x: logWindow, y: [phaseMin, 180], xLabel: 'ω (log rad/s)', yLabel: 'degrees',
    traces: [{ className: 'plot-orange', evaluate(x) {
      if (system.key === 'delay') return -(10 ** x) * system.settings.delay * 180 / Math.PI;
      const angle = phase(h(x));
      return angle === null ? null : angle * 180 / Math.PI;
    } }],
  });
  const peak = Math.max(1.2, ...Array.from({ length: 92 }, (_, n) => 1.1 * Math.abs(system.regular(n * 0.035))));
  frequencyPanels.impulse.update({ x: [-0.35, 3.2], y: [-peak, peak], xLabel: 't (s)',
    traces: [{ evaluate: system.regular, className: 'plot-blue', breaks: [0] }],
    stems: system.atoms.map((atom) => ({ x: atom.t, y: atom.weight, className: 'plot-orange' })), stemsAreImpulses: true,
  });
  renderMathText(element(root, '#system-impulse-note'),
    String.raw`The response magnitude is omitted below \(-45\,\mathrm{dB}\).` + (system.atoms.length
      ? String.raw` Impulse arrows show weights. The continuous curve is the regular part of \(h(t)\).`
      : ' The impulse response is an ordinary function for this system.'));
}

function drawConvolution() {
  if (!convolutionDetails.open) return;
  const t = convolutionTime.valueAsNumber;
  element<HTMLOutputElement>(root, '#convolution-time-value').value = displayNumber(t) + ' s';
  const note = element<HTMLElement>(root, '#convolution-note');
  const plots = element<HTMLElement>(root, '#convolution-plots');
  const values = causalConvolution(input, system, t);
  if (!values || input.atoms.length) {
    plots.hidden = true;
    renderMathText(note, 'The overlap plot requires a finite-start input without impulses.');
    return;
  }
  plots.hidden = false;
  const lambda = [Math.min(-1.05, input.finiteStart! - 0.2), Math.max(3.2, t + 0.2)] as const;
  const shifted = (l: number) => system.regular(t - l);
  const product = (l: number) => input.at(l).re * shifted(l);
  const displayScale = Math.max(1.25, ...Array.from({ length: 140 }, (_, n) =>
    Math.abs(shifted(lambda[0] + (lambda[1] - lambda[0]) * n / 139)) * 1.12));
  const points = Array.from({ length: 161 }, (_, n) => lambda[0] + (lambda[1] - lambda[0]) * n / 160);
  const polygon = (positive: boolean): XY[] => [
    ...points.map((l) => [l, positive ? Math.max(product(l), 0) : Math.min(product(l), 0)] as const),
    [lambda[1], 0], [lambda[0], 0],
  ];
  frequencyPanels.overlap.update({ x: lambda, y: [-displayScale, displayScale], xLabel: 'λ (s)', traces: [
    { className: 'plot-blue', evaluate: (l) => input.at(l).re, breaks: input.breaks },
    { className: 'plot-orange', evaluate: shifted, breaks: [t] },
  ] });
  frequencyPanels.product.update({ x: lambda, y: [-displayScale, displayScale], xLabel: 'λ (s)',
    traces: [{ className: 'plot-neutral', evaluate: product, breaks: [...input.breaks, t] }],
    areas: [{ points: polygon(true) }, { points: polygon(false), className: 'negative-area' }],
  });
  frequencyPanels.convolution.update({ x: xTime, y: timeRange, xLabel: 't (s)', guides: [t], traces: [{
    className: 'plot-orange', evaluate: output.value, breaks: output.breaks,
  }] });
  renderMathText(note, String.raw`Signed area \(\approx${mathNumber(values.regular)}\)`
    + (system.atoms.length ? String.raw` · impulse contribution \(${mathNumber(values.direct)}\)` : '')
    + String.raw` · \(y(t)=${mathNumber(output.value(t))}\).`);
}

function refreshControls() {
  const key = inputChoice.value;
  inputOmega.closest('label')!.hidden = !['square', 'triangle', 'sawtooth', 'cosine', 'mixture', 'causalCosine', 'burst'].includes(key);
  inputWidth.closest('label')!.hidden = key !== 'rectangle' && key !== 'burst';
  systemOmega.closest('label')!.hidden = systemKey === 'delay';
  q.closest('label')!.hidden = !systemKey.startsWith('rlc');
  delay.closest('label')!.hidden = systemKey !== 'delay';
  for (const [field, suffix] of [
    [inputOmega, ' rad/s'], [inputWidth, ' s'], [systemOmega, ' rad/s'], [q, ''], [delay, ' s'],
  ] as const) element<HTMLOutputElement>(root, '#' + field.id + '-value').value = displayNumber(field.valueAsNumber) + suffix;
  const title = systemOmega.closest('label')!.querySelector('.field-title')!;
  title.firstChild!.textContent = systemKey.startsWith('rlc') ? 'Natural frequency ' : 'Cutoff angular frequency ';
  for (const button of choices.querySelectorAll<HTMLButtonElement>('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.system === systemKey));
  }
}

function recompute() {
  const signalKey = inputChoice.value as SignalKey;
  const settings: SystemSettings = { omega: systemOmega.valueAsNumber, quality: q.valueAsNumber, delay: delay.valueAsNumber };
  input = makeSignal(signalKey, { omega: inputOmega.valueAsNumber, width: inputWidth.valueAsNumber, rate: 1,
    shift: signalKey === 'rectangle' || signalKey === 'burst' ? 0.55 : 0 });
  system = makeSystem(systemKey, settings);
  omegaLimit = Math.max(24, 3.45 * inputOmega.valueAsNumber);
  output = systemOutput(input, system, ...xTime);
  timeRange = chooseTimeRange();
  fourier = signalSpectrum(input, 'fourier', 0, omegaLimit);
  refreshControls();
  const calculationNote = element<HTMLElement>(root, '#calculation-note');
  calculationNote.textContent = output.note ?? '';
  calculationNote.hidden = !output.note;
  const c = 1e-6;
  const resistance = systemKey.startsWith('rc') ? 1 / (settings.omega * c) : 1 / (c * settings.omega * settings.quality);
  const capacitance = String.raw`\(C=1\,\mu\mathrm{F}\)`;
  const resistor = String.raw`\(R=${mathNumber(resistance / 1000)}\,\mathrm{k}\Omega\)`;
  const inductor = String.raw`\(L=${mathNumber(1 / (c * settings.omega ** 2))}\,\mathrm{H}\)`;
  renderMathText(element(root, '#component-values'), systemKey === 'delay'
    ? String.raw`An ideal delay is specified by \(\tau^{\mathrm d}\).`
    : systemKey.startsWith('rc')
      ? `For example, ${capacitance} and ${resistor} realize this cutoff.`
      : String.raw`For example, ${capacitance}, ${inductor} and ${resistor} realize this \(\omega_n\) and \(Q\).`);
  updateSpectrum();
  auxiliary();
  drawConvolution();
}

preset.addEventListener('change', () => { applyPreset(preset.value); recompute(); });
for (const field of [inputChoice, inputOmega, inputWidth, systemOmega, q, delay]) {
  field.addEventListener('input', () => { markCustom(); recompute(); });
}
for (const field of [mode, sigma, role]) field.addEventListener('input', updateSpectrum);
highlightTone.addEventListener('change', drawTime);
responseDetails.addEventListener('toggle', auxiliary);
convolutionDetails.addEventListener('toggle', drawConvolution);
convolutionTime.addEventListener('input', drawConvolution);
element(root, '#calc-share').addEventListener('click', share);
applyPreset('default');
restore();
recompute();
