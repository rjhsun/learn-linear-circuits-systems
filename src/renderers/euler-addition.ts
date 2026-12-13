import { add } from '../math/complex';
import type { Complex } from '../math/complex';
import type { PlanePoint, ViewSize } from '../visualization/orthographic';
import { arrowHead, circle, label, line } from '../visualization/scene-svg';

function vector(start: PlanePoint, end: PlanePoint, style: string): string {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const headSize = style === 'sum-track' ? 13 : 9;
  return length < 0.1
    ? circle(start, 4, 'euler-zero ' + style)
    : line(start, end, 'euler-vector ' + style)
      + arrowHead(start, end, Math.min(headSize, length * 0.52), 'euler-vector-head ' + style);
}

export function renderEulerEndOn({ width, height }: ViewSize, positive: Complex, negative: Complex): string {
  const origin = { x: width / 2, y: height / 2 };
  const scale = Math.max(1, Math.min(width - 42, height - 38) / 2);
  const project = ({ re, im }: Complex) => ({ x: origin.x + scale * re, y: origin.y - scale * im });
  const first = project(positive);
  const result = project(add(positive, negative));

  const axes = line({ x: 14, y: origin.y }, { x: width - 14, y: origin.y }, 'scene-axis primary-axis')
    + line({ x: origin.x, y: 22 }, { x: origin.x, y: height - 16 }, 'scene-axis')
    + label({ x: width - 15, y: origin.y - 10 }, 'Re', 'axis-label', 'end')
    + label({ x: origin.x + 10, y: 18 }, 'Im', 'axis-label', 'start')
    + circle(origin, scale / 2, 'euler-orbit');

  return axes + vector(origin, result, 'sum-track')
    + vector(origin, first, 'positive') + vector(first, result, 'negative');
}
