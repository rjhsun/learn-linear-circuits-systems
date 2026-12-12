import type { LinearPiece, LinearSignal } from './linear-signal';

interface FilterPiece extends LinearPiece {
  initialOutput: number;
}

function advance(piece: FilterPiece, elapsedSeconds: number, tauSeconds: number): number {
  // Exact zero-state evolution within a segment with affine input.
  const step = -Math.expm1(-elapsedSeconds / tauSeconds);
  const ramp = elapsedSeconds - tauSeconds * step;
  return piece.initialOutput
    + (piece.value - piece.initialOutput) * step
    + piece.slopePerSecond * ramp;
}

export function rcLowPass(signal: LinearSignal, tauSeconds: number): (timeSeconds: number) => number {
  if (!(tauSeconds > 0 && Number.isFinite(tauSeconds))) {
    throw new RangeError('The time constant must be finite and positive.');
  }

  const segments: FilterPiece[] = [];
  for (const piece of signal) {
    const previous = segments.at(-1);
    const initialOutput = previous
      ? advance(previous, piece.startSeconds - previous.startSeconds, tauSeconds)
      : 0;
    segments.push({ ...piece, initialOutput });
  }

  return (timeSeconds) => {
    for (let index = segments.length - 1; index >= 0; index -= 1) {
      const elapsed = timeSeconds - segments[index].startSeconds;
      if (elapsed >= 0) return advance(segments[index], elapsed, tauSeconds);
    }
    return 0;
  };
}
