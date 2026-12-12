import { $, $$, watchPlot } from './ui.mjs';
import { timePlot } from './charts.mjs';
import { tone, evaluate } from './signals.mjs';

const wave = $('#home-wave');
const input = [tone(100000, 1, -90)];
const output = [tone(100000, 0.65, -150)];
const draw = () => timePlot(wave, {
  label: 'An input sine and output sine with equal periods and different amplitudes and phases.',
  from: 0, to: 30e-6, ticks: [0, 5e-6, 10e-6, 15e-6, 20e-6, 25e-6, 30e-6], units: 1e6, unit: 'µs', period: 10e-6,
  lanes: [
    { name: 'x(t) in', scale: 2, kind: 'input', traces: [[t => evaluate(input, t), 'input']] },
    { name: 'y(t) out', scale: 2, kind: 'output', traces: [[t => evaluate(output, t), 'output']] },
  ],
});
try {
  const index = +localStorage.getItem('lti-lesson') - 1;
  const saved = $$('.stepper a')[index];
  if (saved) {
    $('#resume').href = saved.href;
    $('#resume').textContent = 'Resume lesson ' + (index + 1) + ' →';
  }
} catch { /* The start link remains available. */ }
draw();
watchPlot(wave, draw);
