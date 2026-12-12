import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  TAU, complex, conjugate, polar, magnitude, phase, tone, signedLines, applyResponse,
  evaluate, delayResponse, sumLines, sidebands, rcResponse, cutoff, step, switched, mix,
} from '../assets/signals.mjs';

const near = (actual, expected, tolerance = 1e-10) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + ' differed from ' + expected);
const nearComplex = (actual, expected) => {
  near(actual.re, expected.re);
  near(actual.im, expected.im);
};

test('cosine, sine and leading cosine follow the signed Fourier convention', () => {
  for (const [angle, c] of [[0, complex(0.5)], [-90, complex(0, -0.5)], [90, complex(0, 0.5)]]) {
    const [negative, positive] = signedLines([tone(1000, 1, angle)]);
    assert.equal(negative.f, -1000);
    assert.equal(positive.f, 1000);
    nearComplex(positive.c, c);
    nearComplex(negative.c, conjugate(c));
  }
  near(evaluate([tone(1000, 1, -90)], 0.00025), 1);
});

test('constant response, zero gain, cancellation and changes to one pair', () => {
  assert.deepEqual(applyResponse(mix, () => complex(1)), mix);
  const zero = applyResponse(mix, () => complex(0));
  near(evaluate(zero, 0.001), 0);
  for (const { c } of zero) assert.equal(phase(c), null);
  const [sum] = sumLines([{ f: 1000, c: complex(0.2, 0.3) }, { f: 1000, c: complex(-0.2, -0.3) }]);
  nearComplex(sum.c, complex(0));
  const turned = applyResponse(mix, f => f === 2000 ? polar(1, Math.PI / 2) : complex(1));
  assert.deepEqual(turned[0], mix[0]);
  assert.deepEqual(turned[2], mix[2]);
  nearComplex(turned[1].c, complex(0.3));
  near(magnitude(turned[1].c), magnitude(mix[1].c));
  assert.ok(Math.abs(evaluate(turned, 0) - evaluate(mix, 0)) > 0.5);
});

test('a positive delay gives negative phase at positive frequency', () => {
  const d = 0.00025, f = 1000, input = [tone(f)];
  near(phase(delayResponse(f, d)), -90);
  nearComplex(delayResponse(-f, d), conjugate(delayResponse(f, d)));
  const delayed = applyResponse(input, f => delayResponse(f, d));
  for (const t of [0, 0.00033, 0.00075, 0.001]) near(evaluate(delayed, t), evaluate(input, t - d));
});

test('the fixed 3 kHz multiplier gives 2 and 4 kHz at half amplitude', () => {
  const products = sidebands(1000, 3000);
  assert.deepEqual(products, [{ f: 2000, amplitude: 0.5 }, { f: 4000, amplitude: 0.5 }]);
  for (const t of [0, 0.00013, 0.00029, 0.00051]) {
    const y = Math.cos(TAU * 1000 * t) * Math.cos(TAU * 3000 * t);
    near(y, products.reduce((sum, { f, amplitude }) => sum + amplitude * Math.cos(TAU * f * t), 0));
  }
});

test('RC cutoff, signed symmetry, step at τ and capacitor continuity', () => {
  const tau = 1 / (TAU * 1000), f = cutoff(tau), h = rcResponse(f, tau);
  near(f, 1000);
  near(magnitude(h), Math.SQRT1_2);
  near(phase(h), -45);
  nearComplex(rcResponse(-f, tau), conjugate(h));
  const filtered = applyResponse([tone(f)], fr => rcResponse(fr, tau));
  nearComplex(filtered[0].c, complex(0.25, -0.25));
  near(step(tau, 0), 0);
  near(step(tau, tau), 1 - Math.exp(-1));
  const steady = t => evaluate(filtered, t);
  assert.equal(switched(steady, tau, -1e-9), 0);
  assert.equal(switched(steady, tau, 0), 0);
  near(switched(steady, tau, 1e-10), 0, 1e-6);
  near(switched(steady, tau, 25 * tau), steady(25 * tau));
});
