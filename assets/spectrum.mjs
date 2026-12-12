import { TAU, magnitude, phase, signedLines, radians, degrees } from './signals.mjs';
import { fmt, signed, kHz, line, dot, overlay } from './charts.mjs';

const presets = [
  ['3D', -32, 26], ['f vs Re', 0, 0], ['f vs Im', 0, 90], ['Re vs Im', -90, 90],
];
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const rect = c => fmt(c.re, 3) + (c.im < -0.0005 ? ' − j' : ' + j') + fmt(Math.abs(c.im), 3);
const polarText = c => fmt(magnitude(c), 3) + ' ∠ ' + (phase(c) === null ? 'undefined' : fmt(phase(c), 1) + '°');
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function arrow(tail, tip, kind, filled) {
  const size = distance(tail, tip);
  if (size < 6) return dot(...tip, 3, 'arrow-head ' + kind + ' hollow');
  const dx = (tip[0] - tail[0]) / size;
  const dy = (tip[1] - tail[1]) / size;
  const p = [tip[0] - dx * 8, tip[1] - dy * 8];
  return line(...tail, ...p, 'shaft ' + kind) +
    '<path class="arrow-head ' + kind + (filled ? '' : ' hollow') + '" d="M' + tip.join(',') +
    'L' + [p[0] - dy * 3.3, p[1] + dx * 3.3].join(',') +
    'L' + [p[0] + dy * 3.3, p[1] - dx * 3.3].join(',') + 'Z"/>';
}

export function spectrum(host, onSelect) {
  host.innerHTML = [
    '<div class="panel-heading"><h2>Signed spectrum</h2><div class="segments" role="group" aria-label="Signal">',
    '<button type="button" data-mode="input">Input X</button><button type="button" data-mode="output">Output Y</button></div></div>',
    '<p class="muted spectrum-subtitle">Complex line coefficients · filled +f, hollow −f</p>',
    '<div class="segments spectrum-views" role="group" aria-label="Spectrum views">',
    ...presets.map(([name], i) => '<button type="button" data-view="' + i + '">' + name + '</button>'),
    '<button type="button" data-reset>Reset view</button></div>',
    '<div class="spectrum-plot" role="application" tabindex="0" aria-label="Signed spectrum. Arrow keys rotate, 0 or Home resets, 1 frequency and real, 2 frequency and imaginary, 3 real and imaginary. Left and right brackets select lines."></div>',
    '<div class="plot-status"><span data-camera></span><div class="segments"><button type="button" data-tilt="15" aria-label="Tilt up">▲</button><button type="button" data-tilt="-15" aria-label="Tilt down">▼</button></div></div>',
    '<p class="muted gesture">Drag to rotate. On touch, swipe sideways to turn and swipe vertically to scroll.</p>',
    '<p class="note" data-overlap hidden>Frequency is projected out. Shared tips are identified by their labels and in the line table.</p>',
    '<div class="cluster-chooser" data-cluster></div>',
    '<span class="sr-only" role="status" data-announcement></span>',
  ].join('');
  const plot = host.querySelector('.spectrum-plot');
  const camera = host.querySelector('[data-camera]');
  const status = host.querySelector('[data-announcement]');
  const chooser = host.querySelector('[data-cluster]');
  const overlap = host.querySelector('[data-overlap]');
  const viewButtons = [...host.querySelectorAll('[data-view]')];
  const modeButtons = [...host.querySelectorAll('[data-mode]')];
  let input = [], output = [], selected = 0, response;
  let preset = 0, az = presets[0][1], el = presets[0][2], mode = 'input';
  let geometry = [], animation = 0, pointer, drawFrame = 0, clusterKey = '';

  function announce() {
    const value = output.find(item => item.f === selected);
    if (value) status.textContent = (preset >= 0 ? presets[preset][0] : 'Free rotation') +
      '. Selected ' + kHz(selected) + ', output ' + rect(value.c) + '.';
  }

  function draw() {
    const w = Math.max(plot.clientWidth, 220), h = plot.clientHeight || 272;
    const ar = radians(az), er = radians(el);
    const maxF = Math.max(1, ...input.map(item => Math.abs(item.f)));
    const spatial = Math.min((w - 68) / 2, (h - 44) / 2.45);
    const scale = spatial;
    const fScale = Math.min(spatial * 1.30, (h / 2 - 19) / 1.12) / maxF;
    const project = (f, re, im) => {
      const F = f * fScale, R = re * scale, I = im * scale;
      return [w / 2 + F * Math.cos(ar) - R * Math.sin(ar),
        h / 2 - (F * Math.sin(ar) + R * Math.cos(ar)) * Math.cos(er) - I * Math.sin(er)];
    };
    const origin = project(0, 0, 0);
    const axes = [[maxF * 1.12, 0, 0, 'f (kHz)'], [0, 1.05, 0, 'Re'], [0, 0, 1.05, 'Im']];
    let marks = '', labels = '';
    const occupied = [];
    for (const [f, re, im, label] of axes) {
      const tip = project(f, re, im), start = project(-f, -re, -im);
      if (distance(tip, origin) < 0.2 * spatial) continue;
      marks += line(...start, ...tip, 'axis');
      const dx = (tip[0] - origin[0]) / distance(tip, origin);
      const dy = (tip[1] - origin[1]) / distance(tip, origin);
      const labelX = clamp(tip[0] + dx * 13, 24, w - 24);
      const labelY = clamp(tip[1] + dy * 12, 11, h - 11);
      occupied.push({ x: labelX, y: labelY, w: label.length * 6.4 });
      labels += overlay(labelX, labelY, w, h, label, 'axis-label');
    }
    const frequencyVisible = distance(project(maxF, 0, 0), origin) > 0.25 * spatial;
    if (frequencyVisible) {
      for (const { f } of input) {
        const [x, y] = project(f, 0, 0);
        if (distance(project(f, 0, 0), origin) > 14) marks += dot(x, y, 2, 'axis-tick');
      }
    }

    geometry = [];
    const values = mode === 'input' ? input : output;
    const active = input.find(item => item.f === selected);
    if (active && mode === 'output') {
      const radius = magnitude(active.c);
      const circle = Array.from({ length: 65 }, (_, i) => {
        const theta = TAU * i / 64;
        return project(selected, radius * Math.cos(theta), radius * Math.sin(theta)).join(',');
      });
      marks += '<polyline class="coefficient-circle" points="' + circle.join(' ') + '"/>';
      const start = radians(phase(active.c) ?? 0);
      const turn = radians(phase(response(selected)) ?? 0);
      if (radius && Math.abs(turn) > 0.02) {
        const arc = Array.from({ length: 21 }, (_, i) => {
          const theta = start + turn * i / 20;
          return project(selected, radius * 0.69 * Math.cos(theta), radius * 0.69 * Math.sin(theta)).join(',');
        });
        marks += '<polyline class="phase-arc" points="' + arc.join(' ') + '"/>';
        const theta = start + turn / 2;
        const [x, y] = project(selected, radius * 0.77 * Math.cos(theta), radius * 0.77 * Math.sin(theta));
        labels += overlay(x, y, w, h, 'θ', 'arc-label');
      }
      marks += arrow(project(selected, 0, 0), project(selected, active.c.re, active.c.im), 'ghost', selected > 0);
    }

    for (const { f, c } of [...values].sort((a, b) => Number(a.f === selected) - Number(b.f === selected))) {
      const tail = project(f, 0, 0), tip = project(f, c.re, c.im);
      const activeLine = f === selected;
      if (activeLine) marks += line(...tail, ...tip, 'arrow-halo') + dot(...tip, 8, 'tip-halo');
      marks += arrow(tail, tip, mode + (activeLine ? ' selected' : ''), f > 0);
      const cluster = geometry.find(item => distance(item.tip, tip) <= 7);
      if (cluster) cluster.lines.push(f);
      else geometry.push({ tip, lines: [f], tail });
    }

    for (const group of geometry) {
      group.lines.sort((a, b) => a - b);
      const [x, y] = group.tip;
      const name = group.lines.map(f => signed(f / 1000) + 'k').join(', ');
      const width = Math.min(w - 8, name.length * 6.4 + (group.lines.length > 1 ? 27 : 10));
      const lx = clamp(x, width / 2 + 3, w - width / 2 - 3);
      const nearAxis = Math.abs(group.tip[1] - group.tail[1]) < 9;
      const preferred = nearAxis || group.tip[1] <= group.tail[1] ? -1 : 1;
      const candidates = [preferred * 13, -preferred * 13, preferred * 29, -preferred * 29, preferred * 45];
      const ly = candidates.map(dy => clamp(y + dy, 9, h - 9)).find(yy =>
        occupied.every(other => Math.abs(other.y - yy) >= 15 || Math.abs(other.x - lx) > (other.w + width) / 2)) ??
        clamp(y + preferred * 13, 9, h - 9);
      occupied.push({ x: lx, y: ly, w: width });
      if (Math.abs(ly - y) > 20) marks += line(x, y, lx, ly, 'label-leader');
      labels += overlay(lx, ly, w, h, name + (group.lines.length > 1 ? ' <b>×' + group.lines.length + '</b>' : ''),
        'arrow-label' + (group.lines.includes(selected) ? ' active' : ''));
    }

    plot.innerHTML = '<svg aria-hidden="true" viewBox="0 0 ' + w + ' ' + h + '">' + marks + '</svg>' + labels;
    camera.textContent = (preset >= 0 ? presets[preset][0] : 'Free rotation') + ' · az ' + fmt(az, 0) + '° · el ' + fmt(el, 0) + '°';
    overlap.hidden = frequencyVisible || values.length === 0;
    const linked = geometry.find(group => group.lines.includes(selected) && group.lines.length > 1);
    const nextKey = linked?.lines.join(',') ?? '';
    if (nextKey !== clusterKey) {
      clusterKey = nextKey;
      chooser.innerHTML = linked ? '<span>' + linked.lines.length + ' lines share this tip</span> ' +
        linked.lines.map(f => '<button type="button" data-line="' + f + '">' + kHz(f) + '</button>').join(' ') : '';
    }
    chooser.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', +button.dataset.line === selected));
  }

  function scheduleDraw() {
    if (drawFrame) return;
    drawFrame = requestAnimationFrame(() => {
      drawFrame = 0;
      draw();
    });
  }

  function syncButtons() {
    viewButtons.forEach(button => button.setAttribute('aria-pressed', +button.dataset.view === preset));
    modeButtons.forEach(button => button.setAttribute('aria-pressed', button.dataset.mode === mode));
  }

  function setView(i) {
    cancelAnimationFrame(animation);
    const [, targetAz, targetEl] = presets[i];
    const startAz = az, startEl = el;
    const delta = ((targetAz - az + 540) % 360) - 180;
    preset = i;
    syncButtons();
    announce();
    if (reduced.matches || (delta === 0 && startEl === targetEl)) {
      az = targetAz;
      el = targetEl;
      draw();
      return;
    }
    const started = performance.now();
    function animate(now) {
      const t = Math.min(1, (now - started) / 320);
      const ease = t * t * (3 - 2 * t);
      az = t === 1 ? targetAz : startAz + delta * ease;
      el = startEl + (targetEl - startEl) * ease;
      draw();
      if (t < 1) animation = requestAnimationFrame(animate);
    }
    animation = requestAnimationFrame(animate);
  }

  function turn(dx, dy) {
    cancelAnimationFrame(animation);
    preset = -1;
    az = ((az + dx + 540) % 360) - 180;
    el = clamp(el + dy, -90, 90);
    syncButtons();
    scheduleDraw();
  }

  function setMode(next) {
    mode = next;
    syncButtons();
    draw();
    announce();
  }

  host.addEventListener('click', ({ target }) => {
    const { view, mode: next, tilt, line: f } = target.dataset;
    if (view !== undefined) setView(+view);
    if (next) setMode(next);
    if (tilt) {
      turn(0, +tilt);
      announce();
    }
    if (f) onSelect(+f);
    if (target.hasAttribute('data-reset')) setView(0);
  });
  plot.addEventListener('keydown', event => {
    const key = event.key;
    const moves = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, 15], ArrowDown: [0, -15] };
    if (Object.hasOwn(moves, key)) {
      turn(...moves[key]);
      announce();
    } else if (key === 'Home' || /^[0-3]$/.test(key)) setView(key === 'Home' ? 0 : +key);
    else if ((key === '[' || key === ']') && input.length) {
      const index = input.findIndex(item => item.f === selected);
      onSelect(input[(index + input.length + (key === '[' ? -1 : 1)) % input.length].f);
    } else return;
    event.preventDefault();
  });
  plot.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = { id: event.pointerId, start: [event.clientX, event.clientY], previous: [event.clientX, event.clientY], dragged: false };
    plot.setPointerCapture(event.pointerId);
  });
  plot.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    const current = [event.clientX, event.clientY];
    if (!pointer.dragged && distance(pointer.start, current) >= 6) {
      pointer.dragged = true;
      const [dx, dy] = current.map((coordinate, i) => coordinate - pointer.start[i]);
      pointer.scroll = event.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx);
    }
    if (!pointer.dragged || pointer.scroll) return;
    turn((current[0] - pointer.previous[0]) * 0.45,
      event.pointerType === 'touch' ? 0 : (current[1] - pointer.previous[1]) * -0.45);
    pointer.previous = current;
  });
  plot.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    if (!pointer.dragged) {
      if (event.pointerType !== 'touch') plot.focus({ preventScroll: true });
      const bounds = plot.getBoundingClientRect();
      const clicked = [event.clientX - bounds.left, event.clientY - bounds.top];
      const closest = geometry.reduce((best, item) =>
        distance(item.tip, clicked) < distance(best.tip, clicked) ? item : best, { tip: [Infinity, Infinity] });
      if (distance(closest.tip, clicked) <= 18) {
        const index = closest.lines.indexOf(selected);
        onSelect(closest.lines[(index + 1) % closest.lines.length]);
      }
    } else announce();
    pointer = null;
  });
  plot.addEventListener('lostpointercapture', () => { pointer = null; });
  new ResizeObserver(scheduleDraw).observe(plot);
  syncButtons();

  return {
    setView, setMode,
    update(source, filtered, current, transfer) {
      input = signedLines(source);
      output = signedLines(filtered);
      selected = current;
      response = transfer;
      draw();
      announce();
    },
  };
}

export function lineReadout(readout, table, source, filtered, selected, response, onSelect) {
  const xs = signedLines(source), ys = signedLines(filtered);
  const x = xs.find(item => item.f === selected);
  const y = ys.find(item => item.f === selected);
  const h = response(selected);
  const positive = ys.find(item => item.f === Math.abs(selected)).c;
  readout.innerHTML = '<div class="selected-title"><strong>' + kHz(selected) + '</strong><span class="mono muted">ω ' +
    signed(TAU * selected / 1000) + ' krad/s</span></div>' +
    '<dl class="line-values">' + [['X', x.c], ['H', h], ['Y', y.c]].map(([label, c]) =>
      '<dt>' + label + '</dt><dd>' + rect(c) + '<small>' + polarText(c) + '</small></dd>').join('') +
    '</dl><p class="mono term">' + (magnitude(positive) === 0 ? '0 V · Gain 0 removes this pair.' :
      fmt(2 * magnitude(positive), 3) + ' cos(2π·' + fmt(Math.abs(selected) / 1000) + 'k·t ' +
      (phase(positive) < 0 ? '− ' : '+ ') + fmt(Math.abs(phase(positive)), 1) + '°) V') + '</p>' +
    (selected < 0 ? '<p class="muted">H is the conjugate of the +f value.</p>' : '') +
    (Math.abs(magnitude(h) - 1) < 1e-10 && Math.abs(phase(h)) > 1e-7 ? '<p class="note">|Y| = |X| · Phase-only change.</p>' : '');
  const focus = table.contains(document.activeElement) ? document.activeElement.dataset.line : undefined;
  table.innerHTML = '<table><caption>Signed lines · output Y</caption><thead><tr><th scope="col">f</th>' +
    '<th scope="col">Re</th><th scope="col">Im</th><th scope="col">|Y|</th><th scope="col">∠Y</th></tr></thead><tbody>' +
    ys.map(({ f, c }) => '<tr' + (f === selected ? ' class="selected-row"' : '') +
      '><th scope="row"><button type="button" aria-pressed="' + (f === selected) + '" data-line="' + f + '">' + kHz(f) +
      '</button></th><td>' + fmt(c.re, 3) + '</td><td>' + fmt(c.im, 3) + '</td><td>' +
      fmt(magnitude(c), 3) + '</td><td>' + (phase(c) === null ? 'undefined' : fmt(phase(c), 1) + '°') + '</td></tr>').join('') + '</tbody></table>';
  table.onclick = ({ target }) => { if (target.dataset.line) onSelect(+target.dataset.line); };
  if (focus) table.querySelector('[data-line="' + focus + '"]')?.focus({ preventScroll: true });
}
