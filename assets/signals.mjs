export const TAU = 2 * Math.PI;
export const radians = degrees => degrees * Math.PI / 180;
export const degrees = angle => angle * 180 / Math.PI;
export const complex = (re, im = 0) => ({ re, im });
export const conjugate = ({ re, im }) => complex(re, -im);
export const multiply = (a, b) => complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export const polar = (m, angle) => complex(m * Math.cos(angle), m * Math.sin(angle));
export const magnitude = ({ re, im }) => Math.hypot(re, im);
export const phase = c => magnitude(c) === 0 ? null : degrees(Math.atan2(c.im, c.re));
export const delayResponse = (f, delay) => polar(1, -TAU * f * delay);

export const tone = (f, amplitude = 1, angle = 0) => ({ f, c: polar(amplitude / 2, radians(angle)) });
export const mix = [tone(1000), tone(2000, 0.6, -90), tone(3000, 0.4, 45)];
export const signedLines = tones => tones.flatMap(({ f, c }) => [{ f: -f, c: conjugate(c) }, { f, c }])
  .sort((a, b) => a.f - b.f);
export const applyResponse = (tones, response) => tones.map(({ f, c }) => ({ f, c: multiply(c, response(f)) }));
export const evaluate = (tones, t) => tones.reduce((sum, { f, c }) =>
  sum + 2 * (c.re * Math.cos(TAU * f * t) - c.im * Math.sin(TAU * f * t)), 0);
export const peakBound = tones => tones.reduce((sum, { c }) => sum + 2 * magnitude(c), 0);

export function sumLines(lines) {
  const result = new Map();
  for (const { f, c } of lines) {
    const previous = result.get(f) ?? complex(0);
    result.set(f, complex(previous.re + c.re, previous.im + c.im));
  }
  return [...result].map(([f, c]) => ({ f, c })).sort((a, b) => a.f - b.f);
}

export function sidebands(f, reference) {
  return [{ f: Math.abs(f - reference), amplitude: 0.5 }, { f: f + reference, amplitude: 0.5 }];
}

export function rcResponse(f, tau) {
  const q = TAU * f * tau;
  return complex(1 / (1 + q * q), -q / (1 + q * q));
}
export const cutoff = tau => 1 / (TAU * tau);
export const step = (tau, t) => t < 0 ? 0 : -Math.expm1(-t / tau);
export const switched = (steady, tau, t) => t < 0 ? 0 : steady(t) - steady(0) * Math.exp(-t / tau);
