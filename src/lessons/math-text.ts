import 'katex/dist/katex.min.css';
import type { Complex } from '../math/complex';
import { displayNumber } from './dom';

type MathRenderer = typeof import('katex')['default'];

const rendered = new WeakMap<HTMLElement, string>();
let katex: MathRenderer | undefined;
let pending: Promise<MathRenderer> | undefined;

function paint(target: HTMLElement, parts: string[], renderer: MathRenderer): void {
  const fragment = document.createDocumentFragment();
  for (const [index, part] of parts.entries()) {
    if (!part) continue;
    if (index % 2 === 0) {
      fragment.append(part);
    } else {
      const math = document.createElement('span');
      renderer.render(part, math, { throwOnError: false });
      fragment.append(math);
    }
  }
  target.replaceChildren(fragment);
}

// Author inline TeX between \( and \). Keep the surrounding copy as text nodes.
export function renderMathText(target: HTMLElement, content: string): void {
  if (rendered.get(target) === content) return;
  rendered.set(target, content);
  const parts = content.split(/\\\(([\s\S]*?)\\\)/g);
  if (parts.length === 1) {
    target.textContent = content;
  } else if (katex) {
    paint(target, parts, katex);
  } else {
    pending ??= import('katex').then(({ default: renderer }) => {
      katex = renderer;
      return renderer;
    });
    void pending.then((renderer) => {
      if (rendered.get(target) === content) paint(target, parts, renderer);
    }, () => {
      pending = undefined;
      if (rendered.get(target) === content) {
        target.textContent = parts.join('');
        rendered.delete(target);
      }
    });
  }
}

export function mathNumber(value: number): string {
  return displayNumber(value).replace('−', '-').replaceAll(',', '{,}');
}

export function complexTex({ re, im }: Complex, factor = 1): string {
  const pi = factor === Math.PI;
  const component = (value: number) => {
    const normalized = Math.abs(value) / factor;
    if (!pi) return mathNumber(normalized);
    return (Math.abs(normalized - 1) < 1e-10 ? '' : mathNumber(normalized)) + '\\pi';
  };
  const real = Math.abs(re) < 1e-10 ? '' : (re < 0 ? '-' : '') + component(re);
  if (Math.abs(im) < 1e-10) return real || '0';
  const sign = im < 0 ? '-' : real ? '+' : '';
  return real + sign + 'j' + component(im);
}

export function frequencyTex(omega: number): string {
  return String.raw`\omega=${mathNumber(omega)}\,\mathrm{rad/s}`;
}
