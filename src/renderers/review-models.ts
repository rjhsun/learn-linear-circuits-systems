import { polar, tau } from '../math/complex';
import type { Complex } from '../math/complex';
import type { HelixScene } from './complex-helix';
import type { SpectralLine, Spectrum } from './complex-spectrum';

export type SpectrumExample = 'sine' | 'cosine' | 'complex' | 'multiple' | 'pulse' | 'zero';
type LineExample = Exclude<SpectrumExample, 'pulse'>;

function linePair(harmonic: number, value: Complex): SpectralLine[] {
  const order = harmonic === 1 ? '' : String(harmonic);
  return [
    { omega: -harmonic * tau, label: '−' + order + 'ω₀', value: { re: value.re, im: -value.im } },
    { omega: harmonic * tau, label: '+' + order + 'ω₀', value },
  ];
}

const fixtures: Record<LineExample, readonly SpectralLine[]> = {
  sine: linePair(1, { re: 0, im: -Math.PI }),
  cosine: linePair(1, { re: Math.PI, im: 0 }),
  complex: [{ omega: tau, label: '+ω₀', value: { re: tau, im: 0 } }],
  multiple: [
    ...linePair(1, { re: Math.PI, im: 0 }),
    ...linePair(2, { re: Math.PI, im: 0 }),
    ...linePair(3, { re: 0, im: -Math.PI * 0.7 }),
  ].sort((a, b) => a.omega - b.omega),
  zero: [{ omega: tau, label: '+ω₀', value: { re: 0, im: 0 } }],
};

export function spectrumExample(example: SpectrumExample, width: number, delayed: boolean): Spectrum {
  if (example !== 'pulse') {
    return { kind: 'lines', omegaLimit: (example === 'multiple' ? 3.38 : 1.24) * tau,
      valueLimit: tau, lines: fixtures[example] };
  }
  const omegaLimit = 24;
  const zeroSpacing = tau / width;
  const zeroCount = Math.floor(omegaLimit / zeroSpacing);
  const knots = Array.from({ length: 2 * zeroCount + 1 }, (_, index) =>
    (index - zeroCount) * zeroSpacing);
  return {
    kind: 'density', omegaLimit, valueLimit: 1.23, knots,
    valueAt(omega) {
      const z = omega * width / 2;
      const turns = z / Math.PI;
      const nearestRoot = Math.round(turns);
      if (nearestRoot !== 0 && Math.abs(turns - nearestRoot) <= Number.EPSILON * Math.abs(nearestRoot) * 2) {
        return { re: 0, im: 0 };
      }
      const sinc = z === 0 ? 1 : Math.sin(z) / z;
      return polar(width * sinc, delayed ? -0.32 * omega : 0);
    },
  };
}

export type HelixExample = 'positive' | 'negative' | 'cosine' | 'sine' | 'laplace';

export function helixExample(example: HelixExample, omega: number, sigma: number): HelixScene {
  const pair = example === 'cosine' || example === 'sine';
  const value = (imaginarySign: number): Complex => {
    if (!pair) return { re: 1, im: 0 };
    return example === 'cosine' ? { re: 0.5, im: 0 } : { re: 0, im: imaginarySign * 0.5 };
  };
  const parts = pair
    ? [{ coefficient: value(-1), omega, sigma: 0 }, { coefficient: value(1), omega: -omega, sigma: 0 }]
    : [{ coefficient: value(1), omega: example === 'negative' ? -omega : omega, sigma: example === 'laplace' ? sigma : 0 }];
  return { duration: 3, radius: example === 'laplace' ? 2.5 : 1.06, components: parts, showSum: pair };
}
