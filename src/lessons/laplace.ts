import { mountHelix } from '../renderers/lab-controls';
import { fitLaplaceHelix } from '../renderers/complex-helix';
import { makeSignal, signalSpectrum } from '../math/signals';
import { mountPlot, plotCoordinates } from '../visualization/lesson-plot';
import type { XY } from '../visualization/lesson-plot';
import { mountRocPlane } from '../visualization/roc-plane';
import { displayNumber, element, showValue } from './dom';
import { renderMathText } from './math-text';
import { mountSpectralPanel } from './spectral-panel';

mountHelix(element(document, '#complex-helix'), fitLaplaceHelix);

const root = element<HTMLElement>(document, '#weighted-step');
const sigma = element<HTMLInputElement>(root, '#slice-sigma');
const end = element<HTMLInputElement>(root, '#step-window');
const sigmaValue = element<HTMLOutputElement>(root, '#slice-sigma-value');
const endValue = element<HTMLOutputElement>(root, '#step-window-value');
const weightStatus = element<HTMLElement>(root, '#step-weight-status');
const areaValue = element<HTMLElement>(root, '#step-area-value');
const limitStatus = element<HTMLElement>(root, '#step-limit-status');
const slice = element<HTMLDetailsElement>(root, '#step-frequency-slice');
const step = makeSignal('step');
const original = (t: number) => step.at(t).re;
const duration = Number(end.max);
const timeDomain = [-0.6, duration] as const;
const signalRange = [-0.1, 1.6] as const;
const areaRange = [0, duration * 1.08] as const;
const timeAxis = { x: timeDomain, xLabel: 't (s)' };
const input = mountPlot(element(root, '#laplace-step-input'), 'Original unit step');
const weighted = mountPlot(element(root, '#step-weights'), 'Contributions to the Laplace integral at zero frequency');
const accumulation = mountPlot(element(root, '#step-accumulation'), 'Running area of the Laplace integrand');
const spectrum = mountSpectralPanel(element(root, '#laplace-spectrum'),
  { name: 'Complex spectrum of the selected Laplace slice' });
const plane = mountRocPlane(element(root, '#roc-plane'), [Number(sigma.min), Number(sigma.max)], (value) => {
  sigma.value = String(value);
  updateWeight();
});

input.update({ ...timeAxis, y: signalRange, traces: [{ evaluate: original, breaks: step.breaks, className: 'plot-neutral' }] });

function drawIntegral() {
  const rate = sigma.valueAsNumber;
  const stop = end.valueAsNumber;
  const finiteLimit = rate > 0 ? 1 / rate : null;
  const integrate = (t: number) => rate === 0 ? t : -Math.expm1(-rate * t) / rate;
  const integrand = (t: number) => original(t) * Math.exp(-rate * t);

  const strips = Array.from({ length: Math.ceil(stop) }, (_, start) => {
    const right = Math.min(start + 1, stop);
    const points: XY[] = [[start, 0]];
    for (let i = 0; i <= 20; i++) {
      const t = start + (right - start) * i / 20;
      points.push([t, integrand(t)]);
    }
    points.push([right, 0]);
    return { points, className: start % 2 ? 'step-area-strip step-area-strip-alt' : 'step-area-strip' };
  });
  weighted.update({ ...timeAxis, y: signalRange, cursor: stop, areas: strips,
    traces: [{ evaluate: integrand, breaks: step.breaks, className: 'plot-blue' }] });

  const total = integrate(stop);
  const observed = (evaluate: (time: number) => number) => (t: number) => t >= 0 && t <= stop ? evaluate(t) : null;
  const breaks = [0, stop];
  accumulation.update({
    ...timeAxis, y: areaRange, cursor: stop,
    level: finiteLimit !== null && finiteLimit <= areaRange[1] ? { value: finiteLimit, label: 'Limit' } : undefined,
    traces: [
      ...(rate === 0 ? [] : [{ className: 'plot-reference', evaluate: observed((t) => t), breaks }]),
      { className: 'plot-blue', evaluate: observed(integrate), breaks },
    ],
  });
  accumulation.svg.setAttribute('aria-label', 'Running area through ' + displayNumber(stop) + ' seconds. Area '
    + (rate === 0 || stop === 0 ? '' : 'approximately ') + displayNumber(total)
    + (finiteLimit === null ? '. No finite limit.' : '. Approaches ' + displayNumber(finiteLimit) + '.'));

  areaValue.textContent = 'Area ' + displayNumber(total) + ' · '
    + (finiteLimit === null ? 'No finite limit' : 'Limit ' + displayNumber(finiteLimit));
  showValue(end, endValue, displayNumber(stop) + ' s');
}

function drawSlice() {
  if (!slice.open) return;
  const rate = sigma.valueAsNumber;
  const maxOmega = 11;
  plane.update(step.laplace!.roc, rate);
  spectrum.set(rate === 0
    ? { kind: 'unavailable', reason: String.raw`The step has no ordinary Fourier integral at \(\sigma=0\).` }
    : signalSpectrum(step, 'laplace', rate, maxOmega), maxOmega);
}

function updateWeight() {
  const rate = sigma.valueAsNumber;
  showValue(sigma, sigmaValue, displayNumber(rate) + ' s⁻¹');
  const label = rate > 0 ? 'Finite limit' : 'No finite limit';
  if (limitStatus.textContent !== label) limitStatus.textContent = label;
  const clipped = Math.exp(-rate * duration) > signalRange[1];
  weightStatus.textContent = clipped ? 'The rising integrand exceeds the plot range.' : '';
  weightStatus.hidden = !clipped;
  drawIntegral();
  drawSlice();
}

function enableObservationDrag(svg: SVGSVGElement) {
  const moveEnd = (event: PointerEvent) => {
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const axis = plotCoordinates(svg, timeDomain, signalRange);
    const fraction = (point.x - axis.left) / (axis.right - axis.left);
    const time = timeDomain[0] + fraction * (timeDomain[1] - timeDomain[0]);
    end.value = String(time);
    drawIntegral();
  };
  svg.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || !(event.target as Element).classList.contains('plot-cursor-hit')) return;
    svg.setPointerCapture(event.pointerId);
    moveEnd(event);
  });
  svg.addEventListener('pointermove', (event) => {
    if (svg.hasPointerCapture(event.pointerId)) moveEnd(event);
  });
}

for (const plot of [weighted, accumulation]) enableObservationDrag(plot.svg);
end.addEventListener('input', drawIntegral);
sigma.addEventListener('input', updateWeight);
slice.addEventListener('toggle', drawSlice);
updateWeight();
