// A copy of a material that draws as the material does. Three's own `clone` leaves out the patches of the shader and the defines: a palette mesh
// (`palettematerial.ts`) then lost the metal of each of its colours, and copper turned grey.
import type { Material } from 'three';

/** `clone`, with the shader's patches and the defines of `was`. The textures are shared. */
export function copyMaterial<T extends Material>(was: T): T {
  const m = was.clone();
  // oxlint-disable-next-line typescript/unbound-method -- the copy calls the hook as its own method; a bound one would change the program key, which reads the hook's source
  m.onBeforeCompile = was.onBeforeCompile;
  // oxlint-disable-next-line typescript/unbound-method -- the same
  m.customProgramCacheKey = was.customProgramCacheKey;
  // (without them a sheet of art read its picture as linear, and shone)
  if (was.defines) {
    m.defines = { ...was.defines };
  }
  return m;
}
