import { $, $$, setText, value, setValue, showRange, metrics, changed, feedback, task, watchPlot, ms } from './ui.mjs';
import { tone, mix, applyResponse, evaluate, cutoff, rcResponse, magnitude, phase, TAU, step, switched } from './signals.mjs';
import { fmt, kHz, timePlot } from './charts.mjs';
import { spectrum, lineReadout } from './spectrum.mjs';

const wave = $('#wave');
const source = { tone: [tone(1000)], mix };
let input = source.tone;
let tau = 1 / (TAU * 1000);
let selected = 1000;
let checked = false;
let timing = 'steady';
let output = applyResponse(input, response);
const viewer = spectrum($('#spectrum'), pick);

function response(f) { return rcResponse(f, tau); }
function pick(f) {
  selected = f;
  changed('Selected ' + kHz(f), 'signed spectrum · selected response · period guides');
  render();
}

function draw() {
  const steady = t => evaluate(output, t);
  const fixed = t => evaluate(input, t);
  let lanes, label, markers = [];
  const bound = input.length === 1 || timing === 'step' ? 1 : 2;
  const from = -0.0005, to = 0.003;
  const ticks = [-0.0005, 0, 0.0005, 0.001, 0.0015, 0.002, 0.0025, 0.003];
  if (timing === 'step') {
    label = 'Unit step and capacitor output from initial rest. The marker shows 0.632 volts at one time constant.';
    lanes = [
      { name: 'Unit step', kind: 'input', scale: bound, traces: [[t => t < 0 ? 0 : 1, 'input']], jumps: [0] },
      { name: 'vC(t) out', kind: 'output', scale: bound, traces: [[t => step(tau, t), 'output']] },
    ];
    markers = [{ lane: 1, t: tau, v: step(tau, tau), label: 'τ · 63.2%' }];
  } else if (timing === 'switched') {
    label = 'Switched-on input and capacitor output from initial rest, compared with the already-running output on the same time axis.';
    lanes = [
      { name: 'x(t) at 0', kind: 'input', scale: bound, traces: [[t => t < 0 ? 0 : fixed(t), 'input']], jumps: [0] },
      { name: 'vC(t) out', kind: 'output', scale: bound, traces: [[steady, 'ghost'], [t => switched(steady, tau, t), 'output']] },
    ];
    markers = [{ lane: 1, t: 0, v: 0, label: 'vC(0) = 0' }];
  } else {
    label = 'Already-running input and capacitor output on a shared time axis, in milliseconds and volts.';
    lanes = [
      { name: 'x(t) in', scale: bound, kind: 'input', traces: [[fixed, 'input']] },
      { name: 'vC(t) out', scale: bound, kind: 'output', hidden: !checked, traces: checked ? [[steady, 'output']] : [] },
    ];
  }

  timePlot(wave, { label, from, to, units: 1000, unit: 'ms', ticks, markers,
    period: timing === 'step' ? null : 1 / Math.abs(selected), lanes, highlight: checked ? [1] : [] });
}

function render() {
  output = applyResponse(input, response);
  showRange('tau', ms(tau));
  setText('#block', 'τ ' + ms(tau) + ' · f꜀ ' + fmt(cutoff(tau) / 1000, 3) + ' kHz');
  $$('#timing button').forEach(button => button.setAttribute('aria-pressed', button.dataset.timing === timing));
  const showSpectrum = checked && timing === 'steady';
  $('#spectrum').hidden = !showSpectrum;
  $('#line-panel').hidden = !showSpectrum;
  $('#rc-signal').hidden = timing === 'step';
  draw();
  if (!checked) return;

  if (timing === 'step') {
    metrics([['Initial capacitor voltage', '0 V'], ['At τ = ' + ms(tau), '0.632 V'], ['Final value', '1 V']]);
    setText('#interpretation', 'The step begins at t = 0 with the capacitor discharged. It is 63.2% charged after one time constant.');
    task(3);
  } else if (timing === 'switched') {
    const initialSteady = evaluate(output, 0);
    metrics([['Initial capacitor voltage', '0 V'], ['Already-running value at t = 0', fmt(initialSteady, 3) + ' V'],
      ['Decay time constant', ms(tau)]]);
    setText('#interpretation',
      'Switched on at t = 0 with vC(0) = 0. The solid output approaches the dashed already-running reference as the exponential decays.');
    task(2);
  } else {
    const h = response(Math.abs(selected));
    metrics([['Cutoff', fmt(cutoff(tau) / 1000, 3) + ' kHz'], ['Positive-side gain', fmt(magnitude(h), 3)],
      ['Positive-side phase', fmt(phase(h), 1) + '°'], ['Gain in dB', fmt(20 * Math.log10(magnitude(h)), 2) + ' dB']]);
    setText('#interpretation', 'The capacitor changes each tone’s amplitude and phase. The selected period stays at ' + ms(1 / Math.abs(selected)) + '.');
    viewer.update(input, output, selected, response);
    lineReadout($('#line-readout'), $('#line-table'), input, output, selected, response, pick);
    if (Math.abs(cutoff(tau) - Math.abs(selected)) < 1e-8) task(1);
  }
}

function change(name, targets) {
  changed(name, targets);
  render();
}
$('#prediction').addEventListener('submit', event => {
  event.preventDefault();
  if (checked) return;
  const choice = new FormData(event.currentTarget).get('prediction');
  feedback((choice === 'cutoff' ? 'Correct. ' : 'Compare your prediction. ') + 'At cutoff the gain is 0.707 and the phase is −45°.');
  $$('input,button', event.currentTarget).forEach(control => { control.disabled = true; });
  event.currentTarget.hidden = true;
  checked = true;
  $('#experiment').disabled = false;
  viewer.setMode('output');
  change('At cutoff', 'capacitor voltage · signed spectrum · response');
  $('#tau').focus({ preventScroll: true });
});
$('#cutoff').addEventListener('click', () => {
  tau = 1 / (TAU * Math.abs(selected));
  setValue('tau', tau * 1000);
  change('Set at cutoff', timing === 'steady' ? 'capacitor voltage · signed spectrum · response' : 'capacitor voltage · already-running reference');
});
$('#tau').addEventListener('input', () => {
  tau = value('tau') / 1000;
  const targets = { steady: 'capacitor voltage · signed spectrum · response',
    switched: 'capacitor voltage · already-running reference', step: 'capacitor voltage · one-τ marker' };
  change('Time constant changed', targets[timing]);
});
$('#signal').addEventListener('change', () => {
  input = source[$('#signal').value];
  selected = input.some(({ f }) => f === Math.abs(selected)) ? selected : input[0].f;
  change('Input changed', 'input · capacitor voltage' + (timing === 'steady' ? ' · signed spectrum' : ''));
});
$('#timing').addEventListener('click', ({ target }) => {
  if (!target.dataset.timing) return;
  timing = target.dataset.timing;
  change(target.textContent, timing === 'steady' ? 'capacitor voltage · signed spectrum' : 'input · capacitor voltage');
});
$('#partner').addEventListener('click', () => pick(-selected));
watchPlot(wave, draw);
render();
