/** How strong the sheet of RGB light in a still case is (`world/stillglow.ts`). */
const GLOW = 0.017;
/** How bright the sheet is in the case of `m` while its lights are `on` (0 to 1). */
export const glowGain = (m: { readonly caseRgb: boolean }, on: number): number => (m.caseRgb ? GLOW * on : 0);
