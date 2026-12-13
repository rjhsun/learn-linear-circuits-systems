import { add } from '../math/complex';
import type { Complex } from '../math/complex';
import type { PlanePoint, ViewSize } from '../visualization/orthographic';
import type { StageFrame } from '../visualization/orthographic-stage';
import { arrowHead, circle, label, line, pathData } from '../visualization/scene-svg';

export function makeEulerHelixFrame({ width, height }: ViewSize): StageFrame {
  const yaw = 0.49;
  const timeScale = Math.max(1, width - 76) / 3.36;
  const tilt = Math.asin(Math.min(0.58, height * 0.105 / (1.68 * timeScale * Math.tan(yaw))));
  const complexScale = Math.min(104, height * 0.315, width * 0.275);

  return {
    width, height, preset: 'oblique',
    project([t, re, im]) {
      const time = t * timeScale;
      const vertical = re * Math.cos(tilt) + im * Math.cos(yaw) * Math.sin(tilt);
      return {
        x: width / 2 + time - complexScale * Math.sin(yaw) * im,
        y: height / 2 - time * Math.tan(yaw) * Math.sin(tilt) - complexScale * vertical,
        depth: re * Math.sin(tilt) + (t * Math.sin(yaw) + im * Math.cos(yaw)) * Math.cos(tilt),
      };
    },
  };
}

function vector(start: PlanePoint, end: PlanePoint, style: string): string {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  return length < 4
    ? circle(start, 4, 'euler-zero ' + style)
    : line(start, end, 'euler-vector ' + style)
      + arrowHead(start, end, Math.min(9, length * 0.52), 'euler-vector-head ' + style);
}

export function renderEulerEndOn({ width, height }: ViewSize, positive: Complex, negative: Complex): string {
  const origin = { x: width / 2, y: height / 2 };
  const scale = Math.max(1, Math.min(width - 42, height - 38) / 2);
  const project = ({ re, im }: Complex) => ({ x: origin.x + scale * re, y: origin.y - scale * im });
  const first = project(positive);
  const second = project(negative);
  const sum = add(positive, negative);
  const result = project(sum);

  const axes = line({ x: 14, y: origin.y }, { x: width - 14, y: origin.y }, 'scene-axis primary-axis')
    + line({ x: origin.x, y: 22 }, { x: origin.x, y: height - 16 }, 'scene-axis')
    + label({ x: width - 15, y: origin.y - 10 }, 'Re', 'axis-label', 'end')
    + label({ x: origin.x + 10, y: 18 }, 'Im', 'axis-label', 'start')
    + circle(origin, scale / 2, 'euler-orbit');

  // Move nearly overlapping arrows apart in screen space and connect their endpoints.
  let construction: string;
  if (Math.abs(positive.im) < 0.06) {
    const lift = (point: PlanePoint) => ({ x: point.x, y: point.y - 9 });
    construction = line(origin, lift(origin), 'cursor-guide') + line(lift(result), result, 'cursor-guide')
      + vector(lift(origin), lift(first), 'positive') + vector(lift(first), lift(result), 'negative');
  } else if (Math.abs(sum.re) < 0.065) {
    const shift = (point: PlanePoint, x: number) => ({ x: point.x + x, y: point.y });
    construction = line(shift(first, -4), shift(first, 4), 'cursor-guide')
      + vector(shift(origin, -4), shift(first, -4), 'positive')
      + vector(shift(first, 4), shift(result, 4), 'negative');
  } else {
    construction = vector(origin, first, 'positive') + vector(first, result, 'negative');
  }
  const diamond = pathData([
    { x: second.x, y: second.y - 4 }, { x: second.x + 4, y: second.y },
    { x: second.x, y: second.y + 4 }, { x: second.x - 4, y: second.y },
  ]);
  return axes + line(origin, second, 'euler-projection negative')
    + '<path class="euler-vector-head negative" d="' + diamond + 'Z"/>'
    + construction + vector(origin, result, 'sum-track');
}
