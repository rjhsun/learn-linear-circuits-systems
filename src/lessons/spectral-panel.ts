import '../renderer-review.css';
import { magnitude, phase, scale, tau } from '../math/complex';
import type { Complex } from '../math/complex';
import type { SpectrumData } from '../math/transforms';
import { pickDensityFrequency, renderSpectrum, sampleDensity } from '../renderers/complex-spectrum';
import type { Spectrum, SpectrumView } from '../renderers/complex-spectrum';
import { mountOrthographicStage } from '../visualization/orthographic-stage';
import type { StageFrame } from '../visualization/orthographic-stage';
import { displayNumber, element } from './dom';

export const frequencyText = (omega: number, hertz: boolean) =>
  displayNumber(hertz ? omega / tau : omega) + (hertz ? ' Hz' : ' rad/s');

export function complexText(z: Complex): string {
  return displayNumber(z.re) + (z.im < -1e-10 ? ' − j' : ' + j') + displayNumber(Math.abs(z.im));
}

interface PanelOptions {
  name: string;
  onProbe?: (omega: number, value: Complex | null) => void;
  fixedLimit?: number;
  showReadout?: boolean;
}

export function mountSpectralPanel(host: HTMLElement, options: PanelOptions) {
  host.classList.add('spectral-panel');
  host.innerHTML = '<p class="visual-status panel-unavailable" hidden></p><div class="panel-body">'
    + '<div class="control-row plot-views" role="group" aria-label="Spectrum representation">'
    + '<button type="button" data-representation="complex" aria-pressed="true">Complex</button>'
    + '<button type="button" data-representation="magnitude" aria-pressed="false">Magnitude</button>'
    + '<button type="button" data-representation="phase" aria-pressed="false">Phase</button></div>'
    + '<svg class="scene" role="img" tabindex="0"></svg>'
    + '<div class="control-row camera-presets" role="group" aria-label="Spectrum camera">'
    + '<button type="button" data-view="oblique" aria-pressed="true">3D</button>'
    + '<button type="button" data-view="real" aria-pressed="false">Real</button>'
    + '<button type="button" data-view="imaginary" aria-pressed="false">Imaginary</button>'
    + '<button type="button" data-view="end" aria-pressed="false">End-on</button></div>'
    + '<div class="figure-controls panel-probe"><label class="field panel-range">Inspect frequency'
    + '<input type="range" min="-20" max="20" step=".01"></label>'
    + '<label class="field panel-lines" hidden>Inspect signed line<select></select></label>'
    + '<p class="plot-note panel-value"></p></div><details class="panel-values"><summary>Numerical details</summary><p></p></details></div>';
  const svg = element<SVGSVGElement>(host, 'svg');
  svg.setAttribute('aria-label', options.name + '. Press the arrow keys to rotate the complex view.');
  const unavailable = element<HTMLElement>(host, '.panel-unavailable');
  const body = element<HTMLElement>(host, '.panel-body');
  const rangeWrap = element<HTMLElement>(host, '.panel-range');
  const lineWrap = element<HTMLElement>(host, '.panel-lines');
  const range = element<HTMLInputElement>(rangeWrap, 'input');
  const select = element<HTMLSelectElement>(lineWrap, 'select');
  const cameraControls = element<HTMLElement>(host, '.camera-presets');
  const viewControls = element<HTMLElement>(host, '.plot-views');
  const readout = element<HTMLElement>(host, '.panel-value');
  const detail = element<HTMLElement>(host, '.panel-values p');
  element<HTMLElement>(host, '.panel-values').hidden = options.showReadout === false;
  let spectrum: Spectrum | null = null;
  let view: SpectrumView = 'complex';
  let lastFrame: StageFrame | null = null;
  let samples: ReturnType<typeof sampleDensity> = [];
  let omega = 0;
  let hertz = false;
  let lineLabel = '';

  const stage = mountOrthographicStage(svg, cameraControls, {
    rotatable: () => view === 'complex',
    render(frame) {
      lastFrame = frame;
      return { world: spectrum ? renderSpectrum(frame, spectrum, view, omega, samples) : '' };
    },
    select(point, target) {
      if (spectrum?.kind === 'lines') {
        const choice = (target as Element | null)?.closest<SVGElement>('[data-spectral-line]');
        if (choice) pick(spectrum.lines[Number(choice.dataset.spectralLine)].omega);
      } else if (spectrum && lastFrame) {
        const picked = pickDensityFrequency(lastFrame, spectrum, view, samples, point.x, point.y);
        if (picked !== null) pick(picked);
      }
    },
  });

  function pick(requested: number) {
    if (!spectrum) return;
    let value: Complex | null = null;
    if (spectrum.kind === 'lines') {
      const nearest = spectrum.lines.reduce((closest, item) =>
        Math.abs(item.omega - requested) < Math.abs(closest.omega - requested) ? item : closest);
      omega = nearest.omega;
      value = nearest.value;
      select.value = String(omega);
    } else {
      omega = Math.max(-spectrum.omegaLimit, Math.min(spectrum.omegaLimit, requested));
      range.value = String(omega);
      value = spectrum.valueAt(omega);
    }
    const displayed = frequencyText(omega, hertz);
    const type = spectrum.kind === 'lines' ? 'Weight W' : 'Spectral density';
    readout.textContent = displayed + ' · ' + (value ? type : 'Value unavailable');
    if (value) {
      const angle = phase(value);
      detail.textContent = type + ' = ' + complexText(value) + ' · magnitude ' + displayNumber(magnitude(value))
        + ' · phase ' + (angle === null ? 'undefined' : displayNumber(angle * 180 / Math.PI) + '°');
    } else detail.textContent = '';
    options.onProbe?.(omega, value);
    stage.invalidate();
  }

  function set(data: SpectrumData, limit: number, useHz = false, request = omega) {
    hertz = useHz;
    if (data.kind === 'unavailable' || (data.kind === 'lines' && !data.terms.length)) {
      spectrum = null;
      body.hidden = true;
      unavailable.hidden = false;
      unavailable.textContent = data.kind === 'unavailable' ? data.reason : 'No spectral lines lie in this window.';
      options.onProbe?.(omega, null);
      return;
    }
    unavailable.hidden = true;
    body.hidden = false;
    const displayLimit = Math.max(0.2, limit);
    if (data.kind === 'lines') {
      const lines = data.terms.map((item) => ({
        omega: item.omega,
        value: scale(item.coefficient, tau),
        label: data.terms.length > 8 ? '' : displayNumber(item.omega / (hertz ? tau : 1)),
      }));
      const choices = data.terms.map((item) => item.omega).join(',') + hertz;
      if (lineLabel !== choices) {
        const options = lines.map((item) => {
          const option = document.createElement('option');
          option.value = String(item.omega);
          option.textContent = frequencyText(item.omega, hertz);
          return option;
        });
        select.replaceChildren(...options);
        lineLabel = choices;
      }
      spectrum = {
        kind: 'lines',
        omegaLimit: Math.max(displayLimit, ...lines.map((line) => 1.07 * Math.abs(line.omega))),
        valueLimit: options.fixedLimit ?? Math.max(0.5, ...lines.map((line) => magnitude(line.value))),
        lines,
      };
      samples = [];
      rangeWrap.hidden = true;
      lineWrap.hidden = false;
    } else {
      const domain = {
        kind: 'density' as const, omegaLimit: displayLimit, valueLimit: 1, valueAt: data.at,
        knots: data.knots, breaks: data.breaks,
      };
      samples = sampleDensity(domain);
      const maximum = Math.max(0.1, ...samples.map(({ value }) => value ? magnitude(value) : 0));
      spectrum = { ...domain, valueLimit: options.fixedLimit ?? maximum * 1.04 };
      range.min = String(-displayLimit);
      range.max = String(displayLimit);
      rangeWrap.hidden = false;
      lineWrap.hidden = true;
    }
    pick(request);
  }

  viewControls.addEventListener('click', (event) => {
    const choice = (event.target as Element).closest<HTMLButtonElement>('[data-representation]');
    if (!choice) return;
    view = choice.dataset.representation as SpectrumView;
    svg.dataset.spectrumView = view;
    for (const button of viewControls.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button === choice));
    cameraControls.hidden = view !== 'complex';
    stage.invalidate();
  });
  range.addEventListener('input', () => pick(range.valueAsNumber));
  select.addEventListener('change', () => pick(Number(select.value)));
  return { set, pick, frequency: () => omega };
}
