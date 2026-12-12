import 'katex/dist/katex.min.css';
import { tau } from '../math/complex';
import type { Complex } from '../math/complex';
import { mountHelix, mountSpectrum } from '../renderers/lab-controls';
import { mountPlot } from '../visualization/lesson-plot';
import { circle, label, line } from '../visualization/scene-svg';
import { displayNumber, element } from './dom';

mountHelix(element(document, '#complex-helix'));

const spectacle = element<HTMLElement>(document, '#quadrature');
const angle = element<HTMLInputElement>(spectacle, '#carousel-angle');
const angleValue = element<HTMLOutputElement>(spectacle, '#carousel-angle-value');
const reveal = element<HTMLInputElement>(spectacle, '#show-quadrature');
const play = element<HTMLButtonElement>(spectacle, '#carousel-play');
const svg = element<SVGSVGElement>(spectacle, '#carousel');
const front = mountPlot(element(spectacle, '#observer-one'), 'Motion visible to the first observer');
const side = mountPlot(element(spectacle, '#observer-two'), 'Motion visible to the orthogonal observer');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
let direction = 1;
let position = angle.valueAsNumber;
let wantsPlay = !preference.matches;
let visible = false;
let frame = 0;
let previous = 0;

function redraw() {
  const x = Math.cos(tau * position);
  const y = direction * Math.sin(tau * position);
  const center = { x: 80, y: 72 };
  const point = { x: center.x + 42 * x, y: center.y - (reveal.checked ? 42 * y : 0) };
  svg.setAttribute('viewBox', '0 0 160 144');
  svg.setAttribute('aria-label', reveal.checked ? 'Overhead view showing direction of rotation' : 'Side view showing horizontal motion only');
  svg.innerHTML = reveal.checked
    ? circle(center, 42, 'observer-orbit') + line(center, point, 'observer-axis')
      + circle(point, 5, 'observer-point') + label({ x: 80, y: 132 }, direction > 0 ? 'Counterclockwise' : 'Clockwise', 'observer-label')
    : line({ x: 30, y: 72 }, { x: 130, y: 72 }, 'observer-axis')
      + circle(point, 5, 'observer-point') + label({ x: 80, y: 113 }, 'Side view', 'observer-label');
  const domain = { x: [0, 1] as const, y: [-1.15, 1.15] as const, xLabel: 'cycle', guides: [position] };
  front.update({ ...domain, traces: [{ evaluate: (t) => Math.cos(tau * t), className: 'plot-blue' }] });
  if (reveal.checked) side.update({ ...domain, traces: [{ evaluate: (t) => direction * Math.sin(tau * t), className: 'plot-orange' }] });
  angle.value = position.toFixed(2);
  angleValue.value = displayNumber(position);
}

function sync() {
  const action = wantsPlay ? 'Pause' : 'Play';
  if (play.textContent !== action) play.textContent = action;
  if (wantsPlay && visible && !document.hidden) {
    if (!frame) frame = requestAnimationFrame(tick);
  } else {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
  }
}

function tick(now: number) {
  frame = 0;
  if (previous) position = (position + Math.min(now - previous, 50) / 5_200) % 1;
  previous = now;
  redraw();
  sync();
}

element(spectacle, '#reverse-rotation').addEventListener('click', () => { direction *= -1; redraw(); });
reveal.addEventListener('change', () => {
  element<HTMLElement>(spectacle, '#observer-two-wrap').hidden = !reveal.checked;
  redraw();
});
play.addEventListener('click', () => { wantsPlay = !wantsPlay; sync(); });
angle.addEventListener('input', () => {
  wantsPlay = false;
  position = angle.valueAsNumber;
  sync();
  redraw();
});
preference.addEventListener('change', () => { if (preference.matches) wantsPlay = false; sync(); });
document.addEventListener('visibilitychange', sync);
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(svg);
sync();
redraw();

const spectrum = element<HTMLElement>(document, '#complex-spectrum');
const realPlot = mountPlot(element(document, '#component-real'), 'Real projection of the selected spectral line contribution');
const imaginaryPlot = mountPlot(element(document, '#component-imag'), 'Imaginary projection of the selected spectral line contribution');
spectrum.addEventListener('spectral-selection', (event) => {
  const { omega, value, label: name } = (event as CustomEvent<{ omega: number; value: Complex; label: string }>).detail;
  const window = { x: [0, 0.75] as const, y: [-1.1, 1.1] as const, xLabel: 't (s)' };
  realPlot.update({ ...window, traces: [{ className: 'plot-blue',
    evaluate: (t) => (value.re * Math.cos(omega * t) - value.im * Math.sin(omega * t)) / tau }] });
  imaginaryPlot.update({ ...window, traces: [{ className: 'plot-orange',
    evaluate: (t) => (value.re * Math.sin(omega * t) + value.im * Math.cos(omega * t)) / tau }] });
  element(document, '#component-note').textContent = 'Selected component ' + name + '. These are its two time-domain projections.';
});
mountSpectrum(spectrum);
