export interface LinearPiece {
  startSeconds: number;
  value: number;
  slopePerSecond: number;
}

// Breakpoints are ordered and right-continuous. Before the first one, the signal is zero.
export type LinearSignal = readonly LinearPiece[];

const zeroLine: LinearPiece = { startSeconds: 0, value: 0, slopePerSecond: 0 };

function pieceAt(signal: LinearSignal, timeSeconds: number): LinearPiece {
  for (let index = signal.length - 1; index >= 0; index -= 1) {
    if (signal[index].startSeconds <= timeSeconds) return signal[index];
  }
  return zeroLine;
}

export function evaluateLinear(signal: LinearSignal, timeSeconds: number): number {
  const piece = pieceAt(signal, timeSeconds);
  return piece.value + piece.slopePerSecond * (timeSeconds - piece.startSeconds);
}

export function shiftLinear(signal: LinearSignal, seconds: number): LinearSignal {
  return signal.map((piece) => ({ ...piece, startSeconds: piece.startSeconds + seconds }));
}

export function combineLinear(
  first: LinearSignal,
  second: LinearSignal,
  a: number,
  b: number,
): LinearSignal {
  const boundaries = new Set([...first, ...second].map((piece) => piece.startSeconds));
  return [...boundaries].sort((left, right) => left - right).map((startSeconds) => ({
    startSeconds,
    value: a * evaluateLinear(first, startSeconds) + b * evaluateLinear(second, startSeconds),
    slopePerSecond:
      a * pieceAt(first, startSeconds).slopePerSecond
      + b * pieceAt(second, startSeconds).slopePerSecond,
  }));
}
