import { label, line, pathData, circle, pixel } from './scene-svg';
import type { PlanePoint } from './orthographic';

type Interval = readonly [number, number];
interface PlotTick { value: number; label: string }
export type XY = readonly [number, number];
export interface Trace {
  evaluate: (x: number) => number | null;
  className: string;
  breaks?: readonly number[];
  knots?: readonly number[];
  samples?: number;
}
export interface PlotSpec {
  x: Interval;
  y: Interval;
  xLabel?: string;
  xTicks?: readonly PlotTick[];
  yLabel?: string;
  yTicks?: readonly PlotTick[];
  traces?: readonly Trace[];
  stems?: readonly { x: number; y: number; className?: string }[];
  stemsAreImpulses?: boolean;
  guides?: readonly number[];
  point?: { x: number; y: number; className: string };
  cursor?: number;
  level?: { value: number; label: string };
  band?: Interval;
  areas?: readonly { points: readonly XY[]; className?: string }[];
}

export function plotCoordinates(svg: SVGSVGElement, x: Interval, y: Interval, left = 4) {
  const width = Math.max(svg.clientWidth, 100);
  const height = Math.max(svg.clientHeight, 74);
  const inset = { left, right: width - 4, top: 19, bottom: height - 25 };
  return {
    ...inset,
    width, height,
    x: (value: number) => inset.left + (value - x[0]) / (x[1] - x[0]) * (inset.right - inset.left),
    y: (value: number) => inset.bottom - (value - y[0]) / (y[1] - y[0]) * (inset.bottom - inset.top),
  };
}

export function traceSamples(trace: Trace, [lo, hi]: Interval, density = 300): XY[][] {
  const knots = [...(trace.breaks ?? []), ...(trace.knots ?? [])].filter((t) => t > lo && t < hi);
  const points = [...new Set([lo, ...knots, hi])].sort((a, b) => a - b);
  const output: XY[][] = [];
  for (let segment = 1; segment < points.length; segment += 1) {
    const start = points[segment - 1];
    const stop = points[segment];
    const count = Math.max(2, Math.ceil(density * (stop - start) / (hi - lo)));
    let visible: XY[] = [];
    for (let n = 0; n <= count; n += 1) {
      const time = start + (stop - start) * n / count;
      const leftLimit = n === count && segment < points.length - 1;
      const rightLimit = n === 0 && segment > 1;
      const adjustment = ((rightLimit ? 1 : 0) - (leftLimit ? 1 : 0)) * (hi - lo) * 1e-10;
      const value = trace.evaluate(time + adjustment);
      if (value !== null && Number.isFinite(value)) {
        visible.push([time, value]);
      } else if (visible.length) {
        output.push(visible);
        visible = [];
      }
    }
    if (visible.length) output.push(visible);
  }
  return output;
}

let count = 0;

export function mountPlot(host: HTMLElement, accessibleName: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('lesson-plot');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', accessibleName);
  host.append(svg);
  const id = 'lesson-plot-' + ++count;
  let data: PlotSpec | undefined;
  let frame = 0;

  function paint() {
    frame = 0;
    if (!data) return;
    const spec = data;
    const left = Math.max(4, ...(spec.yTicks ?? []).map((tick) => 7 * tick.label.length + 7));
    const c = plotCoordinates(svg, spec.x, spec.y, left);
    const zero = Math.min(c.bottom, Math.max(c.top, c.y(0)));
    svg.setAttribute('viewBox', '0 0 ' + c.width + ' ' + c.height);
    const at = ([x, y]: XY): PlanePoint => ({ x: c.x(x), y: c.y(y) });
    let grid = line({ x: c.left, y: zero }, { x: c.right, y: zero }, 'zero');
    // Without ticks, mark only the origin so that no line suggests a value.
    const origin = spec.x[0] <= 0 && spec.x[1] >= 0 ? [c.x(0)] : [];
    const gridX = spec.xTicks?.map(({ value }) => c.x(value)) ?? origin;
    for (const x of gridX) {
      grid += line({ x, y: c.top }, { x, y: c.bottom }, 'guide');
    }
    for (const tick of spec.yTicks ?? []) {
      if (tick.value === 0) continue;
      const y = c.y(tick.value);
      grid += line({ x: c.left, y }, { x: c.right, y }, 'guide');
    }
    const band = spec.band
      ? '<rect class="band" x="' + pixel(c.x(spec.band[0])) + '" y="' + c.top + '" width="'
        + pixel(c.x(spec.band[1]) - c.x(spec.band[0])) + '" height="' + (c.bottom - c.top) + '"/>'
      : '';
    const areas = (spec.areas ?? []).map((area) => '<path class="' + (area.className ?? 'band') + '" d="'
      + pathData(area.points.map(at)) + 'Z"/>').join('');
    const guides = (spec.guides ?? []).map((x) => line(at([x, spec.y[0]]), at([x, spec.y[1]]), 'series plot-guide')).join('');
    const level = spec.level
      ? line(at([spec.x[0], spec.level.value]), at([spec.x[1], spec.level.value]), 'series plot-level')
        + label({ x: c.right - 3, y: c.y(spec.level.value) - 5 }, spec.level.label, 'axis-caption', 'end')
      : '';
    const cursor = spec.cursor === undefined ? '' :
      line({ x: c.x(spec.cursor), y: c.top }, { x: c.x(spec.cursor), y: c.bottom }, 'plot-cursor')
      + circle({ x: c.x(spec.cursor), y: c.top }, 3.5, 'plot-cursor-grip')
      + line({ x: c.x(spec.cursor), y: c.top - 12 }, { x: c.x(spec.cursor), y: c.bottom }, 'plot-cursor-hit');
    const traces = (spec.traces ?? []).map((trace) => {
      const path = '<path class="series ' + trace.className + '" d="'
        + traceSamples(trace, spec.x, trace.samples ?? Math.min(540, c.width)).map((part) => pathData(part.map(at))).join('') + '"/>';
      const epsilon = (spec.x[1] - spec.x[0]) * 1e-10;
      const jumps = (trace.breaks ?? []).flatMap((atTime) => {
        if (atTime <= spec.x[0] || atTime >= spec.x[1]) return [];
        const before = trace.evaluate(atTime - epsilon);
        const after = trace.evaluate(atTime + epsilon);
        if (before === null || after === null || Math.abs(before - after) < 1e-5) return [];
        return [line(at([atTime, before]), at([atTime, after]), 'plot-jump ' + trace.className)];
      });
      return jumps.join('') + path;
    }).join('');
    const stems = (spec.stems ?? []).map((stem) => {
      const tip = at([stem.x, stem.y]);
      // Impulses show their weights. The circle marks an ordinary finite-series sample.
      const mark = spec.stemsAreImpulses
        ? '<path class="stem ' + (stem.className ?? '') + '" d="' + pathData([
          { x: tip.x - 3.5, y: tip.y + (stem.y < 0 ? -6 : 6) }, tip,
          { x: tip.x + 3.5, y: tip.y + (stem.y < 0 ? -6 : 6) },
        ]) + '"/>'
        : circle(tip, 2, 'stem-dot ' + (stem.className ?? ''));
      return line({ x: tip.x, y: zero }, tip, 'stem ' + (stem.className ?? '')) + mark;
    }).join('');
    const point = spec.point ? circle(at([spec.point.x, spec.point.y]), 3.8, 'plot-point ' + spec.point.className) : '';
    const bottomLabels = spec.xTicks
      ? spec.xTicks.map(({ value, label: name }) => {
        // Keep a number at the right edge inside the drawing.
        const outside = c.x(value) + 3.5 * name.length > c.width;
        return label({ x: outside ? c.width : c.x(value), y: c.height - 8 }, name, 'axis-caption', outside ? 'end' : 'middle');
      }).join('')
      : spec.x[0] <= 0 && spec.x[1] >= 0
        ? label({ x: c.x(0), y: c.height - 8 }, '0', 'axis-caption')
        : '';
    const xLabel = spec.xLabel ?? 't';
    // Move the axis name up when it would touch the numbers.
    const crowded = spec.xTicks || c.right - c.x(0) < 7 * xLabel.length + 8;
    const sideLabels = (spec.yTicks ?? []).map(({ value, label: name }) =>
      label({ x: c.left - 5, y: c.y(value) + 4 }, name, 'axis-caption', 'end')).join('');
    const captions = bottomLabels + sideLabels
      + label({ x: c.right, y: crowded ? 13 : c.height - 8 }, xLabel, 'axis-caption', 'end')
      + (spec.yLabel ? label({ x: c.left, y: 13 }, spec.yLabel, 'axis-caption', 'start') : '');
    svg.innerHTML = '<defs><clipPath id="' + id + '"><rect x="' + (c.left - 1) + '" y="' + (c.top - 1)
      + '" width="' + (c.right - c.left + 2) + '" height="' + (c.bottom - c.top + 2) + '"/></clipPath></defs>'
      + '<g clip-path="url(#' + id + ')">' + grid + band + areas + guides + level + traces + stems + point + '</g>' + cursor + captions;
  }

  function request() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  new ResizeObserver(request).observe(svg);
  return { svg, update(next: PlotSpec) { data = next; request(); } };
}
