import { $, $$, setText, value, showRange, metrics, changed, feedback, task, watchPlot, ms } from './ui.mjs';
import { TAU, sidebands } from './signals.mjs';
import { fmt, timePlot } from './charts.mjs';

const wave = $('#wave');
const f1 = 1000, f2 = 2000, fixedDelay = 0.00025, scale = 1.5;
const from = -0.0005, to = 0.003;
const x1 = t => t < 0 ? 0 : Math.cos(TAU * f1 * t);
const x2 = t => t < 0 ? 0 : 0.5 * Math.cos(TAU * f2 * t);
const systemNames = { gain: 'Gain ×2', unity: 'Unity', delay: 'Delay 0.25 ms', multiply: '× cos(2π fₘ t)' };
const tried = new Set();
let test = 'shift', checked = false;
let experiment;

function calculate() {
  const system = $('#system').value;
  const shift = value('amount') / 1000, reference = value('reference') * 1000;
  const clock = t => Math.cos(TAU * reference * t);
  const delay = system === 'delay' ? fixedDelay : 0;
  const apply = (input, t) => {
    if (system === 'delay') return input(t - delay);
    if (system === 'multiply') return input(t) * clock(t);
    return input(t) * (system === 'gain' ? 2 : 1);
  };
  const a = test === 'shift' ? t => apply(s => x1(s - shift), t) :
    test === 'scale' ? t => apply(s => scale * x1(s), t) : t => apply(s => x1(s) + x2(s), t);
  const b = test === 'shift' ? t => apply(x1, t - shift) :
    test === 'scale' ? t => scale * apply(x1, t) : t => apply(x1, t) + apply(x2, t);
  const residual = t => a(t) - b(t);
  const start = delay + (test === 'shift' ? shift : 0);
  let maxError = 0;
  for (let i = 0; i <= 1000; i++) {
    maxError = Math.max(maxError, Math.abs(residual(from + i * (to - from) / 1000)));
  }
  return { system, shift, reference, a, b, residual, start, maxError };
}

function draw() {
  const { a, b, start, residual } = experiment;
  const outcomes = [
    ['Path A', a, 'output', 4], ['Path B', b, 'input', 4], ['A − B', residual, 'selected', 2],
  ];
  timePlot(wave, { label: checked ? 'Outputs from paths A and B and their difference under the same zero-state convention.' :
    'Both test paths are hidden until the prediction is checked.',
    from, to, unit: 'ms', units: 1000, ticks: [-0.0005, 0, 0.001, 0.002, 0.003],
    lanes: outcomes.map(([name, fn, kind, bound]) => ({ name, kind, scale: bound, hidden: !checked,
      traces: checked ? [[fn, kind]] : [], jumps: [start] })), highlight: checked ? [2] : [] });
}

function render() {
  experiment = calculate();
  const { system, reference, shift, maxError } = experiment;
  const block = '<strong>' + systemNames[system] + '</strong>';
  const [first, second] = {
    shift: ['<b>x₁</b> → <b>Shift</b> → ' + block + ' → <b>A</b>', '<b>x₁</b> → ' + block + ' → <b>Shift</b> → <b>B</b>'],
    scale: ['<b>x₁</b> → <b>Scale ×1.5</b> → ' + block + ' → <b>A</b>', '<b>x₁</b> → ' + block + ' → <b>Scale ×1.5</b> → <b>B</b>'],
    add: ['<b>x₁ + x₂</b> → ' + block + ' → <b>A</b>', '<b>x₁ and x₂</b> → ' + block + ' on each → <b>Sum → B</b>'],
  }[test];
  $('#block').innerHTML = first;
  $('#block-second').innerHTML = second;
  showRange('amount', ms(shift));
  showRange('reference', fmt(reference / 1000) + ' kHz');
  $('#amount-row').hidden = test !== 'shift';
  $('#reference-row').hidden = system !== 'multiply';
  $$('#tests button').forEach(button => button.setAttribute('aria-pressed', button.dataset.test === test));
  draw();
  if (!checked) return;
  const agrees = maxError < 1e-9;
  metrics([['This comparison', agrees ? 'Pass · A = B' : 'Fail · A ≠ B'], ['Peak |A − B| (sampled)', fmt(maxError, 3) + ' V']]);
  const explanations = {
    shift: system === 'multiply' ? 'The oscillator stays tied to clock time. A nonzero shift can change the phase of the reference seen by the delayed input.' :
      'The delayed input yields the same output as delaying the original response. Both paths start from initial rest.',
    scale: 'The 1.5× scaling can go before or after the system. This illustrates homogeneity.',
    add: 'Adding the 1 kHz and 2 kHz inputs before the system gives the same result as adding their separate responses.',
  };
  setText('#interpretation', explanations[test]);
  $('#products').hidden = system !== 'multiply';
  if (system === 'multiply') {
    const [low, high] = sidebands(f1, reference);
    setText('#sidebands', 'For the unit 1 kHz cosine and the fixed ' + fmt(reference / 1000) +
      ' kHz reference, the product after switch-on contains ' + fmt(low.f / 1000) + ' kHz (difference) and ' +
      fmt(high.f / 1000) + ' kHz (sum), each with 0.50 V peak amplitude.');
  }
  tried.add(test);
  if (tried.has('scale') && tried.has('add')) task(1);
  if (test === 'shift' && shift > 0) task(2);
  if (test === 'shift' && system === 'multiply' && !agrees) task(3);
}

function change(label) {
  changed(label, 'path A · path B · difference');
  render();
}
$('#prediction').addEventListener('submit', event => {
  event.preventDefault();
  if (checked) return;
  const choice = new FormData(event.currentTarget).get('prediction');
  feedback((choice === 'yes' ? 'Correct. ' : 'Compare the two paths. ') + 'With fixed gain, both outputs start 0.25 ms later.');
  $$('input,button', event.currentTarget).forEach(control => { control.disabled = true; });
  event.currentTarget.hidden = true;
  checked = true;
  $('#experiment').disabled = false;
  change('Fixed-gain shift checked');
  $('#system').focus({ preventScroll: true });
});
$('#tests').addEventListener('click', ({ target }) => {
  if (!target.dataset.test) return;
  test = target.dataset.test;
  change(test === 'add' ? 'Addition test' : test === 'scale' ? 'Scaling test' : 'Time-shift test');
});
$('#system').addEventListener('change', () => change('System changed'));
$('#amount').addEventListener('input', () => change('Shift changed'));
$('#reference').addEventListener('input', () => change('Reference changed'));
watchPlot(wave, draw);
render();
