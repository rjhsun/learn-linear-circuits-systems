import { add, multiply, real, tau } from '../math/complex';
import type { PlanePoint } from '../visualization/orthographic';
import type { StageFrame } from '../visualization/orthographic-stage';
import { arrowHead, circle, label, line } from '../visualization/scene-svg';
import { renderSpectrumAxes, spectrumPlanePoint } from './complex-spectrum';

const domain = { omegaLimit: 3.8, valueLimit: tau };
const zero = real(0);

export function observerWeights(speed: number, direction: 1 | -1) {
  return ([-1, 1] as const).map((sign) => {
    const cosine = real(Math.PI);
    const sine = { re: 0, im: -sign * direction * Math.PI };
    const quadrature = multiply({ re: 0, im: 1 }, sine);
    return { sign, omega: sign * speed, cosine, sine, quadrature, sum: add(cosine, quadrature) };
  });
}

type ObserverLine = ReturnType<typeof observerWeights>[number];
type ObserverComponent = 'cosine' | 'sine' | 'quadrature' | 'sum';

function project(frame: StageFrame, omega: number, value = zero) {
  return frame.project(spectrumPlanePoint(domain, omega, value));
}

function vector(start: PlanePoint, end: PlanePoint, component: ObserverComponent): string {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const style = ' observer-weight-' + component;
  return length >= 6
    ? line(start, end, 'observer-weight-shaft' + style) + arrowHead(start, end, Math.min(8, length * 0.5), 'observer-weight-head' + style)
    : circle(start, 2.5, 'observer-weight-head' + style);
}

function frequencyLabels(frame: StageFrame, lines: readonly ObserverLine[], view: 'cosine' | 'sine' | 'vectors' | 'sum'): string {
  const [left, right] = lines.map(({ omega }) => project(frame, omega));
  const axisStart = project(frame, -domain.omegaLimit);
  const axisEnd = project(frame, domain.omegaLimit);
  const axisSpan = Math.hypot(axisEnd.x - axisStart.x, axisEnd.y - axisStart.y);
  if (axisSpan < 34) return '';
  const along = { x: (axisEnd.x - axisStart.x) / axisSpan, y: (axisEnd.y - axisStart.y) / axisSpan };
  const below = along.x >= 0 ? 1 : -1;
  const binSpan = Math.hypot(right.x - left.x, right.y - left.y);
  const showSum = view === 'sum';
  const gap = view === 'cosine' ? Math.max(2, (47 - binSpan) / 2) : Math.max(22, (58 - binSpan) / 2);
  return lines.map(({ sign, sum }, index) => {
    const at = index === 0 ? left : right;
    const x = at.x + sign * along.x * gap - below * along.y * 16;
    const y = at.y + sign * along.y * gap + below * along.x * 16 + 4;
    const position = {
      x: Math.max(21, Math.min(frame.width - 21, x)),
      y: Math.max(13, Math.min(frame.height - (showSum ? 23 : 8), y)),
    };
    return label(position, sign < 0 ? '−|ω|' : '+|ω|', 'frequency-label')
      + (showSum ? label({ x: position.x, y: position.y + 15 }, sum.re === 0 ? 'Cancels' : 'Adds', 'frequency-label') : '');
  }).join('');
}

export function renderObserverSpectrum(frame: StageFrame, lines: readonly ObserverLine[], component: 'cosine' | 'sine') {
  const center = { x: frame.width / 2, y: frame.height / 2 };
  const zoom = 1.15;
  const zoomedFrame: StageFrame = {
    ...frame,
    project(point) {
      const { x, y, depth } = frame.project(point);
      return { x: center.x + (x - center.x) * zoom, y: center.y + (y - center.y) * zoom, depth };
    },
  };
  return renderSpectrumAxes(zoomedFrame) + lines.map((item) => {
    const start = project(zoomedFrame, item.omega);
    const end = project(zoomedFrame, item.omega, item[component]);
    return '<g data-observer-frequency="' + item.omega + '">' + vector(start, end, component) + '</g>';
  }).join('') + frequencyLabels(zoomedFrame, lines, component);
}

function additionVectors(frame: StageFrame, { omega, cosine, sum }: ObserverLine) {
  const start = project(frame, omega);
  const first = project(frame, omega, cosine);
  const end = project(frame, omega, sum);
  const realLength = Math.hypot(first.x - start.x, first.y - start.y);
  if (realLength < 6) {
    return circle(start, 3.5, 'observer-weight-head observer-weight-cosine')
      + circle(start, 2, 'observer-weight-head observer-weight-quadrature');
  }
  if (sum.re !== 0) return vector(start, first, 'cosine') + vector(first, end, 'quadrature');

  // Separate the two opposing arrows on screen while preserving their head-to-tail connection.
  const normal = { x: (start.y - first.y) / realLength, y: (first.x - start.x) / realLength };
  const shift = (point: PlanePoint, pixels: number): PlanePoint => ({
    x: point.x + pixels * normal.x, y: point.y + pixels * normal.y,
  });
  const cosineStart = shift(start, -4);
  const cosineEnd = shift(first, -4);
  const quadratureStart = shift(first, 4);
  const quadratureEnd = shift(end, 4);
  return line(cosineEnd, quadratureStart, 'observer-vector-guide')
    + line(quadratureEnd, cosineStart, 'observer-vector-guide')
    + vector(cosineStart, cosineEnd, 'cosine')
    + vector(quadratureStart, quadratureEnd, 'quadrature');
}

export function renderObserverAddition(frame: StageFrame, lines: readonly ObserverLine[], view: 'vectors' | 'sum') {
  const ordered = [...lines].sort((a, b) => project(frame, a.omega).depth - project(frame, b.omega).depth);
  const bins = ordered.map((item) => {
    const group = '<g data-observer-frequency="' + item.omega + '"';
    if (view === 'vectors') return group + '>' + additionVectors(frame, item) + '</g>';

    const start = project(frame, item.omega);
    const cancels = item.sum.re === 0;
    const result = cancels ? circle(start, 4.2, 'observer-cancelled')
      : vector(start, project(frame, item.omega, item.sum), 'sum');
    return group + ' data-result="' + (cancels ? 'zero' : 'impulse') + '">' + result + '</g>';
  });
  return renderSpectrumAxes(frame) + bins.join('') + frequencyLabels(frame, lines, view);
}
