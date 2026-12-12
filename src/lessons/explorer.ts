import 'katex/dist/katex.min.css';
import { magnitude, tau } from '../math/complex';
import { makeSignal, periodicBreaks, signalSpectrum, synthesise } from '../math/signals';
import type { SignalKey } from '../math/signals';
import { integrate } from '../math/transforms';
import { mountPlot } from '../visualization/lesson-plot';
import { displayNumber, element } from './dom';
import { mountSpectralPanel } from './spectral-panel';

const root = element<HTMLElement>(document, '#explorer');
const signalChoice = element<HTMLSelectElement>(root, '#explorer-signal');
const units = element<HTMLSelectElement>(root, '#explorer-units');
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

const expressions: Partial<Record<SignalKey, string>> = {
  rectangle: 'X(s) = W exp(−s t₀) sinhc(sW/2)',
  trianglePulse: 'X(s) = W exp(−s t₀) sinhc²(sW/2)',
  impulse: 'X(s) = exp(−s t₀)',
  causalCosine: 'X(s) = s / (s² + ω₀²)',
  causalSine: 'X(s) = ω₀ / (s² + ω₀²)',
  dampedTone: 'X(s) = (s + a) / [(s + a)² + ω₀²]',
  step: 'X(s) = exp(−s t₀) / s',
  ramp: 'X(s) = exp(−s t₀) / s²',
  exponential: 'X(s) = exp(−s t₀) / (s + a)',
  twoSided: 'X(s) = 2a / (a² − s²)',
  gaussian: 'X(s) = b√(2π) exp(b²s²/2)',
  sinc: 'X(jω) = π/Ω inside the band |ω| < Ω',
};

function render() {
  const key = signalChoice.value as SignalKey;
  const laplace = mode.value === 'laplace';
  omega.min = key === 'complex' ? '-22' : '2';
  const omegaTitle = omega.closest('label')!.querySelector('.field-title')!.firstChild!;
  omegaTitle.textContent = key === 'complex' ? 'Signed angular frequency ' : key === 'sinc' ? 'Half-bandwidth Ω ' : 'Angular frequency ';
  const settings = { omega: omega.valueAsNumber, width: width.valueAsNumber, rate: rate.valueAsNumber, shift: shift.valueAsNumber };
  const current = makeSignal(key, settings);
  const maxOmega = Math.max(24, 3.2 * settings.omega);
  const slice = laplace ? sigma.valueAsNumber : 0;
  const data = signalSpectrum(current, laplace ? 'laplace' : 'fourier', slice, maxOmega);
  const timeDomain = { x: [-2.4, 3.8] as const, y: key === 'ramp' ? [-0.45, 5] as const
    : key === 'mixture' ? [-2, 2] as const : [-1.23, 1.23] as const, xLabel: 't (s)' };
  const hz = units.value === 'hz';
  for (const [field, visible, unit] of [
    [omega, usesFrequency.includes(key), ' rad/s'], [width, usesWidth.includes(key), ' s'],
    [rate, usesRate.includes(key), ' s⁻¹'], [shift, usesShift.includes(key), ' s'],
    [sigma, laplace, ' s⁻¹'], [bandwidth, true, ' rad/s'],
  ] as const) {
    field.closest('label')!.hidden = !visible;
    element<HTMLOutputElement>(root, '#' + field.id + '-value').value = displayNumber(field.valueAsNumber) + unit;
  }
  const breaks = current.periodic
    ? periodicBreaks(current.periodic.omega, ...timeDomain.x, current.periodic.wave === 'square') : current.breaks;
  const original = { evaluate: (t: number) => current.at(t).re, breaks, className: 'plot-blue' };
  const traces = key === 'complex'
    ? [original, { evaluate: (t: number) => current.at(t).im, className: 'plot-orange', breaks: [] }]
    : [original];
  time.update({ ...timeDomain, traces, stemsAreImpulses: true,
    stems: current.atoms.map((atom) => ({ x: atom.t, y: atom.weight })) });
  element(root, '#explorer-meaning').textContent = current.explanation + (key === 'complex' ? ' Blue shows real part. Orange shows imaginary part.' : '');
  const roc = current.laplace?.roc;
  const statement = !roc ? 'No ordinary bilateral ROC.' : !Number.isFinite(roc.lower) && !Number.isFinite(roc.upper)
    ? 'ROC: all finite σ.' : Number.isFinite(roc.upper)
      ? 'ROC: ' + displayNumber(roc.lower) + ' < σ < ' + displayNumber(roc.upper) + '.'
      : 'ROC: σ > ' + displayNumber(roc.lower) + '.';
  const expression = expressions[key] ?? (data.kind === 'lines' ? 'The stems show weighted impulses.' : '');
  element(root, '#explorer-roc').textContent = expression + (expression ? '  ·  ' : '') + statement
    + (laplace && data.kind !== 'unavailable' ? ' The plot is scaled to fit this vertical slice.' : '');
  spectrum.set(data, maxOmega, hz);
  if (!optional.open) return;

  const limit = bandwidth.valueAsNumber;
  const frequencyWindow = Math.max(maxOmega, limit + 1);
  const axisScale = hz ? tau : 1;
  const x = [-frequencyWindow / axisScale, frequencyWindow / axisScale] as const;
  const status = element<HTMLElement>(root, '#reconstruction-state');
  if (data.kind === 'unavailable') {
    status.textContent = 'Reconstruction needs an available transform. ' + data.reason;
    bandPlot.update({ x, y: [0, 1], xLabel: hz ? 'f (Hz)' : 'ω (rad/s)' });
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
    x, y: [0, magnitudeLimit * 1.1], xLabel: hz ? 'f (Hz)' : 'ω (rad/s)', band: [-limit / axisScale, limit / axisScale],
    ...(data.kind === 'lines'
      ? { stemsAreImpulses: true, stems: data.terms.map((part) => ({
        x: part.omega / axisScale, y: tau * magnitude(part.coefficient),
      })) }
      : { traces: [{ className: 'plot-orange', breaks: data.breaks?.map((v) => v / axisScale),
        evaluate: (frequency: number) => { const value = data.at(frequency * axisScale); return value ? magnitude(value) : null; } }] }),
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
  status.textContent = data.kind === 'lines'
    ? 'The curve sums ' + terms.length + ' signed lines in the shaded band. Periodic series displays are bounded by the plotted frequency window.'
    : 'Approximate real-part reconstruction from the shaded band by numerical quadrature.'
      + (laplace ? ' Inversion uses the selected vertical line.' : '');
}

for (const control of [signalChoice, mode, units, omega, width, rate, shift, sigma, bandwidth]) {
  control.addEventListener('input', render);
}
optional.addEventListener('toggle', render);
render();
