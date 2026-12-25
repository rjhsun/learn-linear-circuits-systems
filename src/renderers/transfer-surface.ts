import { displayNumber } from '../lessons/dom';
import { magnitude } from '../math/complex';
import type { Complex } from '../math/complex';
import type { System } from '../math/systems';
import { inRoc } from '../math/transforms';
import type { PlanePoint } from '../visualization/orthographic';
import { circle, label, line, pathData } from '../visualization/scene-svg';

const floorDb = -40;
const ceilingDb = 24;
const reliefHeight = 0.95;
const contourStep = 10 / (ceilingDb - floorDb) * reliefHeight;

interface Camera {
  azimuth: number;
  elevation: number;
}

const views = {
  oblique: { azimuth: 0.5, elevation: 0.5 },
  above: { azimuth: Math.PI / 2, elevation: Math.PI / 2 },
  along: { azimuth: 0, elevation: 0.0001 },
} satisfies Record<string, Camera>;
type View = keyof typeof views;

interface Spot extends PlanePoint {
  depth: number;
}

export interface SurfaceState {
  system: System;
  /** Real part of the current slice. */
  sigma: number;
  omega: number;
  omegaLimit: number;
}

export const decibels = (value: Complex) => 20 * Math.log10(Math.max(1e-12, magnitude(value)));
export const heightOf = (db: number) => (Math.min(ceilingDb, Math.max(floorDb, db)) - floorDb) / (ceilingDb - floorDb) * reliefHeight;

/** Grid lines from low to high, closer together where the surface turns sharply. */
export function gridLines(low: number, high: number, count: number, centers: readonly number[], radius: number): number[] {
  // Add both ends as given, because rounding can push a computed end out of range.
  const lines = [low, high, ...Array.from({ length: count - 1 }, (_, i) => low + (high - low) * (i + 1) / count)];
  for (const center of centers) {
    for (const step of [0, 0.35, 0.7, 1, 1.5, 2.2, 3.4, 5]) lines.push(center - step * radius, center + step * radius);
  }
  const smallest = (high - low) / 900;
  const exact = new Set([low, high, ...centers]);
  return [...new Set(lines)].filter((value) => value >= low && value <= high).sort((a, b) => a - b)
    .filter((value, i, all) => exact.has(value) || value - all[i - 1] > smallest);
}

/** Finds where one patch crosses each 10 dB level. */
export function contours(corners: readonly PlanePoint[], levels: readonly number[]): [PlanePoint, PlanePoint][] {
  const found: [PlanePoint, PlanePoint][] = [];
  const [lowest, highest] = [Math.min(...levels), Math.max(...levels)];
  for (let level = Math.ceil(lowest / contourStep) * contourStep; level < highest; level += contourStep) {
    // Skip the flat floor and the flat pole tops.
    if (level < 1e-6 || level > reliefHeight - 1e-6) continue;
    const crossings: PlanePoint[] = [];
    corners.forEach((corner, i) => {
      const next = (i + 1) % corners.length;
      const part = (level - levels[i]) / (levels[next] - levels[i]);
      if (part >= 0 && part < 1) {
        crossings.push({ x: corner.x + (corners[next].x - corner.x) * part, y: corner.y + (corners[next].y - corner.y) * part });
      }
    });
    for (let i = 0; i + 1 < crossings.length; i += 2) found.push([crossings[i], crossings[i + 1]]);
  }
  return found;
}

function rgb(color: string): [number, number, number] {
  const [r, g, b] = (color.match(/[\d.]+/g) ?? ['0', '0', '0']).map(Number);
  return [r, g, b];
}
const mix = (a: readonly number[], b: readonly number[], amount: number) =>
  'rgb(' + a.map((value, i) => Math.round(value + (b[i] - value) * amount)).join(' ') + ')';

/** Draws |H(s)| in decibels above the complex plane and cuts it open along the current slice. */
export function mountTransferSurface(host: HTMLElement, pick: (omega: number) => void) {
  const canvas = host.querySelector('canvas')!;
  const svg = host.querySelector<SVGSVGElement>('svg')!;
  const buttons = [...host.querySelectorAll<HTMLButtonElement>('[data-surface-view]')];
  const whole = host.querySelector<HTMLInputElement>('[data-surface-whole]')!;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const context = canvas.getContext('2d')!;
  let state: SurfaceState | null = null;
  let camera: Camera = views.oblique;
  let transition: { from: Camera; to: Camera; start: number } | null = null;
  let size = { width: 0, height: 0 };
  let pending = 0;
  let mesh: { sigmas: number[]; omegas: number[]; heights: Float64Array; limit: number } | null = null;
  let meshKey = '';
  let cut: { omega: number; at: PlanePoint }[] = [];

  function invalidate() {
    if (!pending && !host.hidden) pending = requestAnimationFrame(draw);
  }

  /** Reach along σ as a share of the frequency range. The cut view leaves more room for the poles. */
  const reach = () => ({ left: 0.9, right: whole.checked ? 0.9 : 0.3 });

  function buildMesh({ system, sigma, omegaLimit }: SurfaceState) {
    const { omega, quality, delay } = system.settings;
    const slice = whole.checked ? 'whole' : sigma;
    const key = [system.key, omega, quality, delay, slice, omegaLimit].join();
    if (key === meshKey && mesh) return mesh;
    meshKey = key;
    // Grow the window only when the poles would leave it.
    const limit = system.key === 'delay' ? omegaLimit : Math.max(omegaLimit, 1.4 * omega);
    const { left, right } = reach();
    const high = whole.checked ? right * limit : Math.min(sigma, right * limit);
    const radius = system.key === 'delay' ? 0 : omega / 16 / Math.max(1, quality);
    const special = [...system.poles, ...system.zeros];
    const sigmas = gridLines(-left * limit, high, whole.checked ? 48 : 34, [...system.poles.map(({ re }) => re), ...system.zeros.map(({ re }) => re)], radius);
    const omegas = gridLines(-limit, limit, 60, special.map(({ im }) => im), radius);
    const heights = new Float64Array(sigmas.length * omegas.length);
    sigmas.forEach((re, i) => omegas.forEach((im, j) => {
      const value = system.transfer({ re, im });
      heights[i * omegas.length + j] = heightOf(Number.isFinite(value.re) && Number.isFinite(value.im) ? decibels(value) : Infinity);
    }));
    mesh = { sigmas, omegas, heights, limit };
    return mesh;
  }

  function projector(limit: number) {
    const { width, height } = size;
    const { azimuth, elevation } = camera;
    const [ca, sa, ce, se] = [Math.cos(azimuth), Math.sin(azimuth), Math.cos(elevation), Math.sin(elevation)];
    // Size the drawing to the box for the current turn of the camera.
    const { left, right } = reach();
    const halfDepth = (left + right) / 2;
    const spread = Math.abs(ca) + halfDepth * Math.abs(sa);
    const rise = reliefHeight * ce + 2 * se * (halfDepth * Math.abs(ca) + Math.abs(sa));
    const scale = Math.max(1, Math.min((width - 40) / 2 / spread, (height - 40) / rise));
    // The far edge of the surface rarely reaches the full height, so center a little below the middle of the box.
    const middle = reliefHeight * ce / 2 - 0.12 * se * ce;
    return (re: number, im: number, z: number): Spot => {
      const u = re / limit + (left - right) / 2;
      const v = im / limit;
      const near = u * ca - v * sa;
      return {
        x: width / 2 + scale * (v * ca + u * sa),
        y: height / 2 - scale * (z * ce - near * se - middle),
        depth: near * ce + z * se,
      };
    };
  }

  function polygon(points: readonly PlanePoint[], fill: string, stroke = fill, lineWidth = 0.7) {
    context.beginPath();
    points.forEach(({ x, y }, i) => i ? context.lineTo(x, y) : context.moveTo(x, y));
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    context.strokeStyle = stroke;
    context.lineWidth = lineWidth;
    context.stroke();
  }
  function stroke(points: readonly PlanePoint[], color: string, lineWidth: number, dash: number[] = []) {
    context.beginPath();
    points.forEach(({ x, y }, i) => i ? context.lineTo(x, y) : context.moveTo(x, y));
    context.setLineDash(dash);
    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    context.stroke();
    context.setLineDash([]);
  }

  function draw(now: number) {
    pending = 0;
    if (!state || size.width < 40) return;
    if (transition) {
      const p = Math.min(1, (now - transition.start) / 320);
      const ease = p * p * (3 - 2 * p);
      camera = {
        azimuth: transition.from.azimuth + (transition.to.azimuth - transition.from.azimuth) * ease,
        elevation: transition.from.elevation + (transition.to.elevation - transition.from.elevation) * ease,
      };
      if (p === 1) transition = null;
    }
    const { system, sigma, omega } = state;
    const { sigmas, omegas, heights, limit } = buildMesh(state);
    const project = projector(limit);
    const style = getComputedStyle(canvas);
    const paper = rgb(style.backgroundColor);
    const ink = rgb(style.color);
    const quiet = rgb(style.outlineColor);
    const ratio = Math.min(2, devicePixelRatio);
    const pixels = [Math.round(size.width * ratio), Math.round(size.height * ratio)];
    if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) [canvas.width, canvas.height] = pixels;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, size.width, size.height);
    context.lineJoin = 'round';
    context.lineCap = 'round';

    // The s-plane floor
    const [left, right] = [-reach().left * limit, reach().right * limit];
    polygon([project(left, -limit, 0), project(left, limit, 0), project(right, limit, 0), project(right, -limit, 0)],
      mix(paper, quiet, 0.05), mix(paper, quiet, 0.4), 1);
    stroke([project(0, -limit, 0), project(0, limit, 0)], mix(paper, quiet, 0.9), 1.1);
    stroke([project(left, 0, 0), project(right, 0, 0)], mix(paper, quiet, 0.9), 1.1);

    const columns = omegas.length;
    const spots = sigmas.flatMap((re, i) => omegas.map((im, j) => project(re, im, heights[i * columns + j])));
    const patches: { corners: Spot[]; levels: number[]; depth: number; height: number; light: number; inside: boolean }[] = [];
    for (let i = 0; i + 1 < sigmas.length; i += 1) {
      const inside = inRoc(system.roc, (sigmas[i] + sigmas[i + 1]) / 2);
      for (let j = 0; j + 1 < columns; j += 1) {
        const at = i * columns + j;
        const corners = [spots[at], spots[at + 1], spots[at + columns + 1], spots[at + columns]];
        const [a, b, c, d] = [heights[at], heights[at + 1], heights[at + columns + 1], heights[at + columns]];
        // Light the surface from the left so that slopes read as slopes.
        const slope = (b + c - a - d) / 2 / Math.max(1e-6, (omegas[j + 1] - omegas[j]) / limit);
        patches.push({
          corners, levels: [a, b, c, d], inside, height: (a + b + c + d) / 4 / reliefHeight,
          depth: (corners[0].depth + corners[1].depth + corners[2].depth + corners[3].depth) / 4,
          light: Math.atan(slope) / Math.PI,
        });
      }
    }
    patches.sort((a, b) => a.depth - b.depth);

    const cutAt = Math.max(left, Math.min(right, sigma));
    const edge = omegas.map((im) => {
      const value = system.transfer({ re: cutAt, im });
      return { omega: im, z: heightOf(Number.isFinite(value.re) ? decibels(value) : Infinity) };
    });
    cut = edge.map(({ omega: im, z }) => ({ omega: im, at: project(cutAt, im, z) }));
    const valid = inRoc(system.roc, sigma);
    const face = () => {
      if (whole.checked) return;
      polygon([project(cutAt, -limit, 0), ...cut.map(({ at }) => at), project(cutAt, limit, 0)],
        mix(paper, valid ? ink : quiet, 0.2), mix(paper, valid ? ink : quiet, 0.35), 0.8);
    };
    const cutFacesViewer = Math.cos(camera.azimuth) > 0;
    if (!cutFacesViewer) face();
    const contour = mix(paper, ink, 0.95);
    const quietContour = mix(paper, quiet, 0.75);
    for (const { corners, levels, height, light, inside } of patches) {
      // Fade the part where the integral does not converge.
      const base = 0.16 + 0.5 * height + 0.32 * light;
      const color = inside ? mix(paper, ink, Math.max(0.06, Math.min(0.92, base)))
        : mix(paper, mixed(quiet, ink), Math.max(0.05, Math.min(0.6, base * 0.62)));
      polygon(corners, color);
      context.globalAlpha = 0.45;
      for (const [from, to] of contours(corners, levels)) stroke([from, to], inside ? contour : quietContour, 0.8);
      context.globalAlpha = 1;
    }
    if (cutFacesViewer) face();
    stroke(cut.map(({ at }) => at), valid ? style.color : style.outlineColor, 2.4, valid ? [] : [5, 4]);

    drawLabels(project, limit, cutAt, omega);
  }
  const mixed = (a: readonly number[], b: readonly number[]) => a.map((value, i) => (value + b[i]) / 2);

  function drawLabels(project: (re: number, im: number, z: number) => Spot, limit: number, cutAt: number, omega: number) {
    const { system, sigma } = state!;
    const value = system.transfer({ re: cutAt, im: omega });
    const db = decibels(value);
    const foot = project(cutAt, omega, 0);
    const tip = project(cutAt, omega, heightOf(db));
    const inFront = (re: number) => whole.checked || re <= sigma + 1e-9;
    const cross = ({ x, y }: PlanePoint) => '<path class="surface-pole" d="' + pathData([{ x: x - 4, y: y - 4 }, { x: x + 4, y: y + 4 }])
      + pathData([{ x: x - 4, y: y + 4 }, { x: x + 4, y: y - 4 }]) + '"/>';
    const marks = system.poles.filter(({ re }) => inFront(re) && re >= -reach().left * limit).map(({ re, im }) => cross(project(re, im, reliefHeight))).join('')
      + system.zeros.filter(({ re }) => inFront(re)).map(({ re, im }) => circle(project(re, im, 0), 4.2, 'surface-zero')).join('');
    const axisSigma = project((reach().right + 0.06) * limit, 0, 0);
    // Name the axis at the end of the curve when the surface hides the floor.
    const endHeight = whole.checked ? heightOf(decibels(system.transfer({ re: 0, im: limit }))) : 0;
    const axisOmega = project(0, 1.09 * limit, endHeight);
    const clamp = ({ x, y }: PlanePoint) => ({ x: Math.min(size.width - 12, Math.max(12, x)), y: Math.min(size.height - 6, Math.max(12, y)) });
    svg.innerHTML = marks + line(foot, tip, 'surface-probe') + circle(tip, 4.6, 'surface-point')
      + label(clamp({ x: axisOmega.x, y: axisOmega.y + 4 }), 'jω')
      + (camera.elevation > 0.1 ? label(clamp({ x: axisSigma.x, y: axisSigma.y + 5 }), 'σ') : '');
    svg.setAttribute('aria-label', 'Magnitude of H(s) above the complex plane, cut at σ = ' + displayNumber(sigma) + '. '
      + displayNumber(db) + ' decibels at ' + displayNumber(omega) + ' radians per second. '
      + (system.poles.length ? 'Poles at ' + rootText(system.poles) + '.' : 'No poles.'));
  }

  function setView(name: View) {
    const target = views[name];
    transition = motion.matches ? null : { from: camera, to: target, start: performance.now() };
    if (motion.matches) camera = target;
    showView(name);
  }
  function showView(name: View | null) {
    host.dataset.surfaceView = name ?? 'custom';
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.surfaceView === name));
    invalidate();
  }
  function turn(x: number, y: number) {
    transition = null;
    camera = { azimuth: camera.azimuth + x, elevation: Math.min(Math.PI / 2, Math.max(0.0001, camera.elevation + y)) };
    showView(null);
  }

  function nearestCut(event: PointerEvent, reach: number): number | null {
    const box = svg.getBoundingClientRect();
    let nearest: number | null = null;
    let distance = reach;
    for (const { omega, at } of cut) {
      const away = Math.hypot(at.x - event.clientX + box.left, at.y - event.clientY + box.top);
      if (away < distance) [nearest, distance] = [omega, away];
    }
    return nearest;
  }
  let drag: { id: number; x: number; y: number; mode: 'turn' | 'probe' | null; onCut: boolean } | null = null;
  svg.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, mode: null, onCut: nearestCut(event, 16) !== null };
  });
  svg.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const [x, y] = [event.clientX - drag.x, event.clientY - drag.y];
    if (!drag.mode) {
      if (Math.hypot(x, y) < 5) return;
      // Leave page scrolling available on touch.
      if (event.pointerType === 'touch' && Math.abs(y) >= Math.abs(x)) {
        drag = null;
        return;
      }
      drag.mode = drag.onCut ? 'probe' : 'turn';
      svg.setPointerCapture(event.pointerId);
    }
    if (drag.mode === 'probe') {
      const omega = nearestCut(event, Infinity);
      if (omega !== null) pick(omega);
      return;
    }
    [drag.x, drag.y] = [event.clientX, event.clientY];
    turn(-x * 0.009, y * 0.009);
  });
  svg.addEventListener('pointerup', (event) => {
    if (drag && !drag.mode) {
      const omega = nearestCut(event, 24);
      if (omega !== null) pick(omega);
    }
    drag = null;
  });
  svg.addEventListener('pointercancel', () => { drag = null; });
  svg.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 0.35 : 0.13;
    const turns: Record<string, [number, number]> = {
      ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step],
    };
    if (event.key === 'Home') setView('oblique');
    else if (Object.hasOwn(turns, event.key)) turn(...turns[event.key]);
    else return;
    event.preventDefault();
  });
  for (const button of buttons) button.addEventListener('click', () => setView(button.dataset.surfaceView as View));
  whole.addEventListener('change', invalidate);
  new ResizeObserver(([entry]) => {
    size = { width: entry.contentRect.width, height: entry.contentRect.height };
    svg.setAttribute('viewBox', '0 0 ' + size.width + ' ' + size.height);
    invalidate();
  }).observe(svg);
  // A canvas does not follow the theme on its own.
  new MutationObserver(invalidate).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', invalidate);
  showView('oblique');

  return { update(next: SurfaceState) { state = next; invalidate(); } };
}

/** Writes roots as text, with conjugate pairs combined. */
export function rootText(roots: readonly Complex[]): string {
  return roots.filter(({ im }) => im >= -1e-9).map(({ re, im }) => {
    const real = displayNumber(re);
    return im > 1e-9 ? real + ' ± ' + displayNumber(im) + 'j' : real;
  }).join(' and ');
}
