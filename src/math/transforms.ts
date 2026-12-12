import { add, divide, exp, multiply, real, scale, subtract, tau } from './complex';
import type { Complex } from './complex';

export interface Roc {
  lower: number;
  upper: number;
}

export const entire: Roc = { lower: -Infinity, upper: Infinity };
export const rightOf = (lower: number): Roc => ({ lower, upper: Infinity });
export const inRoc = (roc: Roc, sigma: number) => sigma > roc.lower && sigma < roc.upper;
export function intersectRoc(a: Roc, b: Roc): Roc {
  return { lower: Math.max(a.lower, b.lower), upper: Math.min(a.upper, b.upper) };
}

export interface Term {
  omega: number;
  coefficient: Complex;
}
export interface Atom {
  t: number;
  weight: number;
}
export interface LaplacePair {
  roc: Roc;
  value: (s: Complex) => Complex;
}
export type SpectrumData =
  | { kind: 'lines'; terms: readonly Term[]; finitePreview?: boolean }
  | { kind: 'density'; at: (omega: number) => Complex | null; knots?: readonly number[]; breaks?: readonly number[] }
  | { kind: 'unavailable'; reason: string };

export function sinc(z: number): number {
  if (Math.abs(z) < 1e-4) return 1 - z * z / 6 + z ** 4 / 120;
  const turns = z / Math.PI;
  const integer = Math.round(turns);
  if (integer && Math.abs(turns - integer) <= 2 * Number.EPSILON * Math.abs(integer)) return 0;
  return Math.sin(z) / z;
}

export function sinhc(z: Complex): Complex {
  if (z.re === 0) return real(sinc(z.im));
  if (Math.hypot(z.re, z.im) < 1e-3) {
    const squared = multiply(z, z);
    return add(add(real(1), scale(squared, 1 / 6)), scale(multiply(squared, squared), 1 / 120));
  }
  return divide(subtract(exp(z), exp(scale(z, -1))), scale(z, 2));
}

export function rectangularTransform(s: Complex, width: number, center = 0): Complex {
  return scale(multiply(exp(scale(s, -center)), sinhc(scale(s, width / 2))), width);
}

export function rectangularKnots(width: number, maxOmega: number): number[] {
  const root = tau / width;
  return Array.from({ length: 2 * Math.floor(maxOmega / root) + 1 },
    (_, i) => root * (i - Math.floor(maxOmega / root)));
}

export function mergeTerms(terms: readonly Term[]): Term[] {
  const byFrequency = new Map<number, Complex>();
  for (const term of terms) {
    byFrequency.set(term.omega, add(byFrequency.get(term.omega) ?? real(0), term.coefficient));
  }
  return Array.from(byFrequency, ([omega, coefficient]) => ({ omega, coefficient }))
    .sort((a, b) => a.omega - b.omega);
}

// Eight-point Gauss-Legendre quadrature on each smooth subinterval.
const nodePairs = [
  [0.18343464249565, 0.36268378337836], [0.52553240991633, 0.31370664587789],
  [0.79666647741363, 0.22238103445337], [0.96028985649754, 0.10122853629038],
] as const;

export function integrate(f: (x: number) => number, lo: number, hi: number, panels = 12, breaks: readonly number[] = []): number {
  if (hi <= lo) return 0;
  const grid = Array.from({ length: panels + 1 }, (_, i) => lo + (hi - lo) * i / panels);
  const points = [...grid, ...breaks.filter((x) => x > lo && x < hi)].sort((a, b) => a - b);
  let sum = 0;
  for (let i = 1; i < points.length; i += 1) {
    const half = (points[i] - points[i - 1]) / 2;
    const mid = points[i - 1] + half;
    for (const [node, weight] of nodePairs) sum += half * weight * (f(mid - half * node) + f(mid + half * node));
  }
  return sum;
}
