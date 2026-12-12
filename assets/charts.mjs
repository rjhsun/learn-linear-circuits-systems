const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, useGrouping: false });
export const fmt = (n, places = 2) => {
  if (Math.abs(n) < 0.5 * 10 ** -places) return '0';
  return places === 2 ? number.format(n) : String(+n.toFixed(places));
};
export const signed = n => n < 0 ? '−' + fmt(-n) : '+' + fmt(n);
export const kHz = f => signed(f / 1000) + ' kHz';
export const line = (x1, y1, x2, y2, css) =>
  '<line class="' + css + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>';
export const dot = (x, y, r, css) =>
  '<circle class="' + css + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
export const overlay = (x, y, w, h, label, css = '') =>
  '<span class="plot-label ' + css + '" style="left:' + (100 * x / w) + '%;top:' + (100 * y / h) + '%">' + label + '</span>';

function trace(fn, x, y, from, to, kind, jumps, count) {
  const edges = [from, ...jumps.filter(t => t > from && t < to), to];
  const paths = edges.slice(0, -1).map((start, index) => {
    const end = edges[index + 1];
    const samples = Math.ceil(count * (end - start) / (to - from));
    return Array.from({ length: samples + 1 }, (_, i) => {
      const t = start + (end - start) * i / samples;
      const value = fn(i === samples && index < edges.length - 2 ? t - (to - from) * 1e-9 : t);
      return (i ? 'L' : 'M') + x(t).toFixed(2) + ',' + y(value).toFixed(2);
    }).join('');
  });
  return '<path class="trace ' + kind + '" d="' + paths.join('') + '"/>';
}

// Geometry is in CSS pixels, so strokes and HTML labels stay legible at every width.
export function timePlot(host, config) {
  const { from, to, ticks, unit, units, lanes, period, markers = [], highlight = [], compact = false } = config;
  const w = Math.max(host.clientWidth, 220);
  const mobile = matchMedia('(max-width: 760px)').matches;
  const laneH = mobile ? (compact ? 40 : 57) : (compact ? 78 : 99);
  const h = lanes.length * laneH + 30;
  const left = mobile ? 61 : 91;
  const right = w - 22;
  const x = t => left + (t - from) / (to - from) * (right - left);
  const y = (index, v) => index * laneH + laneH / 2 - v / lanes[index].scale * (laneH / 2 - 7);
  let marks = '';
  let labels = '';
  lanes.forEach(({ name, scale, kind, traces = [], hidden, jumps = [] }, i) => {
    const top = i * laneH + 3;
    marks += '<rect class="band ' + (hidden ? 'hidden-band' : kind) + '" x="' + left + '" y="' + top +
      '" width="' + (right - left) + '" height="' + (laneH - 5) + '" rx="4"/>';
    if (highlight.includes(i)) {
      marks += '<rect class="lane-highlight" x="' + left + '" y="' + top +
        '" width="' + (right - left) + '" height="' + (laneH - 5) + '" rx="4"/>';
    }
    labels += overlay(5, y(i, 0), w, h, '<b>' + name + '</b><small>±' + fmt(scale) + ' V</small>', 'lane-label ' + kind);
    if (hidden) labels += overlay((left + right) / 2, top + 10, w, h, 'Hidden until you check', 'hidden-label');
    marks += line(left, y(i, 0), right, y(i, 0), 'baseline');
    for (const t of ticks) marks += line(x(t), top, x(t), top + laneH - 5, 'grid-line');
    if (period) {
      for (let index = Math.ceil(from / period); index <= Math.floor(to / period + 1e-9); index++) {
        marks += line(x(index * period), top, x(index * period), top + laneH - 5, 'period');
      }
    }
    for (const [fn, css] of traces) {
      marks += trace(fn, x, v => y(i, v), from, to, css, jumps, Math.min(520, Math.max(160, Math.ceil(w / 1.5))));
      for (const t of jumps.filter(t => t > from && t < to)) {
        const a = fn(t - (to - from) * 1e-9);
        const b = fn(t);
        if (Math.abs(a - b) > 0.05) marks += line(x(t), y(i, a), x(t), y(i, b), 'trace jump ' + css);
      }
    }
  });
  for (const t of ticks) labels += overlay(x(t), h - 17, w, h, fmt(t * units) + (t === ticks.at(-1) ? ' ' + unit : ''), 'tick');
  for (const { lane, t, v, diamond, label } of markers) {
    if (diamond) {
      marks += '<rect class="prediction-dot" x="' + (x(t) - 4) + '" y="' + (y(lane, v) - 4) +
        '" width="8" height="8" transform="rotate(45 ' + x(t) + ' ' + y(lane, v) + ')"/>';
    } else marks += dot(x(t), y(lane, v), 3.3, 'peak');
    if (label) labels += overlay(x(t), y(lane, v) - 13, w, h, label, 'annotation');
  }
  for (const { lane, start, end, label } of config.brackets ?? []) {
    const height = lane * laneH + laneH - 10;
    marks += line(x(start), height, x(end), height, 'period-bracket');
    marks += line(x(start), height - 4, x(start), height + 3, 'period-bracket');
    marks += line(x(end), height - 4, x(end), height + 3, 'period-bracket');
    labels += overlay((x(start) + x(end)) / 2, height - 8, w, h, label, 'annotation');
  }
  host.style.height = h + 'px';
  host.innerHTML = '<svg role="img" aria-label="' + config.label + '" viewBox="0 0 ' + w + ' ' + h +
    '"><defs><pattern id="' + host.id + '-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M 0 0 V 9" class="hatch-line"/></pattern></defs>' +
    marks.replaceAll('class="band hidden-band"', 'fill="url(#' + host.id + '-hatch)"') + '</svg>' + labels;
  return { time: px => from + (px - left) / (right - left) * (to - from),
    value: (lane, py) => (y(lane, 0) - py) / (laneH / 2 - 7) * lanes[lane].scale, laneH, left, right };
}
