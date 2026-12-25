import { magnitude, phase } from '../math/complex';
import type { Complex } from '../math/complex';
import type { ProjectedPoint, Vec3 } from '../visualization/orthographic';
import type { StageFrame } from '../visualization/orthographic-stage';
import { arrowHead, circle, coordinateAxes, label, line, pathData, pixel } from '../visualization/scene-svg';

export interface SpectralLine {
  omega: number;
  value: Complex;
  label: string;
}

interface SpectrumDomain {
  omegaLimit: number;
  valueLimit: number;
}

export type Spectrum =
  | (SpectrumDomain & { kind: 'lines'; lines: readonly SpectralLine[] })
  | (SpectrumDomain & { kind: 'density'; valueAt: (omega: number) => Complex | null; knots?: readonly number[]; breaks?: readonly number[] });

export type SpectrumView = 'complex' | 'magnitude' | 'phase';

interface Sample {
  omega: number;
  value: Complex | null;
}

export function sampleDensity(spectrum: Extract<Spectrum, { kind: 'density' }>): Sample[] {
  const frequencies = Array.from({ length: 145 }, (_, index) => (index / 72 - 1) * spectrum.omegaLimit);
  const knots = spectrum.knots ?? [];
  const breaks = new Set(spectrum.breaks ?? []);
  const epsilon = spectrum.omegaLimit * 1e-8;
  const aroundBreaks = [...breaks].flatMap((omega) => [omega - epsilon, omega, omega + epsilon]);
  return [...new Set([...frequencies, ...knots, ...aroundBreaks])].sort((a, b) => a - b)
    .map((omega) => ({ omega, value: breaks.has(omega) ? null : spectrum.valueAt(omega) }));
}

export function spectrumPlanePoint(spectrum: SpectrumDomain, omega: number, value: Complex): Vec3 {
  return [omega / spectrum.omegaLimit * 1.65, value.re / spectrum.valueLimit * 1.17,
    value.im / spectrum.valueLimit * 1.17];
}

const peakNumber = new Intl.NumberFormat('en', { notation: 'compact', maximumSignificantDigits: 3 });
const signClass = (omega: number) => omega < 0 ? 'negative' : 'positive';
const zero = { re: 0, im: 0 };

function arrow(
  tail: ProjectedPoint,
  tip: ProjectedPoint,
  entry: SpectralLine,
  index: number,
  selected: boolean,
): string {
  const isZero = magnitude(entry.value) === 0;
  const edgeOn = Math.hypot(tip.x - tail.x, tip.y - tail.y) < 7;
  const mark = edgeOn
    ? circle(tail, 4.3, 'spectral-ring') + (isZero ? '' : circle(tail, 1.8, 'spectral-dot'))
    : line(tail, tip, 'spectral-shaft') + arrowHead(tail, tip, 9, 'spectral-head');
  const target = edgeOn ? circle(tail, 13, 'hit-circle') : line(tail, tip, 'hit-line');
  return '<g class="spectral-mark ' + signClass(entry.omega) + (selected ? ' selected' : '')
    + '" data-spectral-line="' + index + '" data-mark="' + (isZero ? 'zero' : edgeOn ? 'edge' : 'arrow')
    + '">' + target + mark + '</g>';
}

function impulses3d(frame: StageFrame, spectrum: Extract<Spectrum, { kind: 'lines' }>, selectedOmega: number) {
  const stems = spectrum.lines.map((entry, index) => ({
    entry, index,
    tail: frame.project(spectrumPlanePoint(spectrum, entry.omega, zero)),
    tip: frame.project(spectrumPlanePoint(spectrum, entry.omega, entry.value)),
    selected: entry.omega === selectedOmega,
  })).sort((a, b) => Number(a.selected) - Number(b.selected)
    || (a.tail.depth + a.tip.depth) - (b.tail.depth + b.tip.depth));
  const marks = stems.map(({ entry, index, tail, tip, selected }) => arrow(tail, tip, entry, index, selected)).join('');

  const left = frame.project([-1.65, 0, 0]);
  const right = frame.project([1.65, 0, 0]);
  const length = Math.hypot(right.x - left.x, right.y - left.y);
  if (length < 75) return marks;

  const normal = { x: (left.y - right.y) / length, y: (right.x - left.x) / length };
  const downward = normal.y < 0 ? -1 : 1;
  const placed: ProjectedPoint[] = [];
  let labels = '';
  for (const { entry, tail, tip, selected } of [...stems].reverse()) {
    if (placed.some((point) => Math.hypot(point.x - tail.x, point.y - tail.y) < 35)) continue;
    placed.push(tail);
    const vectorSide = downward * ((tip.x - tail.x) * normal.x + (tip.y - tail.y) * normal.y);
    const offset = vectorSide > 7 ? -16 * downward : 16 * downward;
    labels += label({
      x: tail.x + normal.x * offset,
      y: tail.y + normal.y * offset + 3,
    }, entry.label, 'frequency-label' + (selected ? ' emphasized' : ''));
  }
  return marks + labels;
}

function density3d(
  frame: StageFrame,
  spectrum: Extract<Spectrum, { kind: 'density' }>,
  samples: readonly Sample[],
  selectedOmega: number,
) {
  let surface = '';
  let curve = '';
  let previous: { tip: ProjectedPoint; foot: ProjectedPoint } | null = null;
  for (const sample of samples) {
    if (!sample.value) {
      previous = null;
      continue;
    }
    const tip = frame.project(spectrumPlanePoint(spectrum, sample.omega, sample.value));
    const foot = frame.project(spectrumPlanePoint(spectrum, sample.omega, zero));
    curve += (previous ? 'L' : 'M') + pixel(tip.x) + ' ' + pixel(tip.y);
    if (previous) surface += pathData([previous.foot, previous.tip, tip, foot]) + 'Z';
    previous = { tip, foot };
  }
  const chosen = spectrum.valueAt(selectedOmega);
  const selected = chosen && frame.project(spectrumPlanePoint(spectrum, selectedOmega, chosen));
  const foot = frame.project(spectrumPlanePoint(spectrum, selectedOmega, zero));
  return '<path class="density-surface" d="' + surface + '"/>'
    + '<path class="density-curve" d="' + curve + '"/>'
    + (selected ? line(foot, selected, 'sample-guide') + circle(selected, 4.5, 'sample-point') : '');
}

function chartCoordinates(frame: StageFrame, spectrum: SpectrumDomain, view: 'magnitude' | 'phase') {
  const left = 41;
  const right = frame.width - 23;
  const top = 28;
  const bottom = frame.height - 34;
  const center = (top + bottom) / 2;
  const y = view === 'magnitude'
    ? (value: number) => bottom - value / spectrum.valueLimit * (bottom - top)
    : (value: number) => center - value / Math.PI * (center - top);
  const x = (omega: number) => left + (omega / spectrum.omegaLimit + 1) * (right - left) / 2;
  return { left, right, top, bottom, x, y };
}

export function phaseSegments(samples: readonly Sample[]): Sample[][] {
  const segments: Sample[][] = [];
  let current: Sample[] = [];
  let previous: number | null = null;
  for (const sample of samples) {
    const angle = sample.value && phase(sample.value);
    if (angle === null || (previous !== null && Math.abs(angle - previous) > Math.PI)) {
      if (current.length) segments.push(current);
      current = [];
    }
    if (angle !== null) current.push(sample);
    previous = angle;
  }
  if (current.length) segments.push(current);
  return segments;
}

function conventional(
  frame: StageFrame,
  spectrum: Spectrum,
  view: 'magnitude' | 'phase',
  samples: readonly Sample[],
  omega: number,
): string {
  const { left, right, top, bottom, x, y } = chartCoordinates(frame, spectrum, view);
  const baseline = y(0);
  const ordinate = view === 'magnitude' ? magnitude : phase;
  const heading = view === 'phase' ? 'Phase' : spectrum.kind === 'lines' ? '|W|' : '|X|';
  const grid = line({ x: left, y: top }, { x: right, y: top }, 'chart-grid')
    + line({ x: left, y: bottom }, { x: right, y: bottom }, 'chart-grid')
    + line({ x: left, y: baseline }, { x: right, y: baseline }, 'scene-axis primary-axis')
    + line({ x: x(0), y: top }, { x: x(0), y: bottom }, 'chart-grid')
    + label({ x: left, y: 17 }, heading, 'axis-label', 'start')
    + label({ x: left - 8, y: baseline + 4 }, '0', 'axis-label', 'end')
    + (view === 'phase' ? label({ x: left - 8, y: top + 4 }, 'π', 'axis-label', 'end')
    + label({ x: left - 8, y: bottom + 4 }, '−π', 'axis-label', 'end') : '')
    + label({ x: x(0), y: bottom + 19 }, '0')
    + label({ x: right + 7, y: bottom + 19 }, 'ω');

  if (spectrum.kind === 'lines') {
    return grid + spectrum.lines.map((entry, index) => {
      const value = ordinate(entry.value);
      const tail = { x: x(entry.omega), y: baseline };
      const tip = { x: tail.x, y: y(value ?? 0) };
      const absent = value === null;
      return '<g class="spectral-mark ' + signClass(entry.omega) + (entry.omega === omega ? ' selected' : '')
        + '" data-spectral-line="' + index + '">'
        + line(tail, tip, 'spectral-shaft')
        + circle(tip, absent ? 4.2 : 3.7, absent ? 'spectral-ring undefined-phase' : 'spectral-dot')
        + line({ x: tail.x, y: top }, { x: tail.x, y: bottom }, 'hit-line')
        + label({ x: tail.x, y: bottom + 19 }, entry.label, 'frequency-label') + '</g>';
    }).join('');
  }

  const segments = view === 'phase' ? phaseSegments(samples) : samples.reduce<Sample[][]>((acc, sample) => {
    if (sample.value) acc[acc.length - 1].push(sample);
    else if (acc[acc.length - 1].length) acc.push([]);
    return acc;
  }, [[]]);
  const paths = segments.map((segment) => pathData(segment.map((sample) => ({
    x: x(sample.omega), y: y(ordinate(sample.value!)!),
  })))).join('');
  const chosen = spectrum.valueAt(omega);
  const value = chosen && ordinate(chosen);
  // The scale can follow the curve, so name its peak.
  const peak = Math.max(0, ...samples.map((sample) => sample.value ? magnitude(sample.value) : 0));
  const peakLabel = view === 'magnitude' && y(0) - y(peak) > 14
    ? label({ x: left - 8, y: y(peak) + 4 }, peakNumber.format(peak), 'axis-label', 'end') : '';
  return grid + peakLabel + '<path class="density-curve" d="' + paths + '"/>'
    + line({ x: x(omega), y: top }, { x: x(omega), y: bottom }, 'sample-guide')
    + (value !== null ? circle({ x: x(omega), y: y(value) }, 4.5, 'sample-point') : '');
}

export function renderSpectrum(
  frame: StageFrame,
  spectrum: Spectrum,
  view: SpectrumView,
  selectedOmega: number,
  samples: readonly Sample[],
): string {
  if (view !== 'complex') return conventional(frame, spectrum, view, samples, selectedOmega);
  return renderSpectrumAxes(frame) + (spectrum.kind === 'lines'
    ? impulses3d(frame, spectrum, selectedOmega)
    : density3d(frame, spectrum, samples, selectedOmega));
}

export function renderSpectrumAxes(frame: StageFrame): string {
  return coordinateAxes(frame, [
    { from: [-1.72, 0, 0], to: [1.72, 0, 0], text: 'ω', primary: true },
    { from: [0, -1.28, 0], to: [0, 1.28, 0], text: 'Re' },
    { from: [0, 0, -1.28], to: [0, 0, 1.28], text: 'Im' },
  ]);
}

export function pickDensityFrequency(
  frame: StageFrame,
  spectrum: Extract<Spectrum, { kind: 'density' }>,
  view: SpectrumView,
  samples: readonly Sample[],
  px: number,
  py: number,
): number | null {
  if (view !== 'complex') {
    const chart = chartCoordinates(frame, spectrum, view);
    return Math.max(-1, Math.min(1, 2 * (px - chart.left) / (chart.right - chart.left) - 1)) * spectrum.omegaLimit;
  }
  let nearest: number | null = null;
  let distance = 19;
  for (const sample of samples) {
    if (!sample.value) continue;
    const tip = frame.project(spectrumPlanePoint(spectrum, sample.omega, sample.value));
    const candidate = Math.hypot(tip.x - px, tip.y - py);
    if (candidate < distance) {
      nearest = sample.omega;
      distance = candidate;
    }
  }
  return nearest;
}
