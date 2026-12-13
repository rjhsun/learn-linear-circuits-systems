import type { LinearSignal } from './math/linear-signal';

export const durationSeconds = 0.014;
export const tauSeconds = 0.0008;

export const firstPulse: LinearSignal = [
  { startSeconds: 0.001, value: 1, slopePerSecond: 0 },
  { startSeconds: 0.006, value: 0, slopePerSecond: 0 },
];

export const secondPulse: LinearSignal = [
  { startSeconds: 0.003, value: 0, slopePerSecond: 1_000 },
  { startSeconds: 0.004, value: 1, slopePerSecond: 0 },
  { startSeconds: 0.007, value: 1, slopePerSecond: -500 },
  { startSeconds: 0.009, value: 0, slopePerSecond: 0 },
];
