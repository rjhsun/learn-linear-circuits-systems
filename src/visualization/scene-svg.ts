import type { PlanePoint, Vec3 } from './orthographic';
import type { StageFrame } from './orthographic-stage';

export function pixel(value: number): string {
  return value.toFixed(1);
}

export function pathData(points: readonly PlanePoint[]): string {
  return points.map((point, index) => (index ? 'L' : 'M') + pixel(point.x) + ' ' + pixel(point.y)).join('');
}

export function line(a: PlanePoint, b: PlanePoint, className: string): string {
  return '<path class="' + className + '" d="' + pathData([a, b]) + '"/>';
}

export function circle(point: PlanePoint, radius: number, className: string): string {
  return '<circle class="' + className + '" cx="' + pixel(point.x) + '" cy="' + pixel(point.y)
    + '" r="' + radius + '"/>';
}

export function arrowHead(from: PlanePoint, to: PlanePoint, size: number, className: string): string {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length < size) return '';
  const dx = (to.x - from.x) / length;
  const dy = (to.y - from.y) / length;
  const base = { x: to.x - dx * size, y: to.y - dy * size };
  return '<path class="' + className + '" d="' + pathData([
    { x: base.x - dy * size * 0.43, y: base.y + dx * size * 0.43 },
    to,
    { x: base.x + dy * size * 0.43, y: base.y - dx * size * 0.43 },
  ]) + 'Z"/>';
}

const variables = /[ωλσ]|(?<![A-Za-z0-9])(?:[ckPTWXt](?![A-Za-z])|j(?=ω))/g;

export function label(at: PlanePoint, text: string, className = 'axis-label', anchor = 'middle'): string {
  const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replace(variables, '<tspan class="variable">$&</tspan>');
  return '<text class="' + className + '" x="' + pixel(at.x) + '" y="' + pixel(at.y)
    + '" text-anchor="' + anchor + '">' + escaped + '</text>';
}

export interface SceneAxis {
  from: Vec3;
  to: Vec3;
  text: string;
  primary?: boolean;
}

export function coordinateAxes(frame: StageFrame, axes: readonly SceneAxis[]): string {
  return axes.map((axis) => {
    const start = frame.project(axis.from);
    const end = frame.project(axis.to);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    if (length < 19) return '';
    const text = {
      x: Math.min(frame.width - 20, Math.max(20, end.x + 15 * dx / length)),
      y: Math.min(frame.height - 8, Math.max(13, end.y + 14 * dy / length + 4)),
    };
    return line(start, end, axis.primary ? 'scene-axis primary-axis' : 'scene-axis')
      + arrowHead(start, end, 6, 'axis-head') + label(text, axis.text);
  }).join('');
}
