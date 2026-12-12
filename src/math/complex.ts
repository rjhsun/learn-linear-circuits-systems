export interface Complex {
  re: number;
  im: number;
}

export const tau = 2 * Math.PI;

export function magnitude(value: Complex): number {
  return Math.hypot(value.re, value.im);
}

export function polar(radius: number, angle: number): Complex {
  return { re: radius * Math.cos(angle), im: radius * Math.sin(angle) };
}

export function phase(value: Complex): number | null {
  return magnitude(value) === 0 ? null : Math.atan2(value.im, value.re);
}

export function multiply(a: Complex, b: Complex): Complex {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}
