import { $, $$, value, setValue, showRange, setText, changed, feedback, task, scaleNote, watchPlot } from './ui.mjs';
import { tone, mix, conjugate, applyResponse, evaluate, peakBound, polar, radians } from './signals.mjs';
import { fmt, kHz, timePlot } from './charts.mjs';
import { spectrum, lineReadout } from './spectrum.mjs';

const kinds = { mix, cosine: [tone(2000)], sine: [tone(2000, 1, -90)], shifted: [tone(2000, 1, 90)] };
const settings = new Map(mix.map(({ f }) => [f, { gain: 1, phase: 0 }]));
const wave = $('#wave');
const mobile = matchMedia('(max-width: 760px)');
let checked = false, source = 'mix', selected = 2000, filtered = mix;
let changedPair = false;
const viewer = spectrum($('#spectrum'), pick);
let pairsKey = '';

function response(f) {
  const { gain, phase } = settings.get(Math.abs(f));
  const positive = polar(gain, radians(phase));
  return f < 0 ? conjugate(positive) : positive;
}

function draw() {
  const input = kinds[source];
  const focus = Math.abs(selected);
  const xPair = input.filter(item => item.f === focus), yPair = filtered.filter(item => item.f === focus);
  const steady = (tones, style) => [t => evaluate(tones, t), style];
  const outScale = peakBound(filtered) > 2 + 1e-9 ? 4 : 2;
  const pairScale = peakBound(yPair) > 1.2 + 1e-9 ? 2.4 : 1.2;
  const compact = mobile.matches;
  const lanes = [
    { name: 'x(t) in', kind: 'input', scale: 2, traces: [steady(input, 'input')] },
    { name: 'y(t) out', kind: 'output', scale: outScale, hidden: !checked, traces: checked ?
      [steady(input, 'ghost'), steady(filtered, 'output')] : [] },
    { name: fmt(focus / 1000) + (compact ? ' kHz' : ' kHz pair'), kind: 'selected', scale: pairScale, traces: checked ?
      [steady(xPair, 'ghost'), steady(yPair, 'output')] : [steady(xPair, 'input')] },
  ];
  timePlot(wave, { label: 'Aligned time lanes for input, output and the selected signed pair. Dashed blue is the input reference and solid orange is the output.',
    from: 0, to: 0.002, units: 1000, unit: 'ms', ticks: [0, 0.0005, 0.001, 0.0015, 0.002], period: 1 / focus,
    lanes: compact ? lanes.slice(1) : lanes, compact, highlight: changedPair ? (compact ? [0, 1] : [1, 2]) : [] });
  const notes = [];
  if (outScale > 2) notes.push('Output scale ±4 V');
  if (pairScale > 1.2) notes.push('Pair scale ±2.4 V');
  scaleNote(notes.join(' · '));
}

function render() {
  const input = kinds[source];
  filtered = applyResponse(input, response);
  const pair = Math.abs(selected);
  const setting = settings.get(pair);
  setValue('gain', setting.gain);
  setValue('phase', setting.phase);
  showRange('gain', setting.gain.toFixed(2) + '×');
  showRange('phase', fmt(setting.phase, 0) + '°');
  setText('#block', fmt(pair / 1000) + ' kHz · ' + setting.gain.toFixed(2) + ' ∠ ' + setting.phase + '°');

  const nextKey = input.map(({ f }) => f).join(',');
  if (nextKey !== pairsKey) {
    pairsKey = nextKey;
    $('#pairs').innerHTML = input.map(({ f }) => '<button type="button" data-pair="' + f + '">±' + fmt(f / 1000) + ' kHz</button>').join('');
  }
  $$('#pairs button').forEach(button => button.setAttribute('aria-pressed', +button.dataset.pair === pair));
  $$('#source button').forEach(button => button.setAttribute('aria-pressed', button.dataset.source === source));
  draw();
  if (!checked) return;
  viewer.update(input, filtered, selected, response);
  lineReadout($('#line-readout'), $('#line-table'), input, filtered, selected, response, pick);
  if (source === 'mix' && settings.get(3000).gain === 0) task(2);
  if (source === 'mix' && selected === -3000) task(3);
}

function change(label, targets) {
  changedPair = true;
  changed(label, targets);
  render();
}
function pick(f) {
  selected = f;
  change('Selected ' + kHz(f), 'arrow · pair lane · readout');
}

$('#spectrum').hidden = true;
$('#line-panel').hidden = true;
$('#source-panel').hidden = true;
$('#prediction').addEventListener('submit', event => {
  event.preventDefault();
  if (checked) return;
  const option = new FormData(event.currentTarget).get('prediction');
  const labels = { 're+': '+Re', 're-': '−Re', 'im+': '+Im', 'im-': '−Im', zero: 'vanishes' };
  feedback((option === 're+' ? 'Correct. ' : 'Your choice was ' + labels[option] + '. ') +
    'The +2 kHz line points along +Re at +0.30 V. The line magnitudes stay fixed as the waveform changes.');
  $$('input,button', event.currentTarget).forEach(control => { control.disabled = true; });
  event.currentTarget.hidden = true;
  checked = true;
  $('#experiment').disabled = false;
  $('#spectrum').hidden = false;
  $('#line-panel').hidden = false;
  $('#source-panel').hidden = false;
  selected = 2000;
  settings.set(2000, { gain: 1, phase: 90 });
  task(1);
  viewer.setMode('output');
  change('Phase · 2 kHz', 'arrows ±2 kHz · y(t) · 2 kHz pair');
  viewer.setView(3);
  $('#gain').focus({ preventScroll: true });
});
$('#pairs').addEventListener('click', ({ target }) => {
  if (target.dataset.pair) pick(+target.dataset.pair);
});
$('#source').addEventListener('click', ({ target }) => {
  if (!target.dataset.source) return;
  source = target.dataset.source;
  selected = 2000;
  viewer.setMode('input');
  change('Input waveform changed', 'x(t) · y(t) · signed spectrum');
});
$('#partner').addEventListener('click', () => pick(-selected));
function updatePair(control, next, label) {
  const f = Math.abs(selected);
  settings.get(f)[control] = next;
  viewer.setMode('output');
  change(label + ' · ' + fmt(f / 1000) + ' kHz', 'arrows ±' + fmt(f / 1000) + ' kHz · y(t) · pair lane');
}
$('#gain').addEventListener('input', () => updatePair('gain', value('gain'), 'Gain'));
$('#phase').addEventListener('input', () => updatePair('phase', value('phase'), 'Phase'));
$('#zero').addEventListener('click', () => updatePair('gain', 0, 'Gain set to 0'));
$('#reset').addEventListener('click', () => {
  const f = Math.abs(selected);
  settings.set(f, { gain: 1, phase: 0 });
  change('Pair reset', 'arrows ±' + fmt(f / 1000) + ' kHz · y(t) · pair lane');
});

mobile.addEventListener('change', draw);
watchPlot(wave, draw);
render();
