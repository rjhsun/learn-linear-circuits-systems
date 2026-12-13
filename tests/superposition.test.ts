import { describe, expect, test } from 'vitest';
import { combineLinear, evaluateLinear, shiftLinear } from '../src/math/linear-signal';
import { rcLowPass } from '../src/math/rc-low-pass';
import { durationSeconds, firstPulse, secondPulse, tauSeconds } from '../src/superposition-model';

describe('pulse superposition', () => {
  test('the unscaled rectangular pulse charges and discharges with the RC time constant', () => {
    const output = rcLowPass(firstPulse, tauSeconds);
    const start = 0.001;
    const stop = 0.006;
    const valueAtStop = 1 - Math.exp(-(stop - start) / tauSeconds);

    expect(output(0)).toBe(0);
    expect(output(start)).toBe(0);
    expect(output(start + tauSeconds)).toBeCloseTo(1 - Math.exp(-1), 12);
    expect(output(stop)).toBeCloseTo(valueAtStop, 12);
    expect(output(stop + tauSeconds)).toBeCloseTo(valueAtStop * Math.exp(-1), 12);
  });

  test('the finite ramp has the exact response to a rising affine input', () => {
    const output = rcLowPass(secondPulse, tauSeconds);
    const halfRampSeconds = 0.0005;
    expect(output(0.003)).toBe(0);
    expect(output(0.003 + halfRampSeconds)).toBeCloseTo(
      1_000 * (halfRampSeconds - tauSeconds * (1 - Math.exp(-halfRampSeconds / tauSeconds))),
      12,
    );
    expect(output(0.004 - 1e-12)).toBeCloseTo(output(0.004 + 1e-12), 8);
  });

  test.each([[1, 0.65], [1, -1], [-0.8, 0.25], [0, 0]])(
    'filtering the summed input gives the weighted sum of independent responses (%s, %s)',
    (a, b) => {
      const first = rcLowPass(firstPulse, tauSeconds);
      const second = rcLowPass(secondPulse, tauSeconds);
      const combined = rcLowPass(combineLinear(firstPulse, secondPulse, a, b), tauSeconds);
      const times = [
        ...Array.from({ length: 241 }, (_, index) => durationSeconds * index / 240),
        ...[...firstPulse, ...secondPulse].map((piece) => piece.startSeconds),
      ];

      for (const t of times) {
        expect(combined(t)).toBeCloseTo(a * first(t) + b * second(t), 12);
      }
    },
  );

  test.each([[-0.001, 0.002], [0.005, -0.003]])(
    'independent shifts preserve the weighted sum of responses (%s, %s)',
    (shiftA, shiftB) => {
      const first = rcLowPass(firstPulse, tauSeconds);
      const second = rcLowPass(secondPulse, tauSeconds);
      const shiftedFirst = shiftLinear(firstPulse, shiftA);
      const shiftedSecond = shiftLinear(secondPulse, shiftB);
      const combined = rcLowPass(combineLinear(shiftedFirst, shiftedSecond, 0.8, -0.6), tauSeconds);

      for (let i = 0; i <= 280; i += 1) {
        const t = durationSeconds * i / 280;
        expect(combined(t)).toBeCloseTo(0.8 * first(t - shiftA) - 0.6 * second(t - shiftB), 12);
      }
    },
  );

  test('opposite weights cancel only the flat overlap and the circuit keeps its prior state', () => {
    const input = combineLinear(firstPulse, secondPulse, 1, -1);
    const output = rcLowPass(input, tauSeconds);
    expect(evaluateLinear(input, 0.002)).toBe(1);
    expect(evaluateLinear(input, 0.005)).toBe(0);
    expect(evaluateLinear(input, 0.006)).toBe(-1);
    expect(output(0.005)).toBeGreaterThan(0);
    expect(output(0.005)).toBeLessThan(output(0.004));
  });
});
