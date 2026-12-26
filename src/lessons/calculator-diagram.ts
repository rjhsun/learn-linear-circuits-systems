import type { SystemKey } from '../math/systems';

export function schematic(key: SystemKey): string {
  const wire = 'circuit-wire';
  if (key === 'delay') return '<path class="' + wire + '" d="M5 18H31m57 0h27M31 6h57v24H31z"/>'
    + '<text class="circuit-label" x="59" y="22" text-anchor="middle"><tspan class="variable">τ</tspan><tspan class="variable subscript" dy="2.5">d</tspan></text>';
  const top = key === 'rcLow'
    ? 'M5 9H24l4 -4 5 8 5 -8 5 8 5 -8 5 8 4 -4h58'
    : key === 'rcHigh' ? 'M5 9H37m0 -6v12m6 -12v12m0 -6h72'
      : key === 'rlcLow' ? 'M5 9H14l4 -4 4 8 4 -8 4 8 4 -4H44q5 -11 10 0q5 -11 10 0q5 -11 10 0h41'
        : 'M5 9H14q5 -11 10 0q5 -11 10 0q5 -11 10 0h8m0 -6v12m6 -12v12m0 -6h57';
  const shunt = key === 'rcLow' || key === 'rlcLow'
    ? 'M92 9v10m-7 0h14m-14 5h14m-7 0v10'
    : 'M92 9v4l-4 2 8 3 -8 3 8 3 -8 3 4 2v5';
  return '<path class="' + wire + '" d="' + top + shunt + 'M5 34H115"/><circle class="circuit-node" cx="92" cy="9" r="1.6"/>';
}
