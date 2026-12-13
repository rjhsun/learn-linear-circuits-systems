import { multiply, polar } from '../math/complex';
import type { Complex } from '../math/complex';
import { circle, coordinateAxes, line, pathData } from '../visualization/scene-svg';
import type { StageFrame } from '../visualization/orthographic-stage';
import type { PlanePoint, Vec3 } from '../visualization/orthographic';
import type { SceneAxis } from '../visualization/scene-svg';

export interface HelixComponent {
  coefficient: Complex;
  omega: number;
  sigma: number;
}

export interface HelixScene {
  duration: number;
  radius: number;
  components: readonly HelixComponent[];
  showSum: boolean;
}

export function complexExponential(component: HelixComponent, t: number): Complex {
  return multiply(component.coefficient, polar(Math.exp(component.sigma * t), component.omega * t));
}

export function componentSum(components: readonly HelixComponent[], t: number): Complex {
  let re = 0;
  let im = 0;
  for (const part of components) {
    const value = complexExponential(part, t);
    re += value.re;
    im += value.im;
  }
  return { re, im };
}

const plotStart = -1.48;
const plotEnd = 1.53;
const helixAxes: readonly SceneAxis[] = [
  { from: [plotStart, 0, 0], to: [1.68, 0, 0], text: 't', primary: true },
  { from: [plotStart, -1.18, 0], to: [plotStart, 1.18, 0], text: 'Re' },
  { from: [plotStart, 0, -1.18], to: [plotStart, 0, 1.18], text: 'Im' },
];

export function fitLaplaceHelix(frame: StageFrame): StageFrame {
  const preferredZoom = Math.min(1.35, 1 + (frame.width - 470) / 360);
  if (preferredZoom <= 1) return frame;

  const center = frame.project([0, 0, 0]);
  const start = frame.project([plotStart, 0, 0]);
  const end = frame.project([plotEnd, 0, 0]);
  const real = frame.project([0, 1, 0]);
  const imaginary = frame.project([0, 0, 1]);
  const axisEnds = helixAxes.flatMap(({ from, to }) => [frame.project(from), frame.project(to)]);
  const extent = (key: keyof PlanePoint) => {
    // Fit the full unit-radius envelope so moving the growth slider never changes the zoom.
    const radius = Math.hypot(real[key] - center[key], imaginary[key] - center[key]);
    const track = Math.max(Math.abs(start[key] - center[key]), Math.abs(end[key] - center[key])) + radius;
    return Math.max(track, ...axisEnds.map((point) => Math.abs(point[key] - center[key])));
  };
  const zoom = Math.max(1, Math.min(preferredZoom, (center.x - 22) / extent('x'), (center.y - 17) / extent('y')));
  return { ...frame, project(point) {
    const { x, y, depth } = frame.project(point);
    return { x: center.x + (x - center.x) * zoom, y: center.y + (y - center.y) * zoom, depth };
  } };
}

function spacePoint(scene: HelixScene, t: number, value: Complex): Vec3 {
  return [plotStart + (plotEnd - plotStart) * t / scene.duration,
    value.re / scene.radius, value.im / scene.radius];
}

interface Track {
  points: Vec3[];
  valueAt: (t: number) => Complex;
  style: string;
}

export interface HelixGeometry {
  scene: HelixScene;
  tracks: readonly Track[];
}

export function sampleHelix(scene: HelixScene): HelixGeometry {
  const times = Array.from({ length: 181 }, (_, index) => scene.duration * index / 180);
  const sampleTrack = (valueAt: (t: number) => Complex, style: string): Track => ({
    valueAt,
    style,
    points: times.map((t) => spacePoint(scene, t, valueAt(t))),
  });
  const tracks = scene.components.map((part) =>
    sampleTrack((t) => complexExponential(part, t), part.omega < 0 ? 'negative' : 'positive'));
  if (scene.showSum) tracks.push(sampleTrack((t) => componentSum(scene.components, t), 'sum-track'));
  return { scene, tracks };
}

export function renderHelixTrack(frame: StageFrame, geometry: HelixGeometry): string {
  const { tracks } = geometry;
  const axes = coordinateAxes(frame, helixAxes);

  return axes + tracks.map((track) => '<path class="helix-track ' + track.style
    + '" d="' + pathData(track.points.map(frame.project)) + '"/>').join('');
}

export function renderHelixCursor(frame: StageFrame, geometry: HelixGeometry, t: number): string {
  const { scene, tracks } = geometry;
  const feet = frame.project(spacePoint(scene, t, { re: 0, im: 0 }));
  const markers = tracks.map((track) => {
    const point = frame.project(spacePoint(scene, t, track.valueAt(t)));
    return '<g class="helix-marker ' + track.style + '" data-helix-tip="' + track.style + '">'
      + line(feet, point, 'cursor-guide') + circle(point, 4.6, 'cursor-dot') + '</g>';
  }).join('');
  return circle(feet, 2.6, 'clock-foot') + markers;
}
