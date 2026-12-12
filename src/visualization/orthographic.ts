export type Vec3 = readonly [x: number, re: number, im: number];
type Quaternion = readonly [w: number, x: number, y: number, z: number];

export interface PlanePoint {
  x: number;
  y: number;
}

export interface ProjectedPoint extends PlanePoint {
  depth: number;
}

export interface ViewSize {
  width: number;
  height: number;
}

export type CameraPreset = 'oblique' | 'real' | 'imaginary' | 'end';

function rotation(axis: Vec3, angle: number): Quaternion {
  const half = angle / 2;
  const sine = Math.sin(half);
  return [Math.cos(half), axis[0] * sine, axis[1] * sine, axis[2] * sine];
}

function product(a: Quaternion, b: Quaternion): Quaternion {
  const [w, x, y, z] = a;
  const [s, i, j, k] = b;
  return [
    w * s - x * i - y * j - z * k,
    w * i + x * s + y * k - z * j,
    w * j - x * k + y * s + z * i,
    w * k + x * j - y * i + z * s,
  ];
}

const normalise = ([w, x, y, z]: Quaternion): Quaternion => {
  const length = Math.hypot(w, x, y, z);
  return [w / length, x / length, y / length, z / length];
};

const xAxis: Vec3 = [1, 0, 0];
const yAxis: Vec3 = [0, 1, 0];
const zAxis: Vec3 = [0, 0, 1];

export const cameraPresets: Record<CameraPreset, Quaternion> = {
  oblique: product(rotation(zAxis, 0.56), rotation(xAxis, 0.91)),
  real: [1, 0, 0, 0],
  imaginary: rotation(xAxis, Math.PI / 2),
  end: [0.5, 0.5, 0.5, 0.5],
};

export function turnCamera(camera: Quaternion, yaw: number, pitch: number): Quaternion {
  return normalise(product(product(camera, rotation(yAxis, yaw)), rotation(xAxis, pitch)));
}

export function interpolateCamera(from: Quaternion, to: Quaternion, progress: number): Quaternion {
  if (progress <= 0) return from;
  if (progress >= 1) return to;

  const dot = from.reduce((sum, value, index) => sum + value * to[index], 0);
  const sign = dot < 0 ? -1 : 1;
  const angle = Math.acos(Math.min(Math.abs(dot), 1));
  const sine = Math.sin(angle);
  const a = sine < 0.001 ? 1 - progress : Math.sin((1 - progress) * angle) / sine;
  const b = sign * (sine < 0.001 ? progress : Math.sin(progress * angle) / sine);
  return normalise([
    a * from[0] + b * to[0], a * from[1] + b * to[1],
    a * from[2] + b * to[2], a * from[3] + b * to[3],
  ]);
}

function rotateVector([w, x, y, z]: Quaternion, point: Vec3): Vec3 {
  const [, i, j, k] = product(product([w, x, y, z], [0, ...point]), [w, -x, -y, -z]);
  return [i, j, k];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export type Project = (point: Vec3) => ProjectedPoint;

export function orthographicProjector(camera: Quaternion, { width, height }: ViewSize): Project {
  const horizontal = rotateVector(camera, xAxis);
  const vertical = rotateVector(camera, yAxis);
  const toward = rotateVector(camera, zAxis);
  // A fixed world-space radius keeps zoom independent of orientation.
  const scale = Math.max(1, Math.min(width - 38, height - 48) / 3.65);
  return (point) => ({
    x: width / 2 + scale * dot(point, horizontal),
    y: height / 2 - scale * dot(point, vertical),
    depth: dot(point, toward),
  });
}
