// A number out of an array, for the bake's index arithmetic. Pure.

/** The number at `i`; 0 outside the array (the bake's indices stay inside). */
export const num = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;

// The same for one kind of array each. A read site that meets several kinds is slow in V8 (three times, in the occlusion's rays): a hot loop
// uses these, and each site then meets one kind.
export const f32 = (a: Float32Array, i: number): number => a[i] ?? 0;
export const f64 = (a: Float64Array, i: number): number => a[i] ?? 0;
export const i32 = (a: Int32Array, i: number): number => a[i] ?? 0;
export const u32 = (a: Uint32Array, i: number): number => a[i] ?? 0;
