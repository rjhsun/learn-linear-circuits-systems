import { cameraPresets, interpolateCamera, orthographicProjector, turnCamera } from './orthographic';
import type { CameraPreset, PlanePoint, Project, ViewSize } from './orthographic';

export interface StageFrame extends ViewSize {
  project: Project;
  preset: CameraPreset | null;
}

interface StageOptions {
  render: (frame: StageFrame) => { world: string; overlay?: string };
  fitFrame?: (frame: StageFrame) => StageFrame;
  select?: (point: PlanePoint, target: EventTarget | null) => void;
  rotatable?: () => boolean;
}

export function mountOrthographicStage(svg: SVGSVGElement, presets: HTMLElement, options: StageOptions) {
  return mountOrthographicStages([{ svg, options }], presets);
}

export function mountOrthographicStages(
  stages: readonly { svg: SVGSVGElement; options: StageOptions }[],
  presets: HTMLElement,
) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const buttons = presets.querySelectorAll<HTMLButtonElement>('[data-view]');
  let preset: CameraPreset | null = 'oblique';
  let camera = cameraPresets.oblique;
  let pendingFrame = 0;
  let transition: { from: typeof camera; to: typeof camera; start: number } | null = null;
  const renderViews = stages.map(({ svg, options }) => mountView(svg, options));

  function refreshPreset() {
    for (const { svg } of stages) svg.dataset.camera = preset ?? 'custom';
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.view === preset));
  }

  function invalidate() {
    if (!pendingFrame) pendingFrame = requestAnimationFrame(draw);
  }

  function draw(now: number) {
    pendingFrame = 0;
    if (transition) {
      const p = Math.min(1, (now - transition.start) / 280);
      camera = interpolateCamera(transition.from, transition.to, p * p * (3 - 2 * p));
      if (p === 1) transition = null;
    }
    for (const render of renderViews) render();
    if (transition) invalidate();
  }

  function setPreset(next: CameraPreset) {
    preset = next;
    const target = cameraPresets[next];
    if (motion.matches) {
      transition = null;
      camera = target;
    } else {
      transition = { from: camera, to: target, start: performance.now() };
    }
    refreshPreset();
    invalidate();
  }

  function turn(x: number, y: number) {
    transition = null;
    camera = turnCamera(camera, x, y);
    if (preset !== null) {
      preset = null;
      refreshPreset();
    }
    invalidate();
  }

  presets.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-view]');
    if (button) setPreset(button.dataset.view as CameraPreset);
  });

  function mountView(svg: SVGSVGElement, options: StageOptions) {
    let size: ViewSize = { width: 1, height: 1 };
    let dragging: { id: number; x: number; y: number; active: boolean } | null = null;
    let suppressClick = false;
    let renderedView: { camera: typeof camera; size: ViewSize; frame: StageFrame } | null = null;
    let worldMarkup = '';
    let overlayMarkup = '';
    const world = document.createElementNS(svg.namespaceURI, 'g');
    const overlay = document.createElementNS(svg.namespaceURI, 'g');
    svg.append(world, overlay);

    svg.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick = false;
      if (options.rotatable?.() === false) return;
      dragging = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
    });

    svg.addEventListener('pointermove', (event) => {
      if (!dragging || dragging.id !== event.pointerId) return;
      const x = event.clientX - dragging.x;
      const y = event.clientY - dragging.y;
      if (!dragging.active) {
        if (Math.hypot(x, y) < 5) return;
        // Leave native page scrolling and pinch zoom available on touch.
        if (event.pointerType === 'touch' && Math.abs(y) >= Math.abs(x)) {
          dragging = null;
          return;
        }
        dragging.active = true;
        svg.setPointerCapture(event.pointerId);
      }
      dragging.x = event.clientX;
      dragging.y = event.clientY;
      turn(-x * 0.011, -y * 0.011);
    });

    function endDrag(event: PointerEvent) {
      if (dragging?.id !== event.pointerId) return;
      suppressClick = dragging.active;
      dragging = null;
    }

    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);
    svg.addEventListener('lostpointercapture', endDrag);
    svg.addEventListener('pointerleave', (event) => {
      if (!dragging?.active) endDrag(event);
    });
    svg.addEventListener('click', (event) => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      const bounds = svg.getBoundingClientRect();
      options.select?.({ x: event.clientX - bounds.left, y: event.clientY - bounds.top }, event.target);
    });

    svg.addEventListener('keydown', (event) => {
      if (options.rotatable?.() === false) return;
      const amount = event.shiftKey ? 0.35 : 0.13;
      const directions: Record<string, [number, number]> = {
        ArrowLeft: [amount, 0], ArrowRight: [-amount, 0],
        ArrowUp: [0, amount], ArrowDown: [0, -amount],
      };
      if (event.key === 'Home') {
        event.preventDefault();
        setPreset('oblique');
      } else if (Object.hasOwn(directions, event.key)) {
        event.preventDefault();
        turn(...directions[event.key]);
      }
    });

    new ResizeObserver(([entry]) => {
      size = { width: entry.contentRect.width, height: entry.contentRect.height };
      svg.setAttribute('viewBox', '0 0 ' + size.width + ' ' + size.height);
      invalidate();
    }).observe(svg);

    return () => {
      if (size.width <= 1 || size.height <= 1) return;
      if (!renderedView || renderedView.camera !== camera || renderedView.size !== size
        || renderedView.frame.preset !== preset) {
        const frame = { ...size, project: orthographicProjector(camera, size), preset };
        renderedView = { camera, size, frame: options.fitFrame?.(frame) ?? frame };
      }
      const markup = options.render(renderedView.frame);
      if (worldMarkup !== markup.world) {
        worldMarkup = markup.world;
        world.innerHTML = worldMarkup;
      }
      if (overlayMarkup !== (markup.overlay ?? '')) {
        overlayMarkup = markup.overlay ?? '';
        overlay.innerHTML = overlayMarkup;
      }
    };
  }

  motion.addEventListener('change', () => {
    if (!motion.matches || !transition) return;
    camera = transition.to;
    transition = null;
    invalidate();
  });

  refreshPreset();
  return { invalidate, setPreset };
}
