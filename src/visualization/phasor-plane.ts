import { magnitude, polar, real } from '../math/complex';
import type { Complex } from '../math/complex';
import { arrowHead, circle, label, line, pathData } from './scene-svg';

export function mountPhasorPlane(svg: SVGSVGElement, maxGain: number) {
  let output = real(0);
  let phase = 0;

  function draw() {
    const width = svg.clientWidth;
    const height = svg.clientHeight;
    if (width < 48 || height < 48) return;

    const origin = { x: width / 2, y: height / 2 };
    const limit = maxGain + 0.1;
    const unit = (Math.min(width, height) / 2 - 20) / limit;
    const point = ({ re, im }: Complex) => ({ x: origin.x + re * unit, y: origin.y - im * unit });
    const vector = (value: Complex, color: string, overlaps = false) => {
      const tip = point(value);
      if (magnitude(value) * unit < 8) return circle(tip, 3.5, 'stem-dot ' + color);
      const stroke = 'series phasor-shaft ' + color + (overlaps ? ' plot-component' : '');
      return line(origin, tip, stroke) + arrowHead(origin, tip, 8, 'phasor-head ' + color);
    };

    const right = point(real(limit));
    const top = point({ re: 0, im: limit });
    const tip = point(output);
    const arc = phase === 0 || magnitude(output) === 0 ? '' : '<path class="phasor-angle" d="'
      + pathData(Array.from({ length: 25 }, (_, i) => point(polar(0.38, phase * i / 24)))) + '"/>';
    const projection = Math.abs(output.re) > 0.04 && Math.abs(output.im) > 0.04
      ? line({ x: origin.x, y: tip.y }, tip, 'phasor-projection') : '';

    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.innerHTML = circle(origin, unit, 'guide')
      + line(point(real(-limit)), right, 'zero')
      + line(point({ re: 0, im: -limit }), top, 'zero')
      + label({ x: right.x, y: right.y - 6 }, 'Re', 'axis-caption', 'end')
      + label({ x: top.x + 5, y: top.y + 2 }, 'Im', 'axis-caption', 'start')
      + projection + arc + vector(real(1), 'plot-blue') + vector(output, 'plot-orange', phase === 0 && output.re > 0);
  }

  new ResizeObserver(draw).observe(svg);
  return { update(nextOutput: Complex, nextPhase: number) {
    output = nextOutput;
    phase = nextPhase;
    draw();
  } };
}
