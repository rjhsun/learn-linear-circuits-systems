export function element<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error('Missing lesson element ' + selector);
  return found;
}

const number = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
export const displayNumber = (value: number) => number.format(value).replace(/^-0$/, '0').replace('-', '−');

const spokenUnits = [
  [' rad/s', ' radians per second'], [' s⁻¹', ' per second'], [' ms', ' milliseconds'], [' s', ' seconds'], ['°', ' degrees'],
] as const;

/** Shows a slider's value beside it and gives screen readers the same value in words. */
export function showValue(slider: HTMLInputElement, output: HTMLOutputElement, text: string, spoken?: string) {
  const unit = spokenUnits.find(([symbol]) => text.endsWith(symbol));
  const words = spoken ?? (unit ? text.slice(0, -unit[0].length) + unit[1] : text);
  if (output.value !== text) output.value = text;
  if (slider.getAttribute('aria-valuetext') !== words) slider.setAttribute('aria-valuetext', words);
}

export function controls(root: HTMLElement, callback: () => void) {
  for (const control of root.querySelectorAll('input, select')) {
    control.addEventListener('input', callback);
  }
  callback();
}
