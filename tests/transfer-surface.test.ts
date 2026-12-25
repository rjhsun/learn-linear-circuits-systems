import { describe, expect, test } from 'vitest';
import { magnitude } from '../src/math/complex';
import { makeSystem } from '../src/math/systems';
import type { SystemKey } from '../src/math/systems';
import { contours, decibels, gridLines, heightOf, rootText } from '../src/renderers/transfer-surface';

const settings = { omega: 8, quality: 1, delay: 0.3 };

describe('transfer function surface', () => {
  test('poles and zeros match the transfer function for every damping', () => {
    for (const key of ['rcLow', 'rcHigh', 'rlcLow', 'rlcBand'] as SystemKey[]) {
      for (const quality of [0.25, 0.5, 1, 4]) {
        const system = makeSystem(key, { ...settings, quality });
        expect(system.poles).toHaveLength(key.startsWith('rlc') ? 2 : 1);
        for (const { re, im } of system.poles) {
          const nearby = system.transfer({ re: re + 1e-5, im: im + 1e-5 });
          expect(magnitude(nearby)).toBeGreaterThan(1e3);
          expect(re).toBeLessThanOrEqual(system.roc.lower + 1e-9);
        }
        for (const zero of system.zeros) expect(magnitude(system.transfer(zero))).toBeCloseTo(0, 12);
      }
    }
    const delay = makeSystem('delay', settings);
    expect([...delay.poles, ...delay.zeros]).toEqual([]);
  });

  test('raising the quality factor moves the poles toward the frequency axis', () => {
    const distance = (quality: number) => -makeSystem('rlcLow', { ...settings, quality }).poles[0].re;
    expect(distance(1)).toBeCloseTo(4, 12);
    expect(distance(4)).toBeCloseTo(1, 12);
  });

  test('heights are linear in decibels and stop at the floor and ceiling', () => {
    expect(decibels({ re: 0, im: 10 })).toBeCloseTo(20, 12);
    expect(heightOf(0) - heightOf(-10)).toBeCloseTo(heightOf(10) - heightOf(0), 12);
    expect(heightOf(-500)).toBe(0);
    expect(heightOf(Infinity)).toBe(heightOf(24));
  });

  test('grid lines run in order from edge to edge and pass through every pole', () => {
    for (const limit of [24, 24.15, 33.6, 1400]) {
      for (const reach of [0.3, 0.9]) {
        const lines = gridLines(-0.9 * limit, reach * limit, 48, [-0.005, -8], 0.5);
        expect(lines[0]).toBe(-0.9 * limit);
        expect(lines.at(-1)).toBe(reach * limit);
        expect(lines).toContain(-0.005);
        expect(lines).toContain(-8);
        expect(lines.every((value, i) => i === 0 || value > lines[i - 1])).toBe(true);
      }
    }
  });

  test('roots read as conjugate pairs', () => {
    expect(rootText([{ re: -2.5, im: 9.68 }, { re: -2.5, im: -9.68 }])).toBe('−2.5 ± 9.68j');
    expect(rootText([{ re: -2, im: 0 }, { re: -30, im: 0 }])).toBe('−2 and −30');
  });

  test('contours cross a sloping patch at each level and skip a flat one', () => {
    const corners = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    const [low, high] = [heightOf(-15), heightOf(5)];
    const lines = contours(corners, [low, high, high, low]);
    expect(lines).toHaveLength(2);
    expect(lines.map(([from]) => from.x).sort((a, b) => a - b)[0]).toBeCloseTo(2.5, 9);
    expect(contours(corners, [low, low, low, low])).toEqual([]);
  });
});
