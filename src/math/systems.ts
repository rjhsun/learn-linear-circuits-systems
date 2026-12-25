import { add, divide, exp, multiply, real, scale, tau } from './complex';
import type { Complex } from './complex';
import { harmonicTerms, periodicBreaks, synthesise, unitStep } from './signals';
import type { Signal } from './signals';
import { entire, inRoc, integrate, rightOf } from './transforms';
import type { Atom, Roc, SpectrumData } from './transforms';

export const systemNames = {
  rcLow: 'RC low-pass',
  rcHigh: 'RC high-pass',
  rlcLow: 'RLC low-pass',
  rlcBand: 'RLC band-pass',
  delay: 'Ideal delay',
} as const;
export type SystemKey = keyof typeof systemNames;

export interface SystemSettings {
  omega: number;
  quality: number;
  delay: number;
}

export interface System {
  key: SystemKey;
  settings: SystemSettings;
  roc: Roc;
  poles: readonly Complex[];
  zeros: readonly Complex[];
  transfer: (s: Complex) => Complex;
  regular: (t: number) => number;
  atoms: readonly Atom[];
  step: (t: number) => number;
  transferFunctionTex: string;
  frequencyResponseTex: string;
}

export function secondOrderKernel(t: number, omega: number, q: number) {
  if (t < 0) return { k: 0, derivative: 0 };
  const a = omega / (2 * q);
  const discriminant = omega ** 2 - a ** 2;
  if (Math.abs(discriminant) <= omega ** 2 * 1e-12) {
    const factor = Math.exp(-a * t);
    return { k: t * factor, derivative: (1 - a * t) * factor };
  }
  if (discriminant > 0) {
    const b = Math.sqrt(discriminant);
    const factor = Math.exp(-a * t);
    const k = factor * Math.sin(b * t) / b;
    return { k, derivative: factor * Math.cos(b * t) - a * k };
  }
  const d = Math.sqrt(-discriminant);
  const fast = -a - d;
  const slow = -(omega ** 2) / (a + d);
  const k = Math.exp(slow * t) * -Math.expm1((fast - slow) * t) / (slow - fast);
  return { k, derivative: slow * k + Math.exp(fast * t) };
}

export function makeSystem(key: SystemKey, settings: SystemSettings): System {
  const { omega, quality, delay } = settings;
  if (key === 'delay') {
    return { key, settings, roc: entire, poles: [], zeros: [], regular: () => 0, atoms: [{ t: delay, weight: 1 }],
      transfer: (s) => exp(scale(s, -delay)), step: (t) => unitStep(t - delay),
      transferFunctionTex: String.raw`H(s)=e^{-s\tau^{\mathrm d}}`,
      frequencyResponseTex: String.raw`H(j\omega)=e^{-j\omega\tau^{\mathrm d}}` };
  }
  if (key === 'rcLow' || key === 'rcHigh') {
    const low = key === 'rcLow';
    return { key, settings, roc: rightOf(-omega), poles: [real(-omega)], zeros: low ? [] : [real(0)],
      transfer: (s) => divide(low ? real(omega) : s, add(s, real(omega))),
      regular: (t) => t >= 0 ? (low ? 1 : -1) * omega * Math.exp(-omega * t) : 0,
      atoms: low ? [] : [{ t: 0, weight: 1 }],
      step: (t) => t < 0 ? 0 : low ? -Math.expm1(-omega * t) : Math.exp(-omega * t),
      transferFunctionTex: String.raw`H(s)=\frac{${low ? '\\omega_c' : 's'}}{s+\omega_c}`,
      frequencyResponseTex: String.raw`H(j\omega)=\frac{${low ? '\\omega_c' : 'j\\omega'}}{j\omega+\omega_c}` };
  }
  const low = key === 'rlcLow';
  const a = omega / (2 * quality);
  const rightmost = a > omega ? -(omega ** 2) / (a + Math.sqrt(a ** 2 - omega ** 2)) : -a;
  const offset = Math.sqrt(Math.abs(omega ** 2 - a ** 2));
  const poles = a > omega ? [real(rightmost), real(-a - offset)] : [{ re: -a, im: offset }, { re: -a, im: -offset }];
  const kernel = (t: number) => secondOrderKernel(t, omega, quality);
  return {
    key, settings, roc: rightOf(rightmost), atoms: [], poles, zeros: low ? [] : [real(0)],
    transfer: (s) => divide(low ? real(omega ** 2) : scale(s, 2 * a),
      add(add(multiply(s, s), scale(s, 2 * a)), real(omega ** 2))),
    regular: (t) => low ? omega ** 2 * kernel(t).k : 2 * a * kernel(t).derivative,
    step(t) {
      if (t < 0) return 0;
      const { k, derivative } = kernel(t);
      return low ? 1 - derivative - 2 * a * k : 2 * a * k;
    },
    transferFunctionTex: String.raw`H(s)=\frac{${low ? '\\omega_n^2' : '(\\omega_n/Q)s'}}{s^2+(\omega_n/Q)s+\omega_n^2}`,
    frequencyResponseTex: String.raw`H(j\omega)=\frac{${low ? '\\omega_n^2' : 'j(\\omega_n/Q)\\omega'}}{\omega_n^2-\omega^2+j(\omega_n/Q)\omega}`,
  };
}

export function hAt(system: System, sigma: number, omega: number): Complex | null {
  return inRoc(system.roc, sigma) ? system.transfer({ re: sigma, im: omega }) : null;
}

export function filteredSpectrum(input: SpectrumData, system: System, sigma: number): SpectrumData {
  if (input.kind === 'unavailable') return input;
  if (!inRoc(system.roc, sigma)) {
    return { kind: 'unavailable', reason: 'This slice is outside the system ROC, so the input and system transforms cannot be multiplied here.' };
  }
  const factor = (omega: number) => system.transfer({ re: sigma, im: omega });
  if (input.kind === 'lines') {
    return { ...input, terms: input.terms.map((term) => ({
      omega: term.omega, coefficient: multiply(term.coefficient, factor(term.omega)),
    })) };
  }
  return { ...input, at(omega) {
    const value = input.at(omega);
    return value ? multiply(value, factor(omega)) : null;
  } };
}

function squareRcLow(t: number, omega0: number, cutoff: number): number {
  const period = tau / omega0;
  const half = period / 2;
  const cycle = t - period * Math.floor(t / period);
  const peak = Math.tanh(cutoff * period / 4);
  return cycle < half ? 1 - (1 + peak) * Math.exp(-cutoff * cycle)
    : -1 + (1 + peak) * Math.exp(-cutoff * (cycle - half));
}

export interface TimeResponse {
  value: (t: number) => number;
  breaks: readonly number[];
  atoms: readonly Atom[];
  note?: string;
  samples?: number;
}

export function causalConvolution(input: Signal, system: System, t: number) {
  const direct = system.atoms.reduce((sum, atom) => sum + atom.weight * input.at(t - atom.t).re, 0);
  const start = input.finiteStart;
  if (start === undefined) return null;
  if (system.key === 'delay' || t <= start) return { regular: 0, direct, value: direct };
  // Keep the decaying tail negligible and resolve the faster pole or oscillation inside that window.
  const decayRate = -system.roc.lower;
  const activeStart = Math.max(start, t - 28 / decayRate);
  const { omega, quality } = system.settings;
  const kernelRate = system.key === 'rcLow' || system.key === 'rcHigh' ? omega : omega * Math.max(1, 1 / quality);
  const panels = Math.max(12, Math.ceil((t - activeStart) * kernelRate / 5));
  const regular = integrate((x) => input.at(x).re * system.regular(t - x), activeStart, t, panels, input.breaks);
  return { regular, direct, value: regular + direct };
}

export function systemOutput(input: Signal, system: System, lo: number, hi: number): TimeResponse {
  const inputBreaks = input.periodic
    ? periodicBreaks(input.periodic.omega, lo - system.settings.delay, hi, input.periodic.wave === 'square')
    : input.breaks;
  if (input.atoms.length) {
    return {
      value: (t) => input.atoms.reduce((sum, atom) => sum + atom.weight * system.regular(t - atom.t), 0),
      breaks: input.atoms.map((atom) => atom.t),
      atoms: input.atoms.flatMap((a) => system.atoms.map((b) => ({ t: a.t + b.t, weight: a.weight * b.weight }))),
    };
  }
  if (system.key === 'delay') {
    const delay = system.settings.delay;
    return { value: (t) => input.at(t - delay).re, breaks: inputBreaks.map((t) => t + delay), atoms: [] };
  }
  if (input.periodic?.wave === 'square' && (system.key === 'rcLow' || system.key === 'rcHigh')) {
    const low = (t: number) => squareRcLow(t, input.periodic!.omega, system.settings.omega);
    return { value: (t) => system.key === 'rcLow' ? low(t) : input.at(t).re - low(t),
      breaks: inputBreaks, atoms: [], note: 'Exact periodic steady state.' };
  }
  if (input.periodic || input.terms) {
    const cycles = input.periodic ? input.periodic.omega * (hi - lo) / tau : 1;
    const order = Math.max(1, Math.min(63, Math.floor(1400 / (8 * cycles))));
    const partial = input.periodic ? harmonicTerms(input.periodic.wave, input.periodic.omega, order) : input.terms!;
    const terms = partial.map((part) => ({
      omega: part.omega, coefficient: multiply(part.coefficient, system.transfer({ re: 0, im: part.omega })),
    }));
    return { value: (t) => synthesise(terms, t).re, breaks: [], atoms: [],
      samples: input.periodic ? Math.max(250, Math.ceil(8 * order * cycles)) : undefined,
      note: input.periodic ? 'Approximate steady state through |n| = ' + order + '.'
        : 'Exact sinusoidal steady state.' };
  }
  if (input.stepEvents) {
    return { value: (t) => input.stepEvents!.reduce((sum, event) => sum + event.weight * system.step(t - event.t), 0),
      breaks: inputBreaks, atoms: [], note: 'Exact zero-state response.' };
  }
  if (input.finiteStart === undefined) throw new RangeError('This input has no supported time-domain response path.');
  return { value: (t) => causalConvolution(input, system, t)!.value, breaks: inputBreaks, atoms: [],
    note: 'Zero-state response by numerical convolution.' };
}
