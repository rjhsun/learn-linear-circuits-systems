export function element<T extends Element>(root: ParentNode, selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error('Missing lesson element ' + selector);
  return found;
}

const number = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });
export const displayNumber = (value: number) => number.format(Math.abs(value) < 1e-10 ? 0 : value).replace('-', '−');

export function controls(root: HTMLElement, callback: () => void) {
  for (const control of root.querySelectorAll('input, select')) {
    control.addEventListener('input', callback);
  }
  callback();
}
