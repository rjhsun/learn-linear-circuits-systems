import { magnitude } from '../math/complex';
import type { SpectrumData } from '../math/transforms';
import { pickDensityFrequency, renderSpectrum } from '../renderers/complex-spectrum';
import { mountOrthographicStages } from '../visualization/orthographic-stage';
import type { StageFrame } from '../visualization/orthographic-stage';
import { displayNumber, element } from './dom';
import { renderMathText } from './math-text';
import { prepareSpectrum } from './spectral-panel';

type PreparedSpectrum = Exclude<ReturnType<typeof prepareSpectrum>, { reason: string }>;

export function mountCalculatorSpectra(root: HTMLElement, onProbe: (omega: number) => void) {
  const presets = element<HTMLElement>(root, '#calculator-camera');
  const status = element<HTMLElement>(root, '#calculator-spectrum-status');
  const stepper = element<HTMLElement>(root, '#calc-frequency');
  const readout = element<HTMLOutputElement>(root, '#calc-frequency-value');
  let omega = 0;
  let sampledLimit = 0;

  const views = ['#calc-spectrum', '#calc-output-spectrum', '#calculator-system-spectrum'].map((selector) => {
    const plot = element(root, selector);
    return {
      svg: element<SVGSVGElement>(plot, 'svg'),
      unavailable: element<HTMLElement>(plot, '.panel-unavailable'),
      prepared: null as PreparedSpectrum | null,
      frame: null as StageFrame | null,
    };
  });
  const signalViews = views.slice(0, 2);
  const transferView = views[2];
  const activeSpectrum = () => views[0].prepared ?? views[1].prepared ?? transferView.prepared;
  const stage = mountOrthographicStages(views.map((view) => ({
    svg: view.svg,
    options: {
      render(frame: StageFrame) {
        view.frame = frame;
        const { prepared } = view;
        return { world: prepared ? renderSpectrum(frame, prepared.spectrum, 'complex', omega, prepared.samples) : '' };
      },
      select(point, target) {
        const { prepared, frame } = view;
        if (!prepared || !frame) return;
        const { spectrum, samples } = prepared;
        if (spectrum.kind === 'lines') {
          const mark = (target as Element | null)?.closest<SVGElement>('[data-spectral-line]');
          if (mark) selectFrequency(spectrum.lines[Number(mark.dataset.spectralLine)].omega, true);
        } else {
          const picked = pickDensityFrequency(frame, spectrum, 'complex', samples, point.x, point.y);
          if (picked !== null) selectFrequency(picked, true);
        }
      },
    },
  })), presets);

  function selectFrequency(request: number, announce = false) {
    const spectrum = activeSpectrum()?.spectrum;
    if (spectrum?.kind === 'lines') {
      const nearest = spectrum.lines.reduce((closest, item) =>
        Math.abs(item.omega - request) < Math.abs(closest.omega - request) ? item : closest);
      omega = nearest.omega;
    } else if (spectrum) {
      omega = Math.max(-spectrum.omegaLimit, Math.min(spectrum.omegaLimit, request));
    } else {
      omega = request;
    }
    let valueLimit = sampledLimit;
    for (const view of signalViews) {
      const side = view.prepared?.spectrum;
      const value = side?.kind === 'density' ? side.valueAt(omega) : null;
      if (value) valueLimit = Math.max(valueLimit, magnitude(value) * 1.04);
    }
    for (const view of signalViews) {
      if (view.prepared) view.prepared.spectrum.valueLimit = valueLimit;
    }
    stage.invalidate();
    onProbe(omega);
    readout.value = displayNumber(omega) + ' rad/s';
    if (announce) status.textContent = 'Selected frequency ' + readout.value;
  }

  function setView(view: typeof views[number], prepared: ReturnType<typeof prepareSpectrum> | null) {
    view.prepared = prepared && 'spectrum' in prepared ? prepared : null;
    view.svg.toggleAttribute('hidden', !view.prepared);
    view.unavailable.hidden = !prepared || !('reason' in prepared);
    if (prepared && 'reason' in prepared) renderMathText(view.unavailable, prepared.reason);
  }

  function moveFrequency(direction: number) {
    const active = activeSpectrum();
    if (!active) return;
    const frequencies = active.spectrum.kind === 'lines'
      ? active.spectrum.lines.map((line) => line.omega)
      : active.samples.flatMap((sample) => sample.value ? [sample.omega] : []);
    frequencies.sort((a, b) => direction * (a - b));
    const next = frequencies.find((candidate) => direction * (candidate - omega) > 1e-9);
    if (next !== undefined) selectFrequency(next, true);
  }

  function stepFrequency(event: KeyboardEvent) {
    if (event.key !== 'PageUp' && event.key !== 'PageDown') return;
    if (!activeSpectrum()) return;
    event.preventDefault();
    moveFrequency(event.key === 'PageUp' ? 1 : -1);
  }
  for (const button of stepper.querySelectorAll('button')) {
    button.addEventListener('click', () => moveFrequency(Number(button.dataset.step)));
  }
  for (const { svg } of views) svg.addEventListener('keydown', stepFrequency);

  return {
    stepFrequency,
    select: (request: number) => selectFrequency(request, true),
    set(input: SpectrumData, output: SpectrumData, transfer: SpectrumData | null, limit: number, request: number) {
      const prepared = [prepareSpectrum(input, limit), prepareSpectrum(output, limit)];
      // Both plots use the same units per world-space length, even when the system attenuates every line.
      sampledLimit = 0;
      let omegaLimit = limit;
      for (const side of prepared) {
        if ('reason' in side) continue;
        sampledLimit = Math.max(sampledLimit, side.spectrum.valueLimit);
        omegaLimit = Math.max(omegaLimit, side.spectrum.omegaLimit);
      }
      signalViews.forEach((view, index) => {
        const side = prepared[index];
        setView(view, 'reason' in side ? side : {
          ...side, spectrum: { ...side.spectrum, valueLimit: sampledLimit, omegaLimit },
        });
      });
      // H uses the same frequency axis, with its own scale for dimensionless gain.
      setView(transferView, transfer && prepareSpectrum(transfer, omegaLimit));
      presets.hidden = stepper.hidden = !activeSpectrum();
      selectFrequency(request);
    },
  };
}
