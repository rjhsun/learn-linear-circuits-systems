import { $, $$, setText, value, setValue, showRange, metrics, changed, feedback, task, watchPlot } from './ui.mjs';
import { tone, evaluate, applyResponse, polar, radians, magnitude } from './signals.mjs';
import { fmt, timePlot } from './charts.mjs';

const wave = $('#wave');
const f = 100000, period = 1 / f;
const input = [tone(f, 1, -90)];
const fixed = t => evaluate(input, t);
const ticks = Array.from({ length: 7 }, (_, index) => index * 5e-6);
let geometry, checked = false, committed, output = [], highlighted = false;
const gain = () => value('gain'), angle = () => value('phase');
const firstPeak = () => period * ((0.25 - angle() / 360 + 1) % 1 || 1);
const peakShift = () => angle() === 180 ? period / 2 : -angle() * period / 360;

function draw() {
  const marks = [{ lane: 0, t: period / 4, v: 1 }, { lane: 0, t: period * 1.25, v: 1 }];
  if (checked && gain()) {
    let t = firstPeak();
    if (t === period) t = 0;
    for (; t <= 3 * period + 1e-12; t += period) marks.push({ lane: 1, t, v: gain() });
  }
  const guess = committed ?? { time: value('guess-time'), height: value('guess-height') };
  marks.push({ lane: 1, t: guess.time / 1e6, v: guess.height, diamond: true });
  const brackets = [{ lane: 0, start: period / 4, end: period * 1.25, label: '10 µs' }];
  if (checked && gain() && peakShift()) {
    brackets.push({ lane: 1, start: period * 1.25, end: period * 1.25 + peakShift(), label: 'Δt' });
  }
  geometry = timePlot(wave, { label: checked ?
    'Aligned time lanes for the 100 kHz input and output with period guides, peak dots and a diamond prediction.' :
    'Input: a 100 kHz sine. The output is hidden. The diamond marks the predicted peak. Use the prediction sliders to move it.',
    from: 0, to: 30e-6, units: 1e6, unit: 'µs', ticks, period, markers: marks,
    brackets,
    lanes: [
      { name: 'x(t) in', scale: 2, kind: 'input', traces: [[fixed, 'input']] },
      { name: 'y(t) out', scale: 2, kind: 'output', hidden: !checked, traces: checked ? [[t => evaluate(output, t), 'output']] : [] },
    ], highlight: highlighted ? [1] : [] });
}
function render() {
  output = applyResponse(input, () => polar(gain(), radians(angle())));
  showRange('guess-time', fmt(value('guess-time')) + ' µs');
  showRange('guess-height', value('guess-height').toFixed(2) + ' V');
  showRange('gain', gain().toFixed(2) + '×');
  showRange('phase', fmt(angle(), 0) + '°');
  setText('#block', 'G ' + gain().toFixed(2) + ' · θ ' + fmt(angle(), 0) + '°');
  draw();
  if (!checked) return;
  const amplitude = 2 * magnitude(output[0].c);
  setText('#block-out', amplitude ? 'y(t) = ' + gain().toFixed(2) + ' sin(2πft ' + (angle() < 0 ? '− ' : '+ ') +
    Math.abs(angle()) + '°)' : 'y(t) = 0');
  const shift = peakShift() * 1e6;
  const shiftLabel = shift ? fmt(shift) + ' µs (' + (shift > 0 ? 'later' : 'earlier') + ')' : '0 µs';
  metrics([['Peak amplitude', amplitude.toFixed(2) + ' V'], ['Period', amplitude ? '10.0 µs' : 'None · zero output'],
    ['First peak after 0', amplitude ? fmt(firstPeak() * 1e6) + ' µs' : 'None'], ['Peak shift', amplitude ? shiftLabel : 'Phase undefined']]);
  setText('#interpretation', amplitude ? 'The period guides stay fixed. The peak shift is measured relative to the input, modulo one period.' :
    'The output is flat at 0 V. It contains no 100 kHz tone and has no defined phase.');
  if (amplitude && angle() === 90) task(2);
  if (!amplitude) task(3);
}
function change(name) {
  highlighted = true;
  changed(name, 'output peak · y(t)');
  render();
}
$('#prediction').addEventListener('submit', event => {
  event.preventDefault();
  if (checked) return;
  committed = { time: value('guess-time'), height: value('guess-height') };
  const within = Math.abs(committed.time - 5) <= 0.5 && Math.abs(committed.height - 0.5) <= 0.100001;
  feedback((within ? 'Your marker is within tolerance. ' : 'Compare the diamond with the output peak. ') +
    'You predicted ' + fmt(committed.time) + ' µs at ' + fmt(committed.height) + ' V. The peak is at 5.0 µs and 0.50 V.');
  $$('input, button', event.currentTarget).forEach(control => { control.disabled = true; });
  event.currentTarget.hidden = true;
  checked = true;
  $('#experiment').disabled = false;
  task(1);
  change('Prediction checked');
  $('#gain').focus({ preventScroll: true });
});
wave.addEventListener('click', event => {
  if (checked || !geometry) return;
  const bounds = wave.getBoundingClientRect();
  const px = event.clientX - bounds.left, py = event.clientY - bounds.top;
  if (px < geometry.left || px > geometry.right || py < geometry.laneH || py > 2 * geometry.laneH) return;
  const clamp = (n, max) => Math.min(max, Math.max(0, n));
  setValue('guess-time', clamp(Math.round(geometry.time(px) * 2e6) / 2, 9.5));
  setValue('guess-height', clamp(Math.round(geometry.value(1, py) * 20) / 20, 2));
  render();
});
for (const id of ['guess-time', 'guess-height']) $('#' + id).addEventListener('input', render);
$('#gain').addEventListener('input', () => change('Gain changed'));
$('#phase').addEventListener('input', () => change('Phase changed'));
$('#zero').addEventListener('click', () => { setValue('gain', 0); change('Gain set to 0'); });
$('#reset').addEventListener('click', () => { setValue('gain', 0.5); setValue('phase', -90); change('Settings reset'); });
watchPlot(wave, draw);
render();
