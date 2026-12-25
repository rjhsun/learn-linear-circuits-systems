import { magnitude, polar, real } from '../math/complex';
import type { Complex } from '../math/complex';
import { arrowHead, circle, label, line, pathData, pixel } from './scene-svg';

export function mountPhasorPlane(svg: SVGSVGElement, maxGain: number, onDrag: (output: Complex) => void) {
  let output = real(0);
  let phase = 0;
  let origin = { x: 0, y: 0 };
  let unit = 1;
  svg.innerHTML = '<g></g><g class="phasor-handle">' + circle(origin, 22, 'phasor-reach') + circle(origin, 9, 'phasor-grip') + '</g>';
  const [drawing, handle] = svg.children;

  function draw() {
    const width = svg.clientWidth;
    const height = svg.clientHeight;
    if (width < 48 || height < 48) return;

    origin = { x: width / 2, y: height / 2 };
    const limit = maxGain + 0.1;
    unit = (Math.min(width, height) / 2 - 20) / limit;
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
    handle.setAttribute('transform', 'translate(' + pixel(tip.x) + ' ' + pixel(tip.y) + ')');
    drawing.innerHTML = circle(origin, unit, 'guide')
      + line(point(real(-limit)), right, 'zero')
      + line(point({ re: 0, im: -limit }), top, 'zero')
      + label({ x: right.x, y: right.y - 6 }, 'Re', 'axis-caption', 'end')
      + label({ x: top.x + 5, y: top.y + 2 }, 'Im', 'axis-caption', 'start')
      + projection + arc + vector(real(1), 'plot-blue') + vector(output, 'plot-orange', phase === 0 && output.re > 0);
  }

  function pointerAt({ clientX, clientY }: PointerEvent) {
    const matrix = svg.getScreenCTM();
    return matrix && new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
  }
  let grab = { x: 0, y: 0 };
  handle.addEventListener('pointerdown', (event) => {
    const pointer = event as PointerEvent;
    const at = pointerAt(pointer);
    if (!at || !pointer.isPrimary || pointer.button !== 0) return;
    // Hold the tip where it was grabbed so that pressing off-center moves nothing.
    grab = { x: at.x - origin.x - output.re * unit, y: at.y - origin.y + output.im * unit };
    handle.setPointerCapture(pointer.pointerId);
  });
  // Browsers ignore touch-action on SVG groups, so stop the page from scrolling here.
  handle.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
  handle.addEventListener('pointermove', (event) => {
    const pointer = event as PointerEvent;
    const at = pointerAt(pointer);
    if (!at || !handle.hasPointerCapture(pointer.pointerId)) return;
    onDrag({ re: (at.x - grab.x - origin.x) / unit, im: (origin.y - at.y + grab.y) / unit });
  });
  new ResizeObserver(draw).observe(svg);
  return { update(nextOutput: Complex, nextPhase: number) {
    output = nextOutput;
    phase = nextPhase;
    draw();
  } };
}
