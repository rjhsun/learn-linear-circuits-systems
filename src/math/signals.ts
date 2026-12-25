import { add, divide, exp, multiply, polar, real, scale, tau } from './complex';
import type { Complex } from './complex';
import { entire, inRoc, mergeTerms, rectangularKnots, rectangularTransform, rightOf, sinc, sinhc } from './transforms';
import type { Atom, LaplacePair, SpectrumData, Term } from './transforms';

export const signalNames = {
  rectangle: 'Rectangular pulse',
  trianglePulse: 'Triangular pulse',
  impulse: 'Impulse',
  constant: 'Constant',
  cosine: 'Everlasting cosine',
  sine: 'Everlasting sine',
  complex: 'Complex exponential',
  causalCosine: 'Switched-on cosine',
  causalSine: 'Switched-on sine',
  dampedTone: 'Damped sinusoid',
  burst: 'Sinusoidal burst',
  step: 'Unit step',
  ramp: 'Ramp',
  exponential: 'Causal decaying exponential',
  twoSided: 'Two-sided exponential',
  gaussian: 'Gaussian pulse',
  sinc: 'Sinc pulse',
  square: 'Square wave',
  triangle: 'Triangle wave',
  sawtooth: 'Sawtooth wave',
  mixture: 'Three-tone mixture',
} as const;

export type SignalKey = keyof typeof signalNames;
export type Wave = 'square' | 'triangle' | 'sawtooth';

export interface SignalSettings {
  omega: number;
  width: number;
  rate: number;
  shift: number;
  burstSine?: boolean;
}
export const signalDefaults: SignalSettings = { omega: tau, width: 1, rate: 1, shift: 0 };

export interface Signal {
  key: SignalKey;
  at: (t: number) => Complex;
  breaks: readonly number[];
  atoms: readonly Atom[];
  terms?: readonly Term[];
  periodic?: { omega: number; wave: Wave };
  laplace?: LaplacePair;
  fourierKnots?: (limit: number) => number[];
  fourier?: Extract<SpectrumData, { kind: 'density' }>;
  finiteStart?: number;
  stepEvents?: readonly Atom[];
  explanation: string;
}

export const unitStep = (t: number) => t < 0 ? 0 : 1;

export function toneTerms(omega: number, amplitude = 1, phase = 0): Term[] {
  if (omega === 0) return [{ omega: 0, coefficient: real(amplitude * Math.cos(phase)) }];
  const plus = polar(amplitude * 0.5, phase);
  return [{ omega: -omega, coefficient: { re: plus.re, im: -plus.im } },
    { omega, coefficient: plus }];
}

export function synthesise(terms: readonly Term[], t: number): Complex {
  let re = 0;
  let im = 0;
  for (const term of terms) {
    const theta = term.omega * t;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    re += term.coefficient.re * cos - term.coefficient.im * sin;
    im += term.coefficient.re * sin + term.coefficient.im * cos;
  }
  return { re, im };
}

export function periodicValue(wave: Wave, cycles: number): number {
  const fraction = cycles - Math.floor(cycles);
  switch (wave) {
    case 'square': return fraction < 0.5 ? 1 : -1;
    case 'triangle': return 2 / Math.PI * Math.asin(Math.sin(tau * fraction));
    case 'sawtooth': return 2 * fraction - 1;
  }
}

export function seriesCoefficient(wave: Wave, n: number): Complex {
  if (n === 0) return real(0);
  if (wave === 'sawtooth') return { re: 0, im: 1 / (Math.PI * n) };
  if (Math.abs(n) % 2 === 0) return real(0);
  if (wave === 'square') return { re: 0, im: -2 / (Math.PI * n) };
  return { re: 0, im: -Math.sign(n) * Math.sin(Math.abs(n) * Math.PI / 2) * 4 / (Math.PI ** 2 * n * n) };
}

export function harmonicTerms(wave: Wave, omega: number, order: number): Term[] {
  return Array.from({ length: order * 2 + 1 }, (_, index) => index - order)
    .map((n) => ({ omega: n * omega, coefficient: seriesCoefficient(wave, n) }))
    .filter(({ coefficient }) => coefficient.re !== 0 || coefficient.im !== 0);
}

export function periodicBreaks(omega: number, lo: number, hi: number, halfCycles = true): number[] {
  const step = tau / omega / (halfCycles ? 2 : 1);
  const start = Math.ceil(lo / step);
  const stop = Math.floor(hi / step);
  return Array.from({ length: Math.max(0, stop - start + 1) }, (_, i) => (i + start) * step);
}

export function bandImpulse(omega: number, t: number): number {
  return omega / Math.PI * sinc(omega * t);
}

export function makeSignal(key: SignalKey, settings: SignalSettings = signalDefaults): Signal {
  const { omega, width, rate, shift } = settings;
  const base = { key, breaks: [] as readonly number[], atoms: [] as readonly Atom[] };
  const low = shift - width / 2;
  const high = shift + width / 2;
  switch (key) {
    case 'rectangle':
      return { ...base, breaks: [low, high], finiteStart: low,
        at: (t) => real(t >= low && t < high ? 1 : 0),
        stepEvents: [{ t: low, weight: 1 }, { t: high, weight: -1 }],
        laplace: { roc: entire, value: (s) => rectangularTransform(s, width, shift) },
        fourierKnots: (limit) => rectangularKnots(width, limit),
        explanation: 'A wider pulse gives a narrower sinc-shaped Fourier density.' };
    case 'trianglePulse':
      return { ...base, breaks: [shift - width, shift, shift + width], finiteStart: shift - width,
        at: (t) => real(Math.max(0, 1 - Math.abs(t - shift) / width)),
        fourierKnots: (limit) => rectangularKnots(width, limit),
        laplace: { roc: entire, value(s) {
          const factor = sinhc(scale(s, width / 2));
          return scale(multiply(exp(scale(s, -shift)), multiply(factor, factor)), width);
        } },
        explanation: 'Width is the half-base. Two rectangular pulses convolved give the triangular shape and a sinc-squared spectrum.' };
    case 'impulse':
      return { ...base, at: () => real(0), atoms: [{ t: shift, weight: 1 }], finiteStart: shift,
        laplace: { roc: entire, value: (s) => exp(scale(s, -shift)) },
        explanation: 'The arrow marks unit impulse weight. Its Fourier magnitude is flat and delay appears as linear phase.' };
    case 'constant':
      return { ...base, at: () => real(1), terms: [{ omega: 0, coefficient: real(1) }],
        explanation: 'An all-time constant is one real DC line.' };
    case 'cosine':
    case 'sine':
    case 'complex': {
      const imaginary = key === 'sine';
      const terms = key === 'complex' ? [{ omega, coefficient: real(1) }]
        : toneTerms(omega, 1, imaginary ? -Math.PI / 2 : 0);
      return { ...base, at: (t) => synthesise(terms, t), terms,
        explanation: key === 'complex' ? 'One complex rotation gives one signed line.' : 'An everlasting real tone has a conjugate pair of Fourier lines.' };
    }
    case 'causalCosine':
    case 'causalSine':
    case 'dampedTone': {
      const decay = key === 'dampedTone' ? rate : 0;
      const phase = key === 'causalSine' ? -Math.PI / 2 : 0;
      const terms = toneTerms(omega, 1, phase);
      return { ...base, breaks: [0], finiteStart: 0, at: (t) => real(t < 0 ? 0 : Math.exp(-decay * t) * Math.cos(omega * t + phase)),
        laplace: { roc: rightOf(-decay), value(s) {
          return terms.reduce((sum, term) => add(sum, divide(term.coefficient, { re: s.re + decay, im: s.im - term.omega })), real(0));
        } },
        explanation: 'The signal starts at zero time. Exponential weighting must make its tail decay for an ordinary bilateral transform.' };
    }
    case 'burst': {
      const phase = settings.burstSine ? -Math.PI / 2 : 0;
      // The carrier phase is defined at the center of the gate.
      const terms = toneTerms(omega, 1, phase - omega * shift);
      return { ...base, breaks: [low, high], finiteStart: low,
        at: (t) => real(t >= low && t < high ? Math.cos(omega * (t - shift) + phase) : 0),
        laplace: { roc: entire, value(s) {
          return terms.reduce((sum, term) =>
            add(sum, multiply(term.coefficient, rectangularTransform({ re: s.re, im: s.im - term.omega }, width, shift))), real(0));
        } },
        explanation: 'The finite gate replaces the two ideal lines with shifted sinc lobes.' };
    }
    case 'step':
    case 'ramp':
      return { ...base, breaks: [shift], finiteStart: shift, stepEvents: key === 'step' ? [{ t: shift, weight: 1 }] : undefined,
        at: (t) => real(t < shift ? 0 : key === 'step' ? 1 : t - shift),
        laplace: { roc: rightOf(0), value: (s) =>
          divide(exp(scale(s, -shift)), key === 'step' ? s : multiply(s, s)) },
        explanation: 'These causal signals need positive weighting for an ordinary transform. Their generalized Fourier spectra require distributions.' };
    case 'exponential':
      return { ...base, breaks: [shift], finiteStart: shift,
        at: (t) => real(t < shift ? 0 : Math.exp(-rate * (t - shift))),
        laplace: { roc: rightOf(-rate), value: (s) => divide(exp(scale(s, -shift)), add(s, real(rate))) },
        explanation: 'The causal decay keeps the imaginary axis inside the region of convergence.' };
    case 'twoSided':
      return { ...base, breaks: [0], at: (t) => real(Math.exp(-rate * Math.abs(t))),
        laplace: { roc: { lower: -rate, upper: rate }, value: (s) =>
          divide(real(2 * rate), add(real(rate * rate), scale(multiply(s, s), -1))) },
        explanation: 'The signal decays in both directions, so the region of convergence is a vertical strip.' };
    case 'gaussian':
      return { ...base, at: (t) => real(Math.exp(-(t ** 2) / (2 * width ** 2))),
        laplace: { roc: entire, value: (s) => scale(exp(scale(multiply(s, s), width ** 2 / 2)), width * Math.sqrt(tau)) },
        explanation: 'A Gaussian transforms into a Gaussian along the Fourier axis. Here width is the standard deviation in time.' };
    case 'sinc':
      return { ...base, at: (t) => real(sinc(omega * t)),
        fourier: { kind: 'density', breaks: [-omega, omega], at: (w) => {
          const distance = Math.abs(w);
          return real(distance < omega ? Math.PI / omega : distance === omega ? Math.PI / (2 * omega) : 0);
        } },
        explanation: 'A unit-peak sinc has a rectangular Fourier density. Its endpoint convention does not change the inverse integral.' };
    case 'square':
    case 'triangle':
    case 'sawtooth':
      return { ...base, at: (t) => real(periodicValue(key, omega * t / tau)), periodic: { wave: key, omega },
        explanation: 'The everlasting periodic signal has discrete harmonics. The viewer shows the lines in the chosen frequency window.' };
    case 'mixture': {
      const terms = mergeTerms([ ...toneTerms(omega, 0.9), ...toneTerms(2 * omega, 0.55, -0.6), ...toneTerms(3 * omega, 0.36, 0.3) ]);
      return { ...base, terms, at: (t) => synthesise(terms, t),
        explanation: 'Each of the three real tones contributes a conjugate pair of Fourier lines.' };
    }
  }
}

export function signalSpectrum(signal: Signal, mode: 'fourier' | 'laplace', sigma: number, maxOmega: number): SpectrumData {
  if (mode === 'fourier') {
    if (signal.terms) return { kind: 'lines', terms: signal.terms };
    if (signal.periodic) {
      const { omega, wave } = signal.periodic;
      return { kind: 'lines', terms: harmonicTerms(wave, omega, Math.min(63, Math.floor(maxOmega / omega))), finitePreview: true };
    }
    if (signal.fourier) return signal.fourier;
    if (signal.key === 'step' || signal.key === 'ramp') {
      return { kind: 'unavailable', reason: 'The generalized Fourier transform involves singular terms.' };
    }
  }
  if (!signal.laplace) {
    return { kind: 'unavailable', reason: 'This signal has no open region of convergence for an ordinary bilateral Laplace transform.' };
  }
  const { roc, value } = signal.laplace;
  const slice = mode === 'fourier' ? 0 : sigma;
  if (!inRoc(roc, slice)) {
    return { kind: 'unavailable', reason: mode === 'fourier' ? 'This signal has no ordinary Fourier transform.'
      : 'The selected slice lies outside the ordinary region of convergence.' };
  }
  return { kind: 'density', at: (omega) => value({ re: slice, im: omega }),
    knots: slice === 0 ? signal.fourierKnots?.(maxOmega) : undefined };
}
