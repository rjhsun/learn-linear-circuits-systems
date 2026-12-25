import { displayNumber, element, showValue } from '../lessons/dom';
import { magnitude, phase, polar, real, scale, tau } from '../math/complex';
import type { Spectrum } from './complex-spectrum';

type LineSpectrum = Extract<Spectrum, { kind: 'lines' }>;

const toneCoefficientLimit = 1.5;
const phaseMarks: Partial<Record<number, string>> = {
  [-180]: '−π',
  [-90]: '−π/2',
  0: '0',
  90: 'π/2',
  180: 'π',
};

export function mountSpectrumToneControls(root: HTMLElement, change: (spectrum: LineSpectrum, selected: number) => void) {
  const frequency = element<HTMLInputElement>(root, '#tone-frequency');
  const radius = element<HTMLInputElement>(root, '#tone-magnitude');
  const angle = element<HTMLInputElement>(root, '#tone-phase');
  const realPart = element<HTMLInputElement>(root, '#tone-real');
  const imaginaryPart = element<HTMLInputElement>(root, '#tone-imaginary');
  const modes = root.querySelectorAll<HTMLButtonElement>('button[data-tone-coordinates]');
  const fields = root.querySelectorAll<HTMLElement>('[data-tone-fields]');
  let preset: LineSpectrum | null = null;
  let coefficient = real(1);
  let positivePhase = 0;
  let selectedSign = 1;

  function setControl(input: HTMLInputElement, value: number, text = displayNumber(value), spoken?: string) {
    if (input.valueAsNumber !== value) input.value = String(value);
    showValue(input, element(root, '#' + input.id + '-value'), text, spoken);
  }

  function setCartesianRange(input: HTMLInputElement, value: number, other: number) {
    // Leave the other component fixed and keep both representations in the same disk.
    const bound = Math.max(Math.abs(value), Math.sqrt(Math.max(0, toneCoefficientLimit ** 2 - other ** 2)));
    input.min = String(-bound);
    input.max = String(bound);
    setControl(input, value);
  }

  function syncControls() {
    const angularFrequency = frequency.valueAsNumber;
    setControl(frequency, angularFrequency, displayNumber(angularFrequency) + ' rad/s');
    setControl(radius, magnitude(coefficient));
    const degrees = Math.round(selectedSign * positivePhase * 180 / Math.PI);
    const mark = phaseMarks[degrees];
    const radians = mark ?? displayNumber(degrees * Math.PI / 180);
    setControl(angle, degrees, mark ?? radians + ' rad', radians + ' radians');
    setCartesianRange(realPart, coefficient.re, coefficient.im);
    setCartesianRange(imaginaryPart, selectedSign * coefficient.im, coefficient.re);
  }

  function renderTone(source: LineSpectrum): LineSpectrum {
    const omega = frequency.valueAsNumber;
    const weight = scale(coefficient, tau);
    return {
      kind: 'lines',
      omegaLimit: 1.12 * Number(frequency.max),
      valueLimit: tau * toneCoefficientLimit,
      lines: source.lines.map((line) => line.omega < 0
        ? { ...line, omega: -omega, value: { re: weight.re, im: -weight.im } }
        : { ...line, omega, value: weight }),
    };
  }

  function publish() {
    syncControls();
    if (preset) change(renderTone(preset), selectedSign * frequency.valueAsNumber);
  }

  for (const button of modes) button.addEventListener('click', () => {
    for (const mode of modes) mode.setAttribute('aria-pressed', String(mode === button));
    for (const group of fields) group.hidden = group.dataset.toneFields !== button.dataset.toneCoordinates;
  });
  frequency.addEventListener('input', publish);
  radius.addEventListener('input', () => {
    coefficient = polar(radius.valueAsNumber, positivePhase);
    publish();
  });
  angle.addEventListener('input', () => {
    positivePhase = selectedSign * angle.valueAsNumber * Math.PI / 180;
    coefficient = polar(magnitude(coefficient), positivePhase);
    publish();
  });
  realPart.addEventListener('input', () => {
    coefficient = { ...coefficient, re: realPart.valueAsNumber };
    positivePhase = phase(coefficient) ?? positivePhase;
    publish();
  });
  imaginaryPart.addEventListener('input', () => {
    coefficient = { ...coefficient, im: selectedSign * imaginaryPart.valueAsNumber };
    positivePhase = phase(coefficient) ?? positivePhase;
    publish();
  });

  return {
    reset(source: LineSpectrum) {
      const positive = source.lines.find((line) => line.omega > 0);
      if (!positive) throw new Error('A tone preset needs a positive-frequency line.');
      preset = source;
      coefficient = scale(positive.value, 1 / tau);
      positivePhase = phase(coefficient) ?? 0;
      selectedSign = 1;
      syncControls();
      return renderTone(source);
    },
    select(omega: number) {
      const sign = omega < 0 ? -1 : 1;
      if (sign === selectedSign) return;
      selectedSign = sign;
      syncControls();
    },
  };
}
