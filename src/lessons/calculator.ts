import { magnitude, multiply, phase } from '../math/complex';
import type { Complex } from '../math/complex';
import { makeSignal, periodicBreaks, signalSpectrum, synthesise } from '../math/signals';
import type { Signal, SignalKey } from '../math/signals';
import { causalConvolution, filteredSpectrum, makeSystem, systemNames, systemOutput } from '../math/systems';
import type { System, SystemKey, SystemSettings, TimeResponse } from '../math/systems';
import { inRoc } from '../math/transforms';
import type { SpectrumData } from '../math/transforms';
import { decibels, mountTransferSurface, rootText } from '../renderers/transfer-surface';
import { mountPlot } from '../visualization/lesson-plot';
import type { Trace, XY } from '../visualization/lesson-plot';
import { schematic } from './calculator-diagram';
import { mountCalculatorSpectra } from './calculator-spectra';
import { displayNumber, element, showValue } from './dom';
import { mathNumber, renderMathText } from './math-text';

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
const spectrumHelp = element<HTMLButtonElement>(root, '#calc-spectrum-help');
const systemChoices = element<HTMLElement>(root, '#system-choices');
const convolutionTime = element<HTMLInputElement>(root, '#convolution-time');
const highlightTone = element<HTMLInputElement>(root, '#calc-highlight-tone');
const toneKey = element<HTMLElement>(root, '#calc-tone-key');
const systemPlot = element<HTMLSelectElement>(root, '#calculator-system-plot');
const bodePlot = element<HTMLElement>(root, '#calculator-bode');
const transferPlot = element<HTMLElement>(root, '#calculator-system-spectrum');
const surfacePlot = element<HTMLElement>(root, '#calculator-surface');
const convolutionPanel = element<HTMLElement>(root, '#convolution-panel');
const convolutionToggle = element<HTMLButtonElement>(root, '#convolution-toggle');
const convolutionAvailability = element<HTMLElement>(root, '#convolution-availability');
const frequencyPanels = {
  input: mountPlot(element(root, '#calc-time-in'), 'Calculator input waveform'),
  output: mountPlot(element(root, '#calc-time-out'), 'Calculator output waveform with input reference'),
  magnitude: mountPlot(element(root, '#system-magnitude'), 'System magnitude in decibels'),
  phase: mountPlot(element(root, '#system-phase'), 'System phase in degrees'),
  impulse: mountPlot(element(root, '#system-impulse'), 'System impulse response with impulse weights'),
  overlap: mountPlot(element(root, '#convolution-overlap'), 'Input with flipped and shifted impulse response'),
  product: mountPlot(element(root, '#convolution-product'), 'Area of the signed convolution product'),
  convolution: mountPlot(element(root, '#convolution-output'), 'Calculator output and selected convolution time'),
};
const xTime = [-1.05, 3.2] as const;
const systemFrequency = () => Number((10 ** systemOmega.valueAsNumber).toPrecision(12));
const frequencyNumber = new Intl.NumberFormat('en', { maximumSignificantDigits: 3 });
let systemKey: SystemKey = 'rcLow';
let input: Signal;
let system: System;
let output: TimeResponse;
let spectrumX: SpectrumData;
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

for (const key of Object.keys(systemNames) as SystemKey[]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.system = key;
  button.innerHTML = '<svg viewBox="0 0 120 38" aria-hidden="true">' + schematic(key) + '</svg>';
  const label = document.createElement('span');
  label.textContent = systemNames[key];
  button.append(label);
  button.addEventListener('click', () => {
    systemKey = key;
    markCustom();
    recompute();
  });
  systemChoices.append(button);
}

const spectra = mountCalculatorSpectra(root, (frequency) => {
  currentFrequency = frequency;
  drawTime();
  drawBode();
  drawSurface();
});
const surface = mountTransferSurface(surfacePlot, spectra.select);
element<SVGSVGElement>(surfacePlot, 'svg').addEventListener('keydown', spectra.stepFrequency);

function applyPreset(name: string) {
  const patch = presets[name];
  if (!patch) return;
  inputChoice.value = patch.input;
  systemKey = patch.system;
  inputOmega.value = String(patch.omega);
  inputWidth.value = String(patch.width);
  systemOmega.value = String(Math.log10(patch.cutoff));
  q.value = String(patch.q);
  delay.value = String(patch.delay);
  sigma.value = sigma.defaultValue;
  currentFrequency = patch.omega;
  mode.value = 'fourier';
}

function markCustom() {
  preset.value = 'custom';
  element<HTMLButtonElement>(root, '#calc-share').textContent = 'Copy example link';
  element<HTMLInputElement>(root, '#calc-share-url').hidden = true;
}

const shareFields = { w: inputOmega, width: inputWidth, q, d: delay, sigma };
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
  // Shared links store the physical frequency in rad/s.
  const cutoff = Number(query.get('wc'));
  if (cutoff >= 10 ** Number(systemOmega.min) && cutoff <= 10 ** Number(systemOmega.max)) {
    systemOmega.value = String(Math.log10(cutoff));
  }
  if (query.get('view') === 'laplace') mode.value = 'laplace';
  const plot = query.get('plot');
  if (plot && [...systemPlot.options].some((option) => option.value === plot)) systemPlot.value = plot;
  currentFrequency = inputOmega.valueAsNumber;
  markCustom();
}

function share() {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('v', '1');
  url.searchParams.set('input', inputChoice.value);
  url.searchParams.set('system', systemKey);
  url.searchParams.set('view', mode.value);
  url.searchParams.set('plot', systemPlot.value);
  for (const [name, field] of Object.entries(shareFields)) url.searchParams.set(name, field.value);
  url.searchParams.set('wc', String(systemFrequency()));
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
      tracesInput.push({ evaluate: (t) => synthesise(selected, t).re, className: 'plot-part-1 plot-component' });
      tracesOutput.push({ evaluate: (t) => synthesise(response, t).re, className: 'plot-part-1 plot-component' });
    }
  }
  toneKey.hidden = !showKey;
  return { tracesInput, tracesOutput };
}

function filteredTerm(coefficient: Complex, omega: number): Complex {
  return multiply(coefficient, system.transfer({ re: 0, im: omega }));
}

function drawTime() {
  const { tracesInput, tracesOutput } = timeTraces();
  const time = { x: xTime, y: timeRange, xLabel: 't (s)', stemsAreImpulses: true } as const;
  frequencyPanels.input.update({ ...time, traces: tracesInput,
    stems: input.atoms.map((atom) => ({ x: atom.t, y: atom.weight, className: 'plot-blue' })) });
  frequencyPanels.output.update({ ...time, traces: tracesOutput,
    stems: output.atoms.map((atom) => ({ x: atom.t, y: atom.weight, className: 'plot-orange' })) });
}

function updateSpectrum() {
  const laplace = mode.value === 'laplace';
  const formula = laplace ? system.transferFunctionTex : system.frequencyResponseTex;
  const argument = laplace ? 's' : String.raw`j\omega`;
  renderMathText(element(root, '#system-formula'), String.raw`\(${formula}\)`);
  renderMathText(element(root, '#calculator-input-transform'), String.raw`\(X(${argument})\)`);
  renderMathText(element(root, '#calculator-output-transform'), String.raw`\(Y(${argument})\)`);
  renderMathText(element(root, '#system-product-formula'), String.raw`\(Y(${argument})=H(${argument})X(${argument})\)`);
  const slice = laplace ? sigma.valueAsNumber : 0;
  highlightTone.closest('label')!.hidden = fourier.kind !== 'lines';
  showValue(sigma, element(root, '#calc-sigma-value'), displayNumber(sigma.valueAsNumber) + ' s⁻¹');
  spectrumX = signalSpectrum(input, laplace ? 'laplace' : 'fourier', slice, omegaLimit);
  const spectrumY = filteredSpectrum(spectrumX, system, slice);
  const showTransfer = systemPlot.value === 'transfer';
  // A signal without a region of convergence has no slice to choose.
  const noTransform = laplace && !input.laplace;
  const showSurface = systemPlot.value === 'surface';
  const useLaplace = !laplace && spectrumX.kind === 'unavailable';
  spectrumHelp.hidden = !noTransform && !useLaplace;
  spectrumHelp.textContent = useLaplace ? 'Use the Laplace transform' : 'Try a unit step';
  sigma.closest('label')!.hidden = !laplace || (noTransform && !showTransfer && !showSurface);
  bodePlot.hidden = showTransfer;
  transferPlot.hidden = !showTransfer;
  surfacePlot.hidden = !showSurface;
  bodePlot.classList.toggle('magnitude-only', showSurface);
  const response = system;
  const transfer: SpectrumData | null = showTransfer
    ? inRoc(response.roc, slice)
      ? { kind: 'density', at: (omega) => response.transfer({ re: slice, im: omega }) }
      : { kind: 'unavailable', reason: 'This slice falls outside the causal ROC of the system.' }
    : null;
  spectra.set(spectrumX, spectrumY, transfer, omegaLimit, currentFrequency);
}

function drawSurface() {
  if (surfacePlot.hidden) return;
  const slice = mode.value === 'laplace' ? sigma.valueAsNumber : 0;
  surface.update({ system, sigma: slice, omega: currentFrequency, omegaLimit });
  const poles = !system.poles.length ? 'No poles' : (system.poles.length > 1 ? 'Poles ' : 'Pole ') + rootText(system.poles);
  element(root, '#surface-roots').textContent = poles + (system.zeros.length ? ' · Zero ' + rootText(system.zeros) : '');
  const value = decibels(system.transfer({ re: slice, im: currentFrequency }));
  element(root, '#surface-value').textContent = inRoc(system.roc, slice)
    ? displayNumber(value) + ' dB at ' + (slice ? 's = ' + displayNumber(slice) + (currentFrequency < 0 ? ' − ' : ' + ') + displayNumber(Math.abs(currentFrequency)) + 'j'
      : displayNumber(currentFrequency) + ' rad/s') : 'Slice outside the ROC';
}

function drawBode() {
  if (bodePlot.hidden) return;
  const corner = system.key === 'delay' ? 1 : Math.log10(system.settings.omega);
  const logWindow = [Math.min(-0.65, corner - 1), Math.max(2, corner + 1)] as const;
  const selected = Math.log10(Math.abs(currentFrequency));
  const guides = spectrumX.kind !== 'unavailable' && selected >= logWindow[0] && selected <= logWindow[1]
    ? [selected] : [];
  const ticks = (values: number[]) => values.map((value) => ({ value, label: displayNumber(value) }));
  const firstDecade = Math.ceil(logWindow[0]);
  const xTicks = Array.from({ length: Math.floor(logWindow[1]) - firstDecade + 1 }, (_, i) => {
    const value = firstDecade + i;
    return { value, label: value < 3 ? String(10 ** value) : String(10 ** (value - 3)) + 'k' };
  });
  const h = (x: number) => system.transfer({ re: 0, im: 10 ** x });
  const decibelsAt = (x: number) => 20 * Math.log10(magnitude(h(x)));
  const faintest = Math.min(...logWindow.map(decibelsAt));
  const magnitudeFloor = Math.min(-45, 20 * Math.floor(faintest / 20) - 5);
  const magnitudeTickStep = 20 * Math.ceil(-magnitudeFloor / 80);
  const magnitudeTicks = Array.from({ length: 1 + Math.floor(-magnitudeFloor / magnitudeTickStep) },
    (_, i) => -i * magnitudeTickStep);
  const delayFloor = -180 * Math.max(1, Math.ceil(100 * system.settings.delay / Math.PI));
  const phaseTicks = {
    rcLow: [-90, -45, 0], rcHigh: [0, 45, 90],
    rlcLow: [-180, -90, 0], rlcBand: [-90, 0, 90],
    delay: [delayFloor, delayFloor / 2, 0],
  }[systemKey];
  const phasePadding = Math.max(7, (phaseTicks[2] - phaseTicks[0]) * 0.08);
  const axes = { x: logWindow, xLabel: 'ω (rad/s)', xTicks, guides };
  frequencyPanels.magnitude.update({ ...axes, y: [magnitudeFloor, 15], yLabel: 'Magnitude (dB)', yTicks: ticks(magnitudeTicks),
    ...(guides.length ? { point: { x: selected, y: decibelsAt(selected), className: 'plot-violet' } } : {}),
    traces: [{ className: 'plot-violet', evaluate: decibelsAt }],
  });
  frequencyPanels.phase.update({ ...axes,
    y: [phaseTicks[0] - phasePadding, phaseTicks[2] + phasePadding], yLabel: 'Phase (°)', yTicks: ticks(phaseTicks),
    traces: [{ className: 'plot-violet', evaluate(x) {
      if (system.key === 'delay') return -(10 ** x) * system.settings.delay * 180 / Math.PI;
      const angle = phase(h(x));
      return angle === null ? null : angle * 180 / Math.PI;
    } }],
  });
}

function drawImpulse() {
  const { omega } = system.settings;
  const timeScale = system.key === 'delay' ? 1 : Math.max(2, Math.min(22, omega)) / omega;
  const x = [-0.35 * timeScale, 3.2 * timeScale] as const;
  const peak = [...system.atoms.map(({ weight }) => weight), ...Array.from({ length: 2001 }, (_, n) => system.regular(n * x[1] / 2000))]
    .reduce((largest, value) => Math.abs(value) > Math.abs(largest) ? value : largest, 0);
  const maxValue = Math.max(0.001, Math.abs(peak));
  // The scale follows the system, so name the peak.
  const yTicks = [{ value: peak, label: frequencyNumber.format(peak).replace('-', '−') }];
  const xTicks = timeScale === 1 ? undefined : [0, 1, 2, 3].map((t) => ({
    value: t * timeScale, label: frequencyNumber.format(t * timeScale),
  }));
  frequencyPanels.impulse.update({ x, xTicks, yTicks, y: [-1.1 * maxValue, 1.1 * maxValue], xLabel: 't (s)',
    traces: [{ evaluate: system.regular, className: 'plot-violet', breaks: [0] }],
    stems: system.atoms.map((atom) => ({ x: atom.t, y: atom.weight, className: 'plot-violet' })), stemsAreImpulses: true,
  });
  renderMathText(element(root, '#system-impulse-note'), system.atoms.length
    ? String.raw`Impulse arrows show weights. The continuous curve is the regular part of \(h(t)\).`
    : 'The impulse response is an ordinary function for this system.');
}

function convolutionUnavailable(): string | null {
  if (input.atoms.length) {
    return 'An impulse picks out one point of the shifted impulse response. Try a pulse or step to see a shaded overlap.';
  }
  if (input.finiteStart === undefined) {
    return 'This input has no start time. The demo builds the overlap from when the input begins. Try a pulse or step.';
  }
  return null;
}

function refreshConvolution() {
  const reason = convolutionUnavailable();
  if (reason) {
    convolutionPanel.hidden = true;
    convolutionToggle.setAttribute('aria-describedby', convolutionAvailability.id);
  } else {
    convolutionToggle.removeAttribute('aria-describedby');
  }
  convolutionAvailability.textContent = reason ?? '';
  const open = !convolutionPanel.hidden;
  convolutionToggle.textContent = reason ? 'Try pulse example' : open ? 'Hide convolution' : 'Show convolution';
  convolutionToggle.setAttribute('aria-expanded', String(open));
  drawConvolution();
}

function drawConvolution() {
  if (convolutionPanel.hidden) return;
  const t = convolutionTime.valueAsNumber;
  const values = causalConvolution(input, system, t);
  if (!values) return;
  showValue(convolutionTime, element(root, '#convolution-time-value'), displayNumber(t) + ' s');
  const note = element<HTMLElement>(root, '#convolution-note');
  const impulses = system.atoms.map((atom) => ({ x: t - atom.t, y: atom.weight, className: 'plot-violet' }));
  const lambda = [Math.min(-1.05, input.finiteStart! - 0.2, ...impulses.map(({ x }) => x - 0.2)),
    Math.max(3.2, t + 0.2)] as const;
  const shifted = (l: number) => system.regular(t - l);
  const product = (l: number) => input.at(l).re * shifted(l);
  const { omega } = system.settings;
  const knots = system.key !== 'delay' && omega > 22
    ? Array.from({ length: 61 }, (_, n) => t - n / (2 * omega)).filter((l) => l >= lambda[0]) : [];
  const points = [...new Set([
    ...Array.from({ length: 161 }, (_, n) => lambda[0] + (lambda[1] - lambda[0]) * n / 160),
    ...knots,
  ])].sort((a, b) => a - b);
  const displayScale = Math.max(1.25, ...points.map((l) => Math.abs(shifted(l)) * 1.12),
    ...impulses.map(({ y }) => Math.abs(y) * 1.12));
  const polygon = (positive: boolean): XY[] => [
    ...points.map((l) => [l, positive ? Math.max(product(l), 0) : Math.min(product(l), 0)] as const),
    [lambda[1], 0], [lambda[0], 0],
  ];
  frequencyPanels.overlap.update({ x: lambda, y: [-displayScale, displayScale], xLabel: 'λ (s)', traces: [
    { className: 'plot-blue', evaluate: (l) => input.at(l).re, breaks: input.breaks },
    { className: 'plot-violet', evaluate: shifted, breaks: [t], knots },
  ], stems: impulses, stemsAreImpulses: true });
  frequencyPanels.product.update({ x: lambda, y: [-displayScale, displayScale], xLabel: 'λ (s)',
    traces: [{ className: 'plot-neutral', evaluate: product, breaks: [...input.breaks, t], knots }],
    stems: impulses.map((stem) => ({ ...stem, y: stem.y * input.at(stem.x).re })).filter(({ y }) => y !== 0),
    stemsAreImpulses: true,
    areas: [{ points: polygon(true) }, { points: polygon(false), className: 'negative-area' }],
  });
  const selectedOutput = output.value(t);
  frequencyPanels.convolution.update({ x: xTime, y: timeRange, xLabel: 't (s)', guides: [t],
    point: { x: t, y: selectedOutput, className: 'plot-orange' },
    traces: [{ className: 'plot-orange', evaluate: output.value, breaks: output.breaks }],
  });
  renderMathText(note, String.raw`Signed area \(\approx${mathNumber(values.regular)}\)`
    + (system.atoms.length ? String.raw` · impulse contribution \(${mathNumber(values.direct)}\)` : '')
    + String.raw` · \(y(t)=${mathNumber(selectedOutput)}\).`);
}

function refreshControls() {
  const key = inputChoice.value;
  inputOmega.closest('label')!.hidden = !['square', 'triangle', 'sawtooth', 'cosine', 'mixture', 'causalCosine', 'burst'].includes(key);
  inputWidth.closest('label')!.hidden = key !== 'rectangle' && key !== 'burst';
  systemOmega.closest('label')!.hidden = systemKey === 'delay';
  q.closest('label')!.hidden = !systemKey.startsWith('rlc');
  delay.closest('label')!.hidden = systemKey !== 'delay';
  for (const [field, suffix] of [
    [inputOmega, ' rad/s'], [inputWidth, ' s'], [q, ''], [delay, ' s'],
  ] as const) showValue(field, element(root, '#' + field.id + '-value'), displayNumber(field.valueAsNumber) + suffix);
  const title = systemOmega.closest('label')!.querySelector('.field-title')!;
  title.firstChild!.textContent = systemKey.startsWith('rlc') ? 'Natural frequency ' : 'Cutoff angular frequency ';
  const frequency = frequencyNumber.format(system.settings.omega);
  showValue(systemOmega, element(root, '#system-omega-value'), frequency + ' rad/s');
  for (const button of systemChoices.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.system === systemKey));
  }
  element(root, '#calculator-system-name').textContent = systemNames[systemKey];
}

function recompute() {
  const signalKey = inputChoice.value as SignalKey;
  const settings: SystemSettings = { omega: systemFrequency(), quality: q.valueAsNumber, delay: delay.valueAsNumber };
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
  updateSpectrum();
  drawImpulse();
  refreshConvolution();
}

function chooseInput(key: SignalKey) {
  inputChoice.value = key;
  markCustom();
  recompute();
}

spectrumHelp.addEventListener('click', () => {
  sigma.value = sigma.defaultValue;
  if (mode.value === 'laplace') chooseInput('step');
  else {
    mode.value = 'laplace';
    updateSpectrum();
  }
  mode.focus();
});
preset.addEventListener('change', () => { applyPreset(preset.value); recompute(); });
for (const field of [inputChoice, inputOmega, inputWidth, systemOmega, q, delay]) {
  field.addEventListener('input', () => { markCustom(); recompute(); });
}
for (const field of [mode, sigma]) field.addEventListener('input', updateSpectrum);
highlightTone.addEventListener('change', drawTime);
systemPlot.addEventListener('change', updateSpectrum);
convolutionToggle.addEventListener('click', () => {
  if (convolutionUnavailable()) {
    chooseInput('rectangle');
    convolutionPanel.hidden = false;
    refreshConvolution();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    convolutionPanel.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  } else {
    convolutionPanel.hidden = !convolutionPanel.hidden;
    refreshConvolution();
  }
});
convolutionTime.addEventListener('input', drawConvolution);
element(root, '#calc-share').addEventListener('click', share);
applyPreset('default');
restore();
recompute();
