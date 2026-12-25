import type { Roc } from '../math/transforms';
import { circle, label, line, pixel } from './scene-svg';

export function mountRocPlane(svg: SVGSVGElement, bounds: readonly [number, number], onPick?: (sigma: number) => void) {
  let current: { roc: Roc | null; sigma: number } | null = null;
  let width = 0;
  let height = 0;
  const x = (sigma: number) => 15 + (sigma - bounds[0]) / (bounds[1] - bounds[0]) * (width - 37);
  const y = () => Math.max(30, height / 2);

  function draw() {
    if (!current || width <= 38 || height <= 38) return;
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    const { roc, sigma } = current;
    let region = '';
    if (roc) {
      const low = Math.max(bounds[0], roc.lower);
      const high = Math.min(bounds[1], roc.upper);
      if (high > low) region = '<rect class="band" x="' + pixel(x(low)) + '" y="12" width="' + pixel(x(high) - x(low))
        + '" height="' + (height - 31) + '"/>';
    }
    const axes = line({ x: 15, y: y() }, { x: width - 10, y: y() }, 'zero')
      + line({ x: x(0), y: 12 }, { x: x(0), y: height - 16 }, 'zero');
    const limits = roc ? [roc.lower, roc.upper].filter((v) => v >= bounds[0] && v <= bounds[1])
      .map((v) => line({ x: x(v), y: 12 }, { x: x(v), y: height - 16 }, 'series plot-reference')).join('') : '';
    const slice = line({ x: x(sigma), y: 10 }, { x: x(sigma), y: height - 18 }, 'series plot-part-1');
    svg.innerHTML = region + axes + limits + slice
      + circle({ x: x(sigma), y: y() }, 3, 'stem-dot plot-part-1')
      + label({ x: width - 12, y: y() - 7 }, 'σ', 'axis-caption')
      + label({ x: x(0) - 4, y: 16 }, 'jω', 'axis-caption', 'end')
      + label({ x: x(sigma), y: height - 5 }, 'slice', 'axis-caption')
      + (roc && roc.upper > roc.lower ? label({
        x: x((Math.max(bounds[0], roc.lower) + Math.min(bounds[1], roc.upper)) / 2),
        y: 31,
      }, 'ROC', 'axis-caption') : '');
  }

  if (onPick) svg.addEventListener('click', (event) => {
    const relative = event.clientX - svg.getBoundingClientRect().left - 15;
    const proportion = Math.max(0, Math.min(1, relative / (width - 37)));
    onPick(bounds[0] + proportion * (bounds[1] - bounds[0]));
  });
  new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    height = entry.contentRect.height;
    draw();
  }).observe(svg);
  return { update(roc: Roc | null, sigma: number) { current = { roc, sigma }; draw(); } };
}
