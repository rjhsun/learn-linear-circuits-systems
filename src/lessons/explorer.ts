import { magnitude, tau } from '../math/complex';
import { makeSignal, periodicBreaks, signalSpectrum, synthesise } from '../math/signals';
import type { SignalKey } from '../math/signals';
import { integrate } from '../math/transforms';
import { mountPlot } from '../visualization/lesson-plot';
import { displayNumber, element, showValue } from './dom';
import { mathNumber, renderMathText } from './math-text';
import { mountSpectralPanel } from './spectral-panel';

const root = element<HTMLElement>(document, '#explorer');
const signalChoice = element<HTMLSelectElement>(root, '#explorer-signal');
const mode = element<HTMLSelectElement>(root, '#explorer-mode');
const omega = element<HTMLInputElement>(root, '#explorer-omega');
const width = element<HTMLInputElement>(root, '#explorer-width');
const rate = element<HTMLInputElement>(root, '#explorer-rate');
const shift = element<HTMLInputElement>(root, '#explorer-shift');
const sigma = element<HTMLInputElement>(root, '#explorer-sigma');
const bandwidth = element<HTMLInputElement>(root, '#reconstruction-band');
const optional = bandwidth.closest('details')!;
const time = mountPlot(element(root, '#explorer-time'), 'Time-domain signal');
const spectrum = mountSpectralPanel(element(root, '#explorer-spectrum'), { name: 'Exact transform spectrum' });
const bandPlot = mountPlot(element(root, '#reconstruction-spectrum'), 'Spectral magnitude and the retained frequency band');
const reconstruction = mountPlot(element(root, '#reconstruction-time'), 'Original signal and finite-band reconstruction');

const usesFrequency: SignalKey[] = ['cosine', 'sine', 'complex', 'causalCosine', 'causalSine', 'dampedTone', 'burst', 'square', 'triangle', 'sawtooth', 'sinc', 'mixture'];
const usesWidth: SignalKey[] = ['rectangle', 'trianglePulse', 'burst', 'gaussian'];
const usesRate: SignalKey[] = ['dampedTone', 'exponential', 'twoSided'];
const usesShift: SignalKey[] = ['rectangle', 'trianglePulse', 'impulse', 'burst', 'step', 'ramp', 'exponential'];

// Scale each pulse by its widest setting so that a narrow pulse has a visibly smaller spectrum.
const widest = Number(width.max);
const fourierPeaks: Partial<Record<SignalKey, number>> = {
  rectangle: widest, trianglePulse: widest, burst: widest / 2, gaussian: widest * Math.sqrt(tau),
};

const laplaceExpressions: Partial<Record<SignalKey, string>> = {
  rectangle: String.raw`W e^{-s t_0}\operatorname{sinhc}(sW/2)`,
  trianglePulse: String.raw`W e^{-s t_0}\operatorname{sinhc}^{2}(sW/2)`,
  impulse: String.raw`e^{-s t_0}`,
  causalCosine: String.raw`\frac{s}{s^2+\omega_0^2}`,
  causalSine: String.raw`\frac{\omega_0}{s^2+\omega_0^2}`,
  dampedTone: String.raw`\frac{s+a}{(s+a)^2+\omega_0^2}`,
  burst: String.raw`\frac{W}{2}e^{-s t_0}\allowbreak\,{\sum_{\epsilon=\pm1}\operatorname{sinhc}\bigl((s+\epsilon j\omega_0)W/2\bigr)}`,
  step: String.raw`\frac{e^{-s t_0}}{s}`,
  ramp: String.raw`\frac{e^{-s t_0}}{s^2}`,
  exponential: String.raw`\frac{e^{-s t_0}}{s+a}`,
  twoSided: String.raw`\frac{2a}{a^2-s^2}`,
  gaussian: String.raw`b\sqrt{2\pi}\,e^{b^2s^2/2}`,
};

const fourierExpressions: Partial<Record<SignalKey, string>> = {
  rectangle: String.raw`W e^{-j\omega t_0}\operatorname{sinc}(\omega W/2)`,
  trianglePulse: String.raw`W e^{-j\omega t_0}\operatorname{sinc}^{2}(\omega W/2)`,
  impulse: String.raw`e^{-j\omega t_0}`,
  dampedTone: String.raw`\frac{a+j\omega}{(a+j\omega)^2+\omega_0^2}`,
  burst: String.raw`\frac{W}{2}e^{-j\omega t_0}\allowbreak\,{\sum_{\epsilon=\pm1}\operatorname{sinc}\bigl((\omega+\epsilon\omega_0)W/2\bigr)}`,
  exponential: String.raw`\frac{e^{-j\omega t_0}}{a+j\omega}`,
  twoSided: String.raw`\frac{2a}{a^2+\omega^2}`,
  gaussian: String.raw`b\sqrt{2\pi}\,e^{-b^2\omega^2/2}`,
  sinc: String.raw`\frac{\pi}{\Omega},\quad |\omega|<\Omega`,
};

function render() {
  const key = signalChoice.value as SignalKey;
  const laplace = mode.value === 'laplace';
  omega.min = key === 'complex' ? '-22' : '2';
  const omegaTitle = element<HTMLElement>(root, '#explorer-omega-label');
  renderMathText(omegaTitle, key === 'complex' ? 'Signed angular frequency'
    : key === 'sinc' ? String.raw`Half-bandwidth \(\Omega\)` : 'Angular frequency');
  const settings = { omega: omega.valueAsNumber, width: width.valueAsNumber, rate: rate.valueAsNumber, shift: shift.valueAsNumber };
  const current = makeSignal(key, settings);
  const maxOmega = Math.max(24, 3.2 * settings.omega);
  const slice = laplace ? sigma.valueAsNumber : 0;
  const data = signalSpectrum(current, laplace ? 'laplace' : 'fourier', slice, maxOmega);
  const timeDomain = { x: [-2.4, 3.8] as const, y: key === 'ramp' ? [-0.45, 5] as const
    : key === 'mixture' ? [-2, 2] as const : [-1.23, 1.23] as const, xLabel: 't (s)' };
  for (const [field, visible, unit] of [
    [omega, usesFrequency.includes(key), ' rad/s'], [width, usesWidth.includes(key), ' s'],
    [rate, usesRate.includes(key), ' s⁻¹'], [shift, usesShift.includes(key), ' s'],
    [sigma, laplace, ' s⁻¹'], [bandwidth, true, ' rad/s'],
  ] as const) {
    field.closest('label')!.hidden = !visible;
    showValue(field, element(root, '#' + field.id + '-value'), displayNumber(field.valueAsNumber) + unit);
  }
  const breaks = current.periodic
    ? periodicBreaks(current.periodic.omega, ...timeDomain.x, current.periodic.wave === 'square') : current.breaks;
  const original = { evaluate: (t: number) => current.at(t).re, breaks, className: 'plot-blue' };
  const traces = key === 'complex'
    ? [original, { evaluate: (t: number) => current.at(t).im, className: 'plot-part-2 plot-component', breaks: [] }]
    : [original];
  time.update({ ...timeDomain, traces, stemsAreImpulses: true,
    stems: current.atoms.map((atom) => ({ x: atom.t, y: atom.weight })) });
  element(root, '#explorer-meaning').textContent = current.explanation;
  element<HTMLElement>(root, '#complex-time-key').hidden = key !== 'complex';
  const roc = current.laplace?.roc;
  const statement = !roc ? 'No ordinary bilateral ROC.' : !Number.isFinite(roc.lower) && !Number.isFinite(roc.upper)
    ? String.raw`ROC: all finite \(\sigma\).`
    : Number.isFinite(roc.upper)
      ? String.raw`ROC: \(${mathNumber(roc.lower)} < \sigma < ${mathNumber(roc.upper)}\).`
      : String.raw`ROC: \(\sigma > ${mathNumber(roc.lower)}\).`;
  element(root, '#explorer-prompt').textContent = usesWidth.includes(key) && !laplace
    ? 'Narrow the pulse. Its spectrum drops and spreads out.'
    : 'Change the signal and compare it with its spectrum.';
  const formula = element<HTMLElement>(root, '#explorer-formula');
  const transform = laplace ? 'X(s)' : String.raw`X(j\omega)`;
  const expression = laplace ? laplaceExpressions[key]
    : data.kind === 'lines' ? String.raw`2\pi\sum_k c_k\delta(\omega-\omega_k)` : fourierExpressions[key];
  const equation = expression ? String.raw`\(${transform}=${expression}\)`
    : data.kind === 'unavailable' ? String.raw`No ordinary \(${transform}\).` : '';
  const details = [equation, laplace ? undefined : statement].filter(Boolean).join(expression ? ' · ' : ' ');
  renderMathText(formula, details);
  formula.hidden = !details;
  const rocNote = element<HTMLElement>(root, '#explorer-roc');
  renderMathText(rocNote, statement);
  rocNote.hidden = !laplace || !roc;
  const peak = laplace || data.kind !== 'density' ? undefined : fourierPeaks[key];
  spectrum.set(data, maxOmega, peak && peak * 1.04);
  if (!optional.open) return;

  const limit = bandwidth.valueAsNumber;
  const frequencyWindow = Math.max(maxOmega, limit + 1);
  const x = [-frequencyWindow, frequencyWindow] as const;
  const status = element<HTMLElement>(root, '#reconstruction-state');
  status.hidden = data.kind !== 'unavailable';
  if (data.kind === 'unavailable') {
    status.textContent = data.reason;
    bandPlot.update({ x, y: [0, 1], xLabel: 'ω (rad/s)' });
    reconstruction.update({ ...timeDomain, traces: [{ ...original, className: 'plot-reference' }] });
    return;
  }
  const magnitudeLimit = data.kind === 'lines'
    ? Math.max(0.1, ...data.terms.map((part) => tau * magnitude(part.coefficient)))
    : Math.max(0.1, ...Array.from({ length: 81 }, (_, index) => {
      const value = data.at((index / 40 - 1) * frequencyWindow);
      return value ? magnitude(value) : 0;
    }));
  bandPlot.update({
    x, y: [0, magnitudeLimit * 1.1], xLabel: 'ω (rad/s)', band: [-limit, limit],
    ...(data.kind === 'lines'
      ? { stemsAreImpulses: true, stems: data.terms.map((part) => ({
        x: part.omega, y: tau * magnitude(part.coefficient),
      })) }
      : { traces: [{ className: 'plot-blue', breaks: data.breaks,
        evaluate: (frequency: number) => { const value = data.at(frequency); return value ? magnitude(value) : null; } }] }),
  });
  const terms = data.kind === 'lines' ? data.terms.filter((part) => Math.abs(part.omega) <= limit) : [];
  const inverse = (t: number) => {
    if (data.kind === 'lines') return synthesise(terms, t).re;
    return Math.exp(slice * t) / tau * integrate((w) => {
      const value = data.at(w);
      return value ? value.re * Math.cos(w * t) - value.im * Math.sin(w * t) : 0;
    }, -limit, limit, 32, data.breaks);
  };
  reconstruction.update({ ...timeDomain, traces: [{ ...original, className: 'plot-reference' },
    { evaluate: inverse, className: 'plot-blue' }],
    stems: current.atoms.map((atom) => ({ x: atom.t, y: atom.weight, className: 'plot-reference' })), stemsAreImpulses: true,
  });
}

for (const control of [signalChoice, mode, omega, width, rate, shift, sigma, bandwidth]) {
  control.addEventListener('input', render);
}
optional.addEventListener('toggle', render);
render();
