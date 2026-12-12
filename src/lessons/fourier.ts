import 'katex/dist/katex.min.css';
import { scale, tau } from '../math/complex';
import { bandImpulse, harmonicTerms, makeSignal, periodicBreaks, periodicValue, seriesCoefficient, synthesise, toneTerms } from '../math/signals';
import type { Wave } from '../math/signals';
import { rectangularTransform } from '../math/transforms';
import { mountPlot } from '../visualization/lesson-plot';
import { controls, displayNumber, element } from './dom';

const harmonics = element<HTMLElement>(document, '#harmonics');
const waveform = element<HTMLSelectElement>(harmonics, '#series-wave');
const order = element<HTMLInputElement>(harmonics, '#series-count');
const focus = element<HTMLInputElement>(harmonics, '#series-focus');
const showFocus = element<HTMLInputElement>(harmonics, '#series-component');
const seriesTime = mountPlot(element(harmonics, '#series-time'), 'Exact periodic wave and its finite Fourier sum');
const coefficients = mountPlot(element(harmonics, '#series-spectrum'), 'Signed imaginary Fourier-series coefficients');
const formWindow = [-0.8, 1.2] as const;
controls(harmonics, () => {
  const wave = waveform.value as Wave;
  const n = order.valueAsNumber;
  focus.max = String(n);
  if (focus.valueAsNumber > n) focus.value = String(n);
  element<HTMLOutputElement>(harmonics, '#series-count-value').value = String(n);
  element<HTMLOutputElement>(harmonics, '#series-focus-value').value = focus.value;
  focus.closest('label')!.hidden = !showFocus.checked;
  const terms = harmonicTerms(wave, tau, n);
  const traces = [
    { evaluate: (t: number) => periodicValue(wave, t), className: 'plot-reference',
      breaks: wave === 'triangle' ? [] : periodicBreaks(tau, ...formWindow, wave === 'square') },
    { evaluate: (t: number) => synthesise(terms, t).re, className: 'plot-blue', samples: Math.max(230, n * 18) },
  ];
  const selected = focus.valueAsNumber;
  if (showFocus.checked) traces.splice(1, 0, {
    evaluate: (t) => synthesise(terms.filter((term) => Math.abs(term.omega / tau) === selected), t).re,
    className: 'plot-orange',
    breaks: [],
  });
  seriesTime.update({ x: formWindow, y: [-1.38, 1.38], xLabel: 't / T', traces });
  const visibleOrder = Math.max(7, n + 1);
  coefficients.update({
    x: [-visibleOrder, visibleOrder], y: [-0.75, 0.75], xLabel: 'n (±' + visibleOrder + ')', yLabel: 'Im cₙ',
    stems: Array.from({ length: n * 2 + 1 }, (_, i) => i - n)
      .filter((k) => seriesCoefficient(wave, k).im !== 0)
      .map((k) => ({ x: k, y: seriesCoefficient(wave, k).im,
        className: showFocus.checked && Math.abs(k) === selected ? 'plot-orange' : 'plot-blue' })),
  });
});

const train = element<HTMLElement>(document, '#pulse-limit');
const period = element<HTMLInputElement>(train, '#train-period');
const compare = element<HTMLInputElement>(train, '#train-scaled');
const pulseTime = mountPlot(element(train, '#train-time'), 'Periodic repetition of a fixed-width rectangular pulse');
const pulseSpectrum = mountPlot(element(train, '#train-spectrum'), 'Series coefficient samples and exact transform of one pulse');
const isolated = makeSignal('rectangle');
controls(train, () => {
  const t = period.valueAsNumber;
  const scaled = compare.checked;
  const omega0 = tau / t;
  const extent = 32;
  const boundaries = Array.from({ length: 17 }, (_, index) => (index - 8) * t)
    .flatMap((center) => [center - 0.5, center + 0.5]);
  const transform = (w: number) => rectangularTransform({ re: 0, im: w }, 1).re;
  const lines = Array.from({ length: 2 * Math.floor(extent / omega0) + 1 }, (_, index) => index - Math.floor(extent / omega0));
  element<HTMLOutputElement>(train, '#train-period-value').value = displayNumber(t) + ' s';
  pulseTime.update({ x: [-8.2, 8.2], y: [-0.2, 1.2], xLabel: 't (s)', traces: [
    { className: 'plot-blue', breaks: boundaries,
      evaluate: (time) => isolated.at(time - Math.floor(time / t + 0.5) * t).re },
    { className: 'plot-orange plot-component', breaks: isolated.breaks, evaluate: (time) => isolated.at(time).re },
  ] });
  pulseSpectrum.update({ x: [-extent, extent], y: [-0.3, 1.15], xLabel: 'ω (rad/s)',
    yLabel: scaled ? 'T cₙ and P(jω)' : 'Raw cₙ',
    stems: lines.map((line) => ({ x: line * omega0, y: transform(line * omega0) / (scaled ? 1 : t) })),
    traces: scaled ? [{ className: 'plot-reference', evaluate: transform }] : [],
  });
  element(train, '#train-note').textContent = 'Line spacing Δω = ' + displayNumber(omega0) + ' rad/s. '
    + (scaled ? 'Stem heights are scaled by T to match the single pulse envelope.' : 'Stem heights are the raw series coefficients P/T.');
});

const duration = element<HTMLElement>(document, '#band-duration');
const example = element<HTMLSelectElement>(duration, '#band-example');
const band = element<HTMLInputElement>(duration, '#band-limit');
const length = element<HTMLInputElement>(duration, '#burst-duration');
const carrier = element<HTMLSelectElement>(duration, '#burst-carrier');
const allTime = element<HTMLInputElement>(duration, '#burst-limit');
const inTime = mountPlot(element(duration, '#band-time'), 'A waveform localized in time');
const inFrequency = mountPlot(element(duration, '#band-spectrum'), 'Continuous signed spectrum of the waveform');
controls(duration, () => {
  const burst = example.value === 'burst';
  for (const field of [length, carrier, allTime]) field.closest('label')!.hidden = !burst;
  length.disabled = burst && allTime.checked;
  band.closest('label')!.hidden = burst;
  const omega = band.valueAsNumber;
  const width = length.valueAsNumber;
  element<HTMLOutputElement>(duration, '#band-limit-value').value = displayNumber(omega) + ' rad/s';
  element<HTMLOutputElement>(duration, '#burst-duration-value').value = displayNumber(width) + ' s';
  if (burst && allTime.checked) {
    const sine = carrier.value === 'sin';
    const terms = toneTerms(11, 1, sine ? -Math.PI / 2 : 0);
    inTime.update({ x: [-3, 3], y: [-1.12, 1.12], xLabel: 't (s)',
      traces: [{ evaluate: (t) => synthesise(terms, t).re, className: 'plot-blue' }] });
    inFrequency.update({ x: [-44, 44], y: [-3.7, 3.7], xLabel: 'ω (rad/s)',
      yLabel: sine ? 'Im W' : 'Re W', stemsAreImpulses: true,
      stems: terms.map(({ omega, coefficient }) => {
        const weight = scale(coefficient, tau);
        return { x: omega, y: sine ? weight.im : weight.re, className: 'plot-orange' };
      }),
    });
    element(duration, '#band-note').textContent = 'At infinite duration, the lobes give way to two weighted impulses. Arrow height shows W = 2πC.';
  } else if (burst) {
    const signal = makeSignal('burst', { omega: 11, width, shift: 0, rate: 1, burstSine: carrier.value === 'sin' });
    const at = (w: number) => signal.laplace!.value({ re: 0, im: w });
    inTime.update({ x: [-3, 3], y: [-1.12, 1.12], xLabel: 't (s)',
      traces: [{ evaluate: (t) => signal.at(t).re, breaks: signal.breaks, className: 'plot-blue' }] });
    inFrequency.update({ x: [-44, 44], y: [-1.9, 1.9], xLabel: 'ω (rad/s)', yLabel: carrier.value === 'sin' ? 'Im X' : 'Re X',
      traces: [{ className: 'plot-orange', evaluate: (w) => carrier.value === 'sin' ? at(w).im : at(w).re }],
      guides: [-11, 11],
    });
    element(duration, '#band-note').textContent = 'The carrier stays at 11 rad/s. A longer burst gives narrower, taller lobes centered at ±11 rad/s.';
  } else {
    inTime.update({ x: [-3, 3], y: [-1.55, 6.1], xLabel: 't (s)',
      traces: [{ evaluate: (t) => bandImpulse(omega, t), className: 'plot-blue' }] });
    inFrequency.update({ x: [-22, 22], y: [-0.15, 1.15], xLabel: 'ω (rad/s)', yLabel: 'Unit density', band: [-omega, omega],
      traces: [{ evaluate: (w) => Math.abs(w) <= omega ? 1 : 0, breaks: [-omega, omega], className: 'plot-orange' }] });
    element(duration, '#band-note').textContent = 'Increasing bandwidth makes the central lobe narrower and raises its peak to Ω/π.';
  }
});
