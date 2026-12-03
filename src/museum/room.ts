// Shared geometry primitives for the detached spaces. The original Beaux-Arts
// wing that used to live here — its walls, arcade, vaults, courts and their
// collision boxes — was removed once the hall stopped being a courtyard inside
// it: nothing led there, the studio no longer opened in it, and keeping it in
// the scene forced the dreamscape to share its cream sky and brown fog.
// Coordinates are metres, Y is up.
import type { Vec3 } from './collection.ts';
export interface BoxSpec { center: Vec3; size: Vec3 }
export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number }

// Floor-level metres throughout the museum; desktop eye height is local to the rig.
export const eyeHeight = 1.68;
/** Fallback for the curation studio when there is no gallery to open in yet. */
export const studioSpawn: Vec3 = [0, eyeHeight, 10.32];

export function footprint({center:[x,,z],size:[w,,d]}: BoxSpec): Bounds {
  return {minX:x-w/2, maxX:x+w/2, minZ:z-d/2, maxZ:z+d/2};
}
