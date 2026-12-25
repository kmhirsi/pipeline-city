// The small helpers the stage's pointer gestures share (`gestures.ts`).
export const clampTo = (n: number, a: number, b: number): number => Math.max(a, Math.min(b, n));
