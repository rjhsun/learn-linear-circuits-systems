export interface TimePoint {
  seconds: number;
  value: number;
}

export const plotSize = { width: 400, height: 100 } as const;

export function tracePath(points: readonly TimePoint[], durationSeconds: number): string {
  return points.map(({ seconds, value }, index) => {
    const x = (seconds / durationSeconds * plotSize.width).toFixed(2);
    const y = (plotSize.height / 2 - value * 22).toFixed(2);
    return (index === 0 ? 'M' : 'L') + x + ' ' + y;
  }).join('');
}

export function setTrace(plot: HTMLElement, name: string, data: string): void {
  const trace = plot.querySelector<SVGPathElement>('path[data-trace="' + name + '"]');
  if (!trace) throw new Error('Missing trace for ' + name);
  trace.setAttribute('d', data);
}
