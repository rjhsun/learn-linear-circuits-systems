import { describe, expect, test } from 'vitest';
import { magnitude, phase, tau } from '../src/math/complex';
import { cameraPresets, interpolateCamera, orthographicProjector, turnCamera } from '../src/visualization/orthographic';
import { phaseSegments, sampleDensity, spectrumPlanePoint } from '../src/renderers/complex-spectrum';
import { observerWeights } from '../src/renderers/observer-spectra';
import { complexExponential, componentSum } from '../src/renderers/complex-helix';
import { renderEulerEndOn } from '../src/renderers/euler-addition';
import { helixExample, spectrumExample } from '../src/renderers/review-models';

const size = { width: 540, height: 380 };

test('Euler’s end-on arrows stay tip to tail at alignment and cancellation', () => {
  const stage = { width: 242, height: 238 };
  const aligned = renderEulerEndOn(stage, { re: 0.5, im: 0 }, { re: 0.5, im: 0 });
  expect(aligned).toContain('class="euler-vector positive" d="M121.0 119.0L171.0 119.0"');
  expect(aligned).toContain('class="euler-vector negative" d="M171.0 119.0L221.0 119.0"');
  expect(aligned.indexOf('class="euler-vector sum-track"')).toBeLessThan(aligned.indexOf('class="euler-vector positive"'));

  const cancelled = renderEulerEndOn(stage, { re: 0, im: 0.5 }, { re: 0, im: -0.5 });
  expect(cancelled).toContain('class="euler-vector positive" d="M121.0 119.0L121.0 69.0"');
  expect(cancelled).toContain('class="euler-vector negative" d="M121.0 69.0L121.0 119.0"');
  expect(cancelled).toContain('class="euler-zero sum-track"');
});

describe('shared orthographic camera', () => {
  test('the axis-aligned presets show only their two respective dimensions', () => {
    const origin = [0, 0, 0] as const;
    const real = orthographicProjector(cameraPresets.real, size);
    const imaginary = orthographicProjector(cameraPresets.imaginary, size);
    const end = orthographicProjector(cameraPresets.end, size);
    expect(real([0, 0, 1]).x).toBe(real(origin).x);
    expect(real([0, 0, 1]).y).toBe(real(origin).y);
    expect(imaginary([0, 1, 0]).y).toBeCloseTo(imaginary(origin).y, 12);
    expect(imaginary([0, 0, 1]).y).toBeLessThan(imaginary(origin).y);
    expect(end([1, 0, 0]).x).toBe(end(origin).x);
    expect(end([1, 0, 0]).y).toBe(end(origin).y);
    expect(end([1, 0, 0]).depth).toBeGreaterThan(end(origin).depth);
    expect(end([0, 1, 0]).x).toBeGreaterThan(end(origin).x);
  });

  test('Re and Im use equal screen scales and preserve a complex-plane angle', () => {
    const project = orthographicProjector(cameraPresets.end, size);
    const origin = project([0, 0, 0]);
    const real = project([0, 1, 0]);
    const imaginary = project([0, 0, 1]);
    const tip = project([0, 1, 1]);
    expect(real.x - origin.x).toBeCloseTo(origin.y - imaginary.y, 12);
    expect(Math.atan2(origin.y - tip.y, tip.x - origin.x)).toBeCloseTo(Math.PI / 4, 12);
  });

  test('the camera rotates without scaling and lands exactly on its preset', () => {
    const start = turnCamera(cameraPresets.oblique, 1.2, -0.7);
    for (const portion of [0, 0.25, 0.5, 0.75, 1]) {
      const camera = interpolateCamera(start, cameraPresets.end, portion);
      expect(Math.hypot(...camera)).toBeCloseTo(1, 12);
    }
    expect(interpolateCamera(start, cameraPresets.end, 1)).toBe(cameraPresets.end);
  });
});

describe('spectrum models and projection', () => {
  test('quadrature weights cancel at the frequency opposite the rotation', () => {
    for (const direction of [-1, 1] as const) {
      const weights = observerWeights(1.7, direction);
      expect(weights.map(({ omega }) => omega)).toEqual([-1.7, 1.7]);
      for (const { sign, cosine, sine, quadrature, sum } of weights) {
        expect(magnitude(cosine)).toBe(Math.PI);
        expect(magnitude(sine)).toBe(Math.PI);
        expect(sine).toEqual({ re: 0, im: -sign * direction * Math.PI });
        expect(quadrature.re).toBe(sign * direction * Math.PI);
        expect(sum).toEqual({ re: sign === direction ? tau : 0, im: 0 });
      }
    }
  });

  test('positive exponential and real sine/cosine use exact signed Fourier weights', () => {
    const exponential = spectrumExample('complex', 0.75, false);
    const sine = spectrumExample('sine', 0.75, false);
    const cosine = spectrumExample('cosine', 0.75, false);
    if (exponential.kind !== 'lines' || sine.kind !== 'lines' || cosine.kind !== 'lines') throw new Error('Expected lines');
    expect(exponential.lines.map(({ omega, value }) => [omega, value.re, value.im])).toEqual([[tau, tau, 0]]);
    expect(sine.lines.map(({ omega, value }) => [omega, value.re, value.im]))
      .toEqual([[-tau, 0, Math.PI], [tau, 0, -Math.PI]]);
    expect(cosine.lines.every(({ value }) => value.re === Math.PI && value.im === 0)).toBe(true);
    const end = orthographicProjector(cameraPresets.end, size);
    const [negative, positive] = cosine.lines.map(({ omega, value }) => end(spectrumPlanePoint(cosine, omega, value)));
    expect(negative.x).toEqual(positive.x);
    expect(negative.y).toEqual(positive.y);
    expect(negative.depth).not.toEqual(positive.depth);
  });

  test('a pulse delay preserves magnitude while changing phase, with gaps at density zeros', () => {
    const centered = spectrumExample('pulse', 1, false);
    const delayed = spectrumExample('pulse', 1, true);
    if (centered.kind !== 'density' || delayed.kind !== 'density') throw new Error('Expected densities');
    const atTwo = centered.valueAt(2)!;
    const shifted = delayed.valueAt(2)!;
    expect(magnitude(shifted)).toBeCloseTo(magnitude(atTwo), 12);
    expect(phase(shifted)).toBeCloseTo(-0.64, 12);
    expect(phase(centered.valueAt(tau)!)).toBeNull();
    const segments = phaseSegments(sampleDensity(centered));
    expect(segments.length).toBeGreaterThan(1);
    expect(segments.every((segment) => segment.every(({ value }) => value && phase(value) !== null))).toBe(true);
    expect(segments.some((segment) => segment[0].omega < tau && segment.at(-1)!.omega > tau)).toBe(false);
  });
});

describe('helix models', () => {
  const times = Array.from({ length: 21 }, (_, index) => index * 0.125);

  test('opposite rotations share a real projection and mirror their imaginary projections', () => {
    const omega = tau;
    const positive = helixExample('positive', omega, 0).components[0];
    const negative = helixExample('negative', omega, 0).components[0];
    for (const time of times) {
      const a = complexExponential(positive, time);
      const b = complexExponential(negative, time);
      expect(a.re).toBeCloseTo(b.re, 12);
      expect(a.im).toBeCloseTo(-b.im, 12);
    }
  });

  test('the cosine and sine sums lie in the real plane with the correct normalization', () => {
    for (const time of times) {
      const sine = componentSum(helixExample('sine', tau, 0).components, time);
      const cosine = componentSum(helixExample('cosine', tau, 0).components, time);
      expect(sine.re).toBeCloseTo(Math.sin(tau * time), 12);
      expect(cosine.re).toBeCloseTo(Math.cos(tau * time), 12);
      expect(sine.im).toBeCloseTo(0, 12);
      expect(cosine.im).toBeCloseTo(0, 12);
    }
  });

  test('positive and negative growth rates use one fixed radius scale', () => {
    const growth = helixExample('laplace', 0, 0.3);
    const decay = helixExample('laplace', tau, -0.3);
    expect(growth.radius).toBe(decay.radius);
    expect(complexExponential(growth.components[0], 3).re).toBeCloseTo(Math.exp(0.9), 12);
    expect(magnitude(complexExponential(decay.components[0], 3))).toBeCloseTo(Math.exp(-0.9), 12);
  });
});
