import { tau } from '../math/complex';
import { complexExponential, renderHelixCursor, renderHelixTrack, sampleHelix } from '../renderers/complex-helix';
import { renderEulerEndOn } from '../renderers/euler-addition';
import { helixExample } from '../renderers/review-models';
import type { ViewSize } from '../visualization/orthographic';
import { mountOrthographicStage } from '../visualization/orthographic-stage';
import type { StageFrame } from '../visualization/orthographic-stage';
import { element } from './dom';

type Wave = 'cosine' | 'sine';

function sampleCycle(wave: Wave) {
  return sampleHelix({ ...helixExample(wave, tau, 0), duration: 1 });
}

export function mountEulerFormula(root: HTMLElement) {
  const helices = element<SVGSVGElement>(root, '#euler-helices');
  const endOn = element<SVGSVGElement>(root, '#euler-end-on');
  const sumName = element<HTMLElement>(root, '[data-euler-sum]');
  const clock = element<HTMLInputElement>(root, '#euler-time');
  const play = element<HTMLButtonElement>(root, '#euler-play');
  const buttons = root.querySelectorAll<HTMLButtonElement>('button[data-euler-wave]');
  const identities = root.querySelectorAll<HTMLElement>('[data-euler-identity]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let endOnSize: ViewSize | null = null;
  let time = clock.valueAsNumber;
  let geometry = sampleCycle('cosine');
  let wantsPlay = !motion.matches;
  let visible = false;
  let frame = 0;
  let previous: number | null = null;
  let drawnTrack: { frame: StageFrame; geometry: typeof geometry; html: string } | null = null;
  let endOnMarkup = '';

  const stage = mountOrthographicStage(helices, element(root, '#euler-camera'), {
    render(view) {
      if (!drawnTrack || drawnTrack.frame !== view || drawnTrack.geometry !== geometry) {
        drawnTrack = { frame: view, geometry, html: renderHelixTrack(view, geometry) };
      }
      if (endOnSize) {
        const [positive, negative] = geometry.scene.components;
        const markup = renderEulerEndOn(endOnSize, complexExponential(positive, time), complexExponential(negative, time));
        if (endOnMarkup !== markup) {
          endOnMarkup = markup;
          endOn.innerHTML = markup;
        }
      }
      return { world: drawnTrack.html, overlay: renderHelixCursor(view, geometry, time) };
    },
  });

  function renderTime() {
    const value = time.toFixed(2);
    if (Number(value) !== clock.valueAsNumber) clock.value = value;
    const timeLabel = Math.round(time * 100) + ' percent of a cycle';
    if (clock.getAttribute('aria-valuetext') !== timeLabel) clock.setAttribute('aria-valuetext', timeLabel);
    stage.invalidate();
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
    for (const identity of identities) identity.hidden = identity.dataset.eulerIdentity !== wave;
    geometry = sampleCycle(wave);
    sumName.textContent = wave === 'cosine' ? 'Cosine sum' : 'Sine sum';
    helices.setAttribute('aria-label', 'Two counter-rotating helices and their real ' + wave + ' sum');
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

  new ResizeObserver(([{ contentRect: { width, height } }]) => {
    if (width <= 1 || height <= 1) return;
    endOnSize = { width, height };
    endOn.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    stage.invalidate();
  }).observe(endOn);
  syncPlayback();
}
