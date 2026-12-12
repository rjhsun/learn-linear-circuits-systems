import { magnitude } from '../math/complex';
import { makeSystem } from '../math/systems';
import type { SystemKey } from '../math/systems';
import { arrowHead, label, line, pathData } from '../visualization/scene-svg';

export function schematic(key: SystemKey): string {
  const wire = 'circuit-wire';
  if (key === 'delay') return '<path class="' + wire + '" d="M5 18H31m57 0h27M31 6h57v24H31z"/>'
    + label({ x: 59, y: 22 }, 'τd', 'circuit-label');
  const top = key === 'rcLow'
    ? 'M5 9H24l4 -4 5 8 5 -8 5 8 5 -8 5 8 4 -4h58'
    : key === 'rcHigh' ? 'M5 9H37m0 -6v12m6 -12v12m0 -6h72'
      : key === 'rlcLow' ? 'M5 9H14l4 -4 4 8 4 -8 4 8 4 -4H44q5 -11 10 0q5 -11 10 0q5 -11 10 0h41'
        : 'M5 9H14q5 -11 10 0q5 -11 10 0q5 -11 10 0h8m0 -6v12m6 -12v12m0 -6h57';
  const shunt = key === 'rcLow' || key === 'rlcLow'
    ? 'M92 9v10m-7 0h14m-14 5h14m-7 0v10'
    : 'M92 9v4l-4 2 8 3 -8 3 8 3 -8 3 4 2v5';
  return '<path class="' + wire + '" d="' + top + shunt + 'M5 34H115"/><circle class="circuit-node" cx="92" cy="9" r="1.6"/>';
}

export function miniatureResponse(key: SystemKey): string {
  const model = makeSystem(key, { omega: 7, quality: 1, delay: 0.5 });
  const points = Array.from({ length: 55 }, (_, index) => {
    const omega = 7 * 10 ** (index / 18 - 1.5);
    const value = magnitude(model.transfer({ re: 0, im: omega }));
    return { x: 7 + index * 2, y: 26 - 19 * value };
  });
  return '<path class="response-baseline" d="M7 25h108"/><path class="response-mini" d="' + pathData(points) + '"/>';
}

export function drawVectorPair(
  svg: SVGSVGElement,
  input: { re: number; im: number } | null,
  output: { re: number; im: number } | null,
  scale: number,
) {
  svg.setAttribute('viewBox', '0 0 260 226');
  const center = { x: 130, y: 112 };
  const axes = line({ x: 20, y: 112 }, { x: 238, y: 112 }, 'zero')
    + line({ x: 130, y: 13 }, { x: 130, y: 211 }, 'zero')
    + label({ x: 244, y: 105 }, 'Re', 'axis-caption')
    + label({ x: 140, y: 14 }, 'Im', 'axis-caption', 'start');
  let vectors = '';
  for (const [value, className, letter] of [[input, 'plot-blue', 'X'], [output, 'plot-orange', 'Y']] as const) {
    if (!value) continue;
    const size = 86 / scale;
    const tip = { x: center.x + size * value.re, y: center.y - size * value.im };
    vectors += line(center, tip, 'series ' + className + (letter === 'X' ? ' plot-component' : ''))
      + arrowHead(center, tip, 7, 'vector-tip ' + className);
    const nearOrigin = Math.hypot(tip.x - center.x, tip.y - center.y) < 7;
    vectors += nearOrigin ? '<circle cx="130" cy="112" r="3.3" class="vector-tip ' + className + '"/>'
      : label({ x: tip.x + 7, y: tip.y + (letter === 'X' ? -7 : 14) }, letter, 'axis-caption', 'start');
  }
  svg.innerHTML = axes + vectors;
}
