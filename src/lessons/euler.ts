import { tau } from '../math/complex';
import { complexExponential, renderHelixCursor, renderHelixTrack, sampleHelix } from '../renderers/complex-helix';
import { renderEulerEndOn } from '../renderers/euler-addition';
import { helixExample } from '../renderers/review-models';
import { cameraPresets, orthographicProjector } from '../visualization/orthographic';
import type { ViewSize } from '../visualization/orthographic';
import type { StageFrame } from '../visualization/orthographic-stage';
import { element } from './dom';

type Wave = 'cosine' | 'sine';

function sampleCycle(wave: Wave) {
  return sampleHelix({ ...helixExample(wave, tau, 0), duration: 1 });
}

export function mountEulerFormula(root: HTMLElement) {
  const helices = element<SVGSVGElement>(root, '#euler-helices');
  const tracks = element<SVGGElement>(helices, '[data-euler-tracks]');
  const cursor = element<SVGGElement>(helices, '[data-euler-cursor]');
  const endOn = element<SVGSVGElement>(root, '#euler-end-on');
  const sumName = element<HTMLElement>(root, '[data-euler-sum]');
  const clock = element<HTMLInputElement>(root, '#euler-time');
  const play = element<HTMLButtonElement>(root, '#euler-play');
  const buttons = root.querySelectorAll<HTMLButtonElement>('button[data-euler-wave]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let helixFrame: StageFrame | null = null;
  let endOnSize: ViewSize | null = null;
  let time = clock.valueAsNumber;
  let geometry = sampleCycle('cosine');
  let wantsPlay = !motion.matches;
  let visible = false;
  let frame = 0;
  let previous: number | null = null;

  function renderTracks() {
    if (helixFrame) tracks.innerHTML = renderHelixTrack(helixFrame, geometry);
  }

  function renderTime() {
    const value = time.toFixed(2);
    if (Number(value) !== clock.valueAsNumber) clock.value = value;
    const timeLabel = Math.round(time * 100) + ' percent of a cycle';
    if (clock.getAttribute('aria-valuetext') !== timeLabel) clock.setAttribute('aria-valuetext', timeLabel);
    if (helixFrame) cursor.innerHTML = renderHelixCursor(helixFrame, geometry, time);
    if (endOnSize) {
      const [positive, negative] = geometry.scene.components;
      endOn.innerHTML = renderEulerEndOn(endOnSize, complexExponential(positive, time), complexExponential(negative, time));
    }
  }

  function syncPlayback() {
    const action = motion.matches ? 'Step' : wantsPlay ? 'Pause' : 'Play';
    if (play.textContent !== action) play.textContent = action;
    if (wantsPlay && visible && !document.hidden) {
      if (!frame) frame = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = null;
    }
  }

  function tick(now: number) {
    frame = 0;
    if (previous !== null) time = (time + Math.min(now - previous, 50) / 4_800) % 1;
    previous = now;
    renderTime();
    syncPlayback();
  }

  for (const button of buttons) button.addEventListener('click', () => {
    const wave = button.dataset.eulerWave as Wave;
    if (button.getAttribute('aria-pressed') === 'true') return;
    for (const option of buttons) option.setAttribute('aria-pressed', String(option === button));
    geometry = sampleCycle(wave);
    sumName.textContent = wave === 'cosine' ? 'Cosine sum' : 'Sine sum';
    helices.setAttribute('aria-label', 'Two counter-rotating helices and their real ' + wave + ' sum');
    renderTracks();
    renderTime();
  });
  clock.addEventListener('input', () => {
    wantsPlay = false;
    syncPlayback();
    time = clock.valueAsNumber;
    renderTime();
  });
  play.addEventListener('click', () => {
    if (motion.matches) {
      time = time >= 1 ? 0 : Math.min(1, time + 0.05);
      renderTime();
    } else {
      wantsPlay = !wantsPlay;
      syncPlayback();
    }
  });
  motion.addEventListener('change', () => {
    if (motion.matches) wantsPlay = false;
    syncPlayback();
  });
  document.addEventListener('visibilitychange', syncPlayback);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncPlayback();
  }).observe(root);

  const resize = new ResizeObserver((entries) => {
    for (const { target, contentRect: { width, height } } of entries) {
      if (width <= 1 || height <= 1) continue;
      target.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      if (target === helices) {
        const size = { width, height };
        helixFrame = { ...size, preset: 'oblique', project: orthographicProjector(cameraPresets.oblique, size) };
        renderTracks();
      } else {
        endOnSize = { width, height };
      }
    }
    renderTime();
  });
  resize.observe(helices);
  resize.observe(endOn);
  syncPlayback();
}
