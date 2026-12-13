import '../renderer-review.css';
import { magnitude, phase } from '../math/complex';
import type { Complex } from '../math/complex';
import { mountOrthographicStage } from '../visualization/orthographic-stage';
import type { StageFrame } from '../visualization/orthographic-stage';
import { sampleHelix, renderHelixCursor, renderHelixTrack } from './complex-helix';
import { pickDensityFrequency, renderSpectrum, sampleDensity, spectrumPlanePoint } from './complex-spectrum';
import type { SpectrumView } from './complex-spectrum';
import { helixExample, spectrumExample } from './review-models';
import type { HelixExample, SpectrumExample } from './review-models';
import { mountSpectrumToneControls } from './spectrum-tone-controls';

function element<T extends Element>(root: ParentNode, selector: string): T {
  const result = root.querySelector<T>(selector);
  if (!result) throw new Error('Missing renderer control ' + selector);
  return result;
}

const count = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
const format = (value: number) => count.format(Math.abs(value) < 1e-9 ? 0 : value).replace('-', '−');
function complexText({ re, im }: Complex, unit = 1): string {
  const symbol = unit === Math.PI ? 'π' : '';
  const number = (v: number) => symbol && Math.abs(v - unit) < 1e-12 ? symbol : format(v / unit) + symbol;
  const real = re === 0 ? '' : (re < 0 ? '−' : '') + number(Math.abs(re));
  if (im === 0) return real || '0';
  const sign = im < 0 ? '−' : '+';
  const separator = real ? ' ' + sign + ' ' : im < 0 ? sign : '';
  return real + separator + 'j' + number(Math.abs(im));
}

export function mountSpectrum(root: HTMLElement) {
  const exampleSelect = root.querySelector<HTMLSelectElement>('#spectrum-example');
  const exampleButtons = [...root.querySelectorAll<HTMLButtonElement>('#spectrum-signals button')];
  const svg = element<SVGSVGElement>(root, 'svg.scene');
  const presetGroup = element<HTMLElement>(root, '.camera-presets');
  const viewGroup = element<HTMLElement>(root, '#spectrum-views');
  const stateNote = element<HTMLElement>(root, '#spectrum-state');
  const review = exampleSelect ? {
    lines: element<HTMLElement>(root, '#spectral-lines'),
    values: element<HTMLElement>(root, '#spectrum-values'),
    pulse: element<HTMLElement>(root, '#pulse-controls'),
    width: element<HTMLInputElement>(root, '#pulse-width'),
    delay: element<HTMLInputElement>(root, '#pulse-delay'),
    probe: element<HTMLInputElement>(root, '#spectral-probe'),
    probeControl: element<HTMLElement>(root, '#spectral-probe-control'),
    readout: element<HTMLElement>(root, '#spectrum-readout'),
    hint: element<HTMLElement>(root, '#spectrum-gesture'),
    meaning: element<HTMLElement>(root, '#spectrum-meaning'),
  } : null;

  const initialExample = (exampleSelect?.value
    ?? exampleButtons.find((button) => button.getAttribute('aria-pressed') === 'true')?.value
    ?? 'complex') as SpectrumExample;
  function loadExample(example: SpectrumExample) {
    return spectrumExample(example, review?.width.valueAsNumber ?? 0.75, review?.delay.checked ?? true);
  }
  let spectrum = loadExample(initialExample);
  let selected = 2 * Math.PI;
  let view: SpectrumView = 'complex';
  let samples: ReturnType<typeof sampleDensity> = [];
  let lastFrame: StageFrame | null = null;
  let lineButtons: HTMLButtonElement[] = [];
  const toneHost = root.querySelector<HTMLElement>('#spectrum-tone-controls');
  const toneControls = toneHost ? mountSpectrumToneControls(toneHost, (next, omega) => {
    spectrum = next;
    choose(omega);
  }) : null;

  function setStateNote(text: string) {
    if (stateNote.textContent !== text) stateNote.textContent = text;
  }

  const stage = mountOrthographicStage(svg, presetGroup, {
    rotatable: () => view === 'complex',
    render(frame) {
      lastFrame = frame;
      const entry = spectrum.kind === 'lines' ? spectrum.lines.find((line) => line.omega === selected) : null;
      if (entry && magnitude(entry.value) === 0) {
        setStateNote('Zero weight. Phase is undefined.');
      } else if (entry && view === 'complex') {
        const start = frame.project(spectrumPlanePoint(spectrum, selected, { re: 0, im: 0 }));
        const tip = frame.project(spectrumPlanePoint(spectrum, selected, entry.value));
        const across = frame.project([1.65, 0, 0]);
        const other = frame.project([-1.65, 0, 0]);
        const collapsed = spectrum.kind === 'lines' && spectrum.lines.length > 1
          && Math.hypot(across.x - other.x, across.y - other.y) < 26;
        const edge = Math.hypot(tip.x - start.x, tip.y - start.y) < 7;
        const overlapHint = review ? 'Select by signed label when arrows overlap.' : 'Rotate to separate the lines.';
        setStateNote(edge ? 'This nonzero vector is viewed edge-on.' : collapsed ? overlapHint : '');
      } else {
        setStateNote('');
      }
      return { world: renderSpectrum(frame, spectrum, view, selected, samples) };
    },
    select(point, target) {
      if (spectrum.kind === 'lines') {
        const mark = (target as Element | null)?.closest<SVGElement>('[data-spectral-line]');
        const entry = mark ? spectrum.lines[Number(mark.dataset.spectralLine)] : null;
        if (entry) choose(entry.omega);
      } else if (lastFrame) {
        const omega = pickDensityFrequency(lastFrame, spectrum, view, samples, point.x, point.y);
        if (omega !== null) choose(omega);
      }
    },
  });
  if (toneControls) svg.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || spectrum.kind !== 'lines' || spectrum.lines.length < 2) return;
    const other = spectrum.lines.find((line) => line.omega !== selected);
    if (other) {
      event.preventDefault();
      choose(other.omega);
    }
  });

  function choose(omega: number) {
    // The slider and plot share one continuous probe even after a click between steps.
    if (spectrum.kind === 'density' && review) {
      review.probe.value = String(omega);
      selected = review.probe.valueAsNumber;
    } else {
      selected = omega;
    }
    for (const button of lineButtons) button.setAttribute('aria-pressed', String(Number(button.value) === selected));
    const entry = spectrum.kind === 'lines' ? spectrum.lines.find((line) => line.omega === selected) : null;
    if (entry && toneControls) {
      toneControls.select(entry.omega);
      const shortcuts = spectrum.kind === 'lines' && spectrum.lines.length > 1;
      svg.setAttribute('aria-label', 'Complex spectrum plot. Selected ' + entry.label
        + (shortcuts ? '. Press Enter to switch lines.' : '.'));
      if (shortcuts) svg.setAttribute('aria-keyshortcuts', 'Enter');
      else svg.removeAttribute('aria-keyshortcuts');
    }
    if (review) {
      const value = spectrum.kind === 'density' ? spectrum.valueAt(selected) : entry?.value;
      review.readout.textContent = entry ? entry.label + '   ·   W = ' + complexText(entry.value, Math.PI)
        : value ? 'ω = ' + format(selected) + ' rad/s   ·   X = ' + complexText(value)
        : 'Sample unavailable';
      if (value) {
        const angle = phase(value);
        const numericValue = entry ? ' · W = ' + complexText(value) : '';
        review.values.textContent = 'ω ' + format(selected) + ' rad/s' + numericValue + ' · magnitude ' + format(magnitude(value))
          + ' · phase ' + (angle === null ? 'undefined' : format(angle * 180 / Math.PI) + '°');
      } else {
        review.values.textContent = '';
      }
    }
    stage.invalidate();
  }

  function setExample(example: SpectrumExample) {
    spectrum = loadExample(example);
    if (toneControls && spectrum.kind === 'lines') spectrum = toneControls.reset(spectrum);
    for (const button of exampleButtons) button.setAttribute('aria-pressed', String(button.value === example));
    const density = spectrum.kind === 'density';
    if (review) {
      review.lines.hidden = density;
      review.lines.replaceChildren();
      review.probeControl.hidden = !density;
      review.pulse.hidden = !density;
      review.meaning.textContent = density
        ? 'Trace the density curve and its shaded surface.'
        : 'Impulse weights W = 2πC · Blue +ω · Orange −ω';
    }
    lineButtons = [];
    if (spectrum.kind === 'lines') {
      samples = [];
      if (review) {
        for (const entry of spectrum.lines) {
          const button = document.createElement('button');
          button.type = 'button';
          button.value = String(entry.omega);
          button.textContent = entry.label;
          button.className = entry.omega < 0 ? 'negative-button' : 'positive-button';
          button.addEventListener('click', () => choose(Number(button.value)));
          review.lines.append(button);
          lineButtons.push(button);
        }
      }
      choose(spectrum.lines.find((line) => line.omega > 0)?.omega ?? spectrum.lines[0].omega);
    } else {
      samples = sampleDensity(spectrum);
      if (review) {
        review.probe.min = String(-spectrum.omegaLimit);
        review.probe.max = String(spectrum.omegaLimit);
      }
      choose(3.5);
    }
  }

  viewGroup.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-spectrum-view]');
    if (!button) return;
    view = button.dataset.spectrumView as SpectrumView;
    svg.dataset.spectrumView = view;
    for (const item of viewGroup.querySelectorAll('button')) item.setAttribute('aria-pressed', String(item === button));
    presetGroup.hidden = view !== 'complex';
    if (review) review.hint.hidden = view !== 'complex';
    stage.invalidate();
  });
  for (const button of exampleButtons) {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') !== 'true') setExample(button.value as SpectrumExample);
    });
  }
  if (exampleSelect && review) {
    function updatePulse() {
      spectrum = loadExample('pulse');
      if (spectrum.kind === 'density') samples = sampleDensity(spectrum);
      choose(selected);
    }
    const widthOutput = element<HTMLOutputElement>(review.pulse, 'output');
    review.probe.addEventListener('input', () => choose(review.probe.valueAsNumber));
    exampleSelect.addEventListener('change', () => setExample(exampleSelect.value as SpectrumExample));
    review.width.addEventListener('input', () => {
      widthOutput.value = format(review.width.valueAsNumber) + ' s';
      updatePulse();
    });
    review.delay.addEventListener('change', updatePulse);
  }
  setExample(initialExample);
}

export function mountHelix(root: HTMLElement) {
  const svg = element<SVGSVGElement>(root, 'svg.scene');
  const example = element<HTMLSelectElement>(root, '#helix-example');
  const rate = element<HTMLInputElement>(root, '#helix-omega');
  const damping = element<HTMLInputElement>(root, '#helix-sigma');
  const sigmaControls = element<HTMLElement>(root, '#sigma-controls');
  const clock = element<HTMLInputElement>(root, '#helix-time');
  const clockText = element<HTMLOutputElement>(root, '#helix-time-value');
  const rateText = element<HTMLOutputElement>(root, '#helix-omega-value');
  const sigmaText = element<HTMLOutputElement>(root, '#helix-sigma-value');
  const play = element<HTMLButtonElement>(root, '#helix-play');
  const legend = element<HTMLElement>(root, '#helix-key');
  const hint = element<HTMLElement>(root, '#helix-meaning');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let seconds = clock.valueAsNumber;
  let geometry = sampleHelix(helixExample('positive', rate.valueAsNumber * Math.PI, damping.valueAsNumber));
  let wantsPlay = !motion.matches;
  let visible = false;
  let timer = 0;
  let previousMs: number | null = null;

  let drawnTrack: { frame: StageFrame; geometry: typeof geometry; html: string } | null = null;
  const stage = mountOrthographicStage(svg, element(root, '.camera-presets'), {
    render(frame) {
      if (!drawnTrack || drawnTrack.frame !== frame || drawnTrack.geometry !== geometry) {
        drawnTrack = { frame, geometry, html: renderHelixTrack(frame, geometry) };
      }
      return { world: drawnTrack.html, overlay: renderHelixCursor(frame, geometry, seconds) };
    },
  });

  function paintClock() {
    const time = seconds.toFixed(2);
    clock.value = time;
    if (clockText.value !== time + ' s') clockText.value = time + ' s';
    stage.invalidate();
  }

  function tick(now: number) {
    timer = 0;
    if (previousMs !== null) {
      seconds = (seconds + Math.min(50, now - previousMs) * 0.00053) % geometry.scene.duration;
      paintClock();
    }
    previousMs = now;
    syncPlayback();
  }

  function syncPlayback() {
    const playing = wantsPlay && visible && !document.hidden;
    const action = wantsPlay ? 'Pause' : 'Play';
    if (svg.dataset.playing !== String(playing)) svg.dataset.playing = String(playing);
    if (play.textContent !== action) play.textContent = action;
    if (playing) {
      if (!timer) timer = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(timer);
      timer = 0;
      previousMs = null;
    }
  }

  function setExample() {
    const mode = example.value as HelixExample;
    sigmaControls.hidden = mode !== 'laplace';
    rate.min = mode === 'laplace' ? '0' : '0.25';
    geometry = sampleHelix(helixExample(mode, rate.valueAsNumber * Math.PI, damping.valueAsNumber));
    const pair = geometry.scene.showSum;
    for (const item of legend.querySelectorAll<HTMLElement>('[data-part]')) {
      item.hidden = item.dataset.part === 'sum' ? !pair : !pair && item.dataset.part !== (mode === 'negative' ? 'negative' : 'positive');
    }
    hint.textContent = pair ? 'Compare both helices with the real sum.'
      : mode === 'laplace' ? 'Change the growth rate on a shared scale.'
      : 'Reverse rotation. Compare the real view.';
    rateText.value = format(rate.valueAsNumber * Math.PI) + ' rad/s';
    sigmaText.value = format(damping.valueAsNumber) + ' s⁻¹';
    stage.invalidate();
  }

  play.addEventListener('click', () => {
    wantsPlay = !wantsPlay;
    syncPlayback();
  });
  clock.addEventListener('input', () => {
    wantsPlay = false;
    seconds = clock.valueAsNumber;
    syncPlayback();
    paintClock();
  });
  for (const slider of [rate, damping]) slider.addEventListener('input', setExample);
  example.addEventListener('change', setExample);
  element(root, '#pure-rotation').addEventListener('click', () => {
    damping.value = '0';
    if (rate.valueAsNumber === 0) rate.value = '1.5';
    setExample();
  });
  element(root, '#pure-exponential').addEventListener('click', () => {
    rate.value = '0';
    if (damping.valueAsNumber === 0) damping.value = '-0.24';
    setExample();
  });
  motion.addEventListener('change', () => {
    if (motion.matches) wantsPlay = false;
    syncPlayback();
  });
  document.addEventListener('visibilitychange', syncPlayback);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncPlayback();
  }).observe(svg);
  setExample();
  paintClock();
  syncPlayback();
}
