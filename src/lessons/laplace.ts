import 'katex/dist/katex.min.css';
import { mountHelix } from '../renderers/lab-controls';
import { makeSignal, signalSpectrum } from '../math/signals';
import { mountPlot } from '../visualization/lesson-plot';
import { mountRocPlane } from '../visualization/roc-plane';
import { controls, displayNumber, element } from './dom';
import { mountSpectralPanel } from './spectral-panel';

mountHelix(element(document, '#complex-helix'));

const root = element<HTMLElement>(document, '#weighted-step');
const sigma = element<HTMLInputElement>(root, '#slice-sigma');
const step = makeSignal('step');
const time = mountPlot(element(root, '#step-weights'), 'The unit step and an exponential weighting of the same signal');
const spectrum = mountSpectralPanel(element(root, '#laplace-spectrum'), { name: 'Complex density of the selected vertical slice' });
const plane = mountRocPlane(element(root, '#roc-plane'), [-1, 2.5], (value) => {
  sigma.value = String(value);
  draw();
});

function draw() {
  const value = sigma.valueAsNumber;
  element<HTMLOutputElement>(root, '#slice-sigma-value').value = displayNumber(value) + ' s⁻¹';
  time.update({ x: [-0.6, 2.4], y: [-0.15, 2.5], xLabel: 't (s)', traces: [
    { className: 'plot-reference', evaluate: (t) => step.at(t).re, breaks: step.breaks },
    { className: 'plot-blue', evaluate: (t) => step.at(t).re * Math.exp(-value * t), breaks: step.breaks },
  ] });
  plane.update(step.laplace!.roc, value);
  spectrum.set(signalSpectrum(step, 'laplace', value, 11), 11);
  element(root, '#slice-status').textContent = value > 0
    ? 'This slice is inside the ROC. Its complex density is 1/(σ + jω). The spectrum is scaled to fit the selected slice.'
    : value === 0 ? 'The imaginary axis is on the boundary. The step has no ordinary Fourier integral there.'
      : 'The weighted step grows. This slice is outside the ROC.' + (Math.exp(-value * 2.4) > 2.5 ? ' The growing trace leaves the plot.' : '');
}
controls(root, draw);
