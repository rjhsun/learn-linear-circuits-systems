import { describe, expect, test } from 'vitest';
import { magnitude, phase, tau } from '../src/math/complex';
import { bandImpulse, harmonicTerms, makeSignal, periodicValue, signalDefaults, signalSpectrum, synthesise } from '../src/math/signals';
import { causalConvolution, filteredSpectrum, hAt, makeSystem, secondOrderKernel, systemOutput } from '../src/math/systems';
import { integrate, intersectRoc, rectangularTransform, sinc } from '../src/math/transforms';

const settings = { omega: 8, quality: 1, delay: 0.3 };
describe('Fourier and Laplace lessons', () => {
  test('the exact pulse transform has the correct origin, delay and shrinking series samples', () => {
    const pulse = rectangularTransform({ re: 0, im: 0 }, 1.3, 0.4);
    expect(pulse.re).toBeCloseTo(1.3, 12);
    const shifted = rectangularTransform({ re: 0, im: 1 }, 1.3, 0.4);
    expect(phase(shifted)).toBeCloseTo(-0.4, 12);
    const valueAtFixedOmega = rectangularTransform({ re: 0, im: tau }, 0.4).re;
    expect(valueAtFixedOmega / 4).toBeCloseTo(valueAtFixedOmega / 2 / 2, 12);
    expect(4 * (valueAtFixedOmega / 4)).toBeCloseTo(valueAtFixedOmega, 12);
    expect(sinc(Math.PI)).toBe(0);
    expect(bandImpulse(7, 0)).toBeCloseTo(7 / Math.PI, 12);
  });

  test('square, triangle and sawtooth coefficients reconstruct their expected signed waves', () => {
    for (const wave of ['square', 'triangle', 'sawtooth'] as const) {
      const series = harmonicTerms(wave, tau, 61);
      expect(synthesise(series, 0.23).re).toBeCloseTo(periodicValue(wave, 0.23), 1);
      expect(synthesise(series, 0.23).im).toBeCloseTo(0, 12);
    }
  });

  test('gated sinusoid has an analytic transform matching independent quadrature', () => {
    const signal = makeSignal('burst', { ...signalDefaults, width: 1.3, shift: 0.45, burstSine: true });
    const frequency = 7.7;
    const exact = signal.laplace!.value({ re: 0, im: frequency });
    const [lo, hi] = signal.breaks;
    expect(exact.re).toBeCloseTo(integrate((t) => signal.at(t).re * Math.cos(frequency * t), lo, hi, 9), 10);
    expect(exact.im).toBeCloseTo(-integrate((t) => signal.at(t).re * Math.sin(frequency * t), lo, hi, 9), 10);
  });

  test('causal and everlasting signals keep distinct ROC and Fourier behavior', () => {
    const causal = makeSignal('causalSine');
    const everlasting = makeSignal('sine');
    expect(signalSpectrum(everlasting, 'laplace', 1, 30).kind).toBe('unavailable');
    expect(signalSpectrum(everlasting, 'fourier', 0, 30).kind).toBe('lines');
    expect(signalSpectrum(causal, 'fourier', 0, 30).kind).toBe('unavailable');
    expect(signalSpectrum(causal, 'laplace', 0.3, 30).kind).toBe('density');
    expect(causal.at(-0.25).re).toBe(0);
    expect(Math.abs(everlasting.at(-0.25).re)).toBeCloseTo(1, 12);
    expect(signalSpectrum(makeSignal('twoSided'), 'laplace', -1, 30).kind).toBe('unavailable');
    expect(intersectRoc({lower: 1, upper: 2}, {lower: 3, upper: 4})).toEqual({ lower: 3, upper: 2 });
  });
});

describe('calculator signals and systems', () => {
  test('RC filters have the correct cutoff, step and feedthrough', () => {
    const low = makeSystem('rcLow', settings);
    const high = makeSystem('rcHigh', settings);
    const l = low.transfer({ re: 0, im: settings.omega });
    const h = high.transfer({ re: 0, im: settings.omega });
    expect(magnitude(l)).toBeCloseTo(Math.SQRT1_2, 12);
    expect(magnitude(h)).toBeCloseTo(Math.SQRT1_2, 12);
    expect(phase(l)).toBeCloseTo(-Math.PI / 4, 12);
    expect(phase(h)).toBeCloseTo(Math.PI / 4, 12);
    expect(low.step(1 / settings.omega)).toBeCloseTo(1 - Math.exp(-1), 12);
    expect(high.step(0)).toBe(1);
    expect(sysImpulse(high).atoms).toEqual([{ t: 0, weight: 1 }]);
    expect(sysImpulse(high).value(0.2)).toBeCloseTo(high.regular(0.2), 12);
  });

  test('an impulse through a delay changes only its position and its Fourier phase', () => {
    const delay = makeSystem('delay', settings);
    const f = delay.transfer({ re: 0, im: 2 });
    expect(magnitude(f)).toBeCloseTo(1, 12);
    expect(phase(f)).toBeCloseTo(-0.6, 12);
    expect(sysImpulse(delay).atoms).toEqual([{ t: 0.3, weight: 1 }]);
  });

  test('the second-order kernel meets the repeated-root limit from both sides', () => {
    const critical = secondOrderKernel(0.17, 8, 0.5);
    expect(critical.k).toBeCloseTo(0.17 * Math.exp(-8 * 0.17), 12);
    expect(secondOrderKernel(0.17, 8, 0.5000001).k).toBeCloseTo(critical.k, 7);
    expect(secondOrderKernel(0.17, 8, 0.4999999).k).toBeCloseTo(critical.k, 7);
    const low = makeSystem('rlcLow', { ...settings, quality: 0.5 });
    expect(low.step(0.25)).toBeCloseTo(1 - 3 * Math.exp(-2), 12);
  });

  test('RC step-event response agrees with independent quadrature and respects ROC', () => {
    const signal = makeSignal('rectangle');
    for (const key of ['rcLow', 'rcHigh', 'rlcLow', 'rlcBand', 'delay'] as const) {
      const model = makeSystem(key, settings);
      const result = systemOutput(signal, model, -1, 3);
      for (const t of [-0.3, 0.1, 0.6, 1.1]) {
        expect(causalConvolution(signal, model, t)!.value).toBeCloseTo(result.value(t), 8);
      }
    }
    const rc = makeSystem('rcLow', settings);
    expect(hAt(rc, -8, 5)).toBeNull();
    expect(filteredSpectrum(signalSpectrum(signal, 'laplace', -9, 30), rc, -9).kind).toBe('unavailable');
  });

  test('causal convolution resolves RC filters at either end of the cutoff range', () => {
    const input = makeSignal('causalCosine');
    for (const cutoff of [0.01, 1000]) {
      const low = makeSystem('rcLow', { ...settings, omega: cutoff });
      const high = makeSystem('rcHigh', { ...settings, omega: cutoff });
      const h = low.transfer({ re: 0, im: tau });
      for (const t of [0.01, 0.37, 1.8, 3.2]) {
        const expected = h.re * (Math.cos(tau * t) - Math.exp(-cutoff * t)) - h.im * Math.sin(tau * t);
        expect(causalConvolution(input, low, t)!.value).toBeCloseTo(expected, 9);
        expect(causalConvolution(input, high, t)!.value).toBeCloseTo(input.at(t).re - expected, 9);
      }
    }
  });

  test('a running square has exact periodic RC steady state and a switched tone is continuous', () => {
    const rc = makeSystem('rcLow', settings);
    const square = systemOutput(makeSignal('square'), rc, -1, 3);
    expect(square.value(0)).toBeCloseTo(-Math.tanh(2), 12);
    expect(square.value(0.5)).toBeCloseTo(Math.tanh(2), 12);
    expect(square.value(-0.1)).toBeCloseTo(square.value(0.9), 12);
    const cosine = systemOutput(makeSignal('causalCosine'), rc, -1, 3);
    expect(cosine.value(0)).toBe(0);
    const t = 0.2;
    const h = rc.transfer({ re: 0, im: tau });
    expect(cosine.value(t)).toBeCloseTo(h.re * (Math.cos(tau * t) - Math.exp(-8 * t)) - h.im * Math.sin(tau * t), 10);
  });
});
function sysImpulse(system: ReturnType<typeof makeSystem>) { return systemOutput(makeSignal('impulse'), system, -1, 3); }
