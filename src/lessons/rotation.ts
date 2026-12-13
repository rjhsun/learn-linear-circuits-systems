import 'katex/dist/katex.min.css';
import { tau } from '../math/complex';
import type { Complex } from '../math/complex';
import { mountHelix, mountSpectrum } from '../renderers/lab-controls';
import { mountPlot } from '../visualization/lesson-plot';
import { arrowHead, circle, label, line, pathData, pixel } from '../visualization/scene-svg';
import { element } from './dom';

mountHelix(element(document, '#complex-helix'));

const quadrature = element<HTMLElement>(document, '#quadrature');
const angle = element<HTMLInputElement>(quadrature, '#carousel-angle');
const showRotation = element<HTMLInputElement>(quadrature, '#show-rotation');
const orthogonal = element<HTMLInputElement>(quadrature, '#show-quadrature');
const play = element<HTMLButtonElement>(quadrature, '#carousel-play');
const svg = element<SVGSVGElement>(quadrature, '#carousel');
const status = element<HTMLElement>(quadrature, '#rotation-status');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
let size = { width: 0, height: 0 };
let direction = 1;
let position = angle.valueAsNumber;
let wantsPlay = !preference.matches;
let visible = false;
let frame = 0;
let previous = 0;

function redraw() {
  const { width, height } = size;
  if (!width || !height) return;
  const overhead = orthogonal.checked;
  const center = { x: width / 2 - Math.min(width * 0.075, 40), y: overhead ? height * 0.43 : 45 };
  const radius = Math.min(width * 0.235, 82);
  const sideY = height - 37;
  const orthogonalX = center.x + radius + 33;
  const phase = direction * tau * position;
  const onOrbit = (theta: number) => ({
    x: center.x + radius * Math.cos(theta),
    y: center.y - radius * Math.sin(theta),
  });
  const point = onOrbit(phase);
  const sidePoint = { x: point.x, y: sideY };
  const orthogonalPoint = { x: orthogonalX, y: point.y };

  let markup = '';
  if (showRotation.checked) {
    const source = overhead ? point : { x: point.x, y: center.y };
    markup += '<g class="observer-rotation">';
    if (overhead) {
      const arcStart = onOrbit(phase - direction * 0.52);
      const sweep = direction > 0 ? '0' : '1';
      markup += circle(center, radius, 'observer-orbit')
        + line(center, point, 'observer-arm')
        + '<path class="observer-turn" d="' + pathData([arcStart]) + 'A' + pixel(radius) + ' ' + pixel(radius)
        + ' 0 0 ' + sweep + ' ' + pixel(point.x) + ' ' + pixel(point.y) + '"/>'
        + arrowHead(onOrbit(phase - direction * 0.24), point, 8, 'observer-arrow')
        + line(source, orthogonalPoint, 'observer-guide orthogonal');
    } else {
      markup += line({ x: center.x - radius, y: center.y }, { x: center.x + radius, y: center.y }, 'observer-orbit')
        + circle(source, 5.5, 'observer-rotor')
        + label({ x: center.x, y: center.y - 19 }, 'Rotation · edge-on', 'observer-label');
    }
    markup += line(source, sidePoint, 'observer-guide') + '</g>';
  }
  markup += '<g data-observer="side">'
    + line({ x: center.x - radius, y: sideY }, { x: center.x + radius, y: sideY }, 'observer-axis')
    + circle(sidePoint, 6.5, 'observer-point')
    + label({ x: center.x, y: sideY + 24 }, 'Observer 1 · side view', 'observer-label') + '</g>';
  if (overhead) {
    const marker = [
      { x: orthogonalX, y: point.y - 7 }, { x: orthogonalX + 7, y: point.y },
      { x: orthogonalX, y: point.y + 7 }, { x: orthogonalX - 7, y: point.y },
    ];
    markup += '<g data-observer="orthogonal">'
      + line({ x: orthogonalX, y: center.y - radius }, { x: orthogonalX, y: center.y + radius }, 'observer-axis')
      + '<path class="observer-point orthogonal" d="' + pathData(marker) + 'Z"/>'
      + label({ x: orthogonalX, y: Math.max(19, center.y - radius - 12) }, 'Observer 2', 'observer-label') + '</g>';
  }
  svg.innerHTML = markup;
  const sliderValue = position.toFixed(2);
  if (Number(sliderValue) !== angle.valueAsNumber) angle.value = sliderValue;
  const relativeTime = Math.round(position * 100) + ' percent of a cycle';
  if (angle.getAttribute('aria-valuetext') !== relativeTime) angle.setAttribute('aria-valuetext', relativeTime);
}

function updateViews() {
  svg.classList.toggle('is-overhead', orthogonal.checked);
  const observers = orthogonal.checked ? 'Both observer projections' : "First observer's side view";
  const rotation = orthogonal.checked
    ? (direction > 0 ? 'Counterclockwise rotation' : 'Clockwise rotation')
    : 'Edge-on rotation';
  svg.setAttribute('aria-label', showRotation.checked ? rotation + ' · ' + observers : observers);
  redraw();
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

element(quadrature, '#reverse-rotation').addEventListener('click', () => {
  direction *= -1;
  updateViews();
  status.textContent = orthogonal.checked
    ? 'Rotation reversed. The first projection stays the same. The orthogonal projection mirrors.'
    : 'Rotation reversed. The first projection stays the same.';
});
orthogonal.addEventListener('change', updateViews);
showRotation.addEventListener('change', updateViews);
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
new ResizeObserver(([entry]) => {
  size = entry.contentRect;
  svg.setAttribute('viewBox', '0 0 ' + size.width + ' ' + size.height);
  redraw();
}).observe(svg);
sync();
updateViews();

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
  element(document, '#component-note').textContent = 'Selected line ' + name;
});
mountSpectrum(spectrum);
