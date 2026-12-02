// Curved freestanding screens, the exhibition form used in place of closed
// rooms: a continuous hall divided by arcs you walk around rather than through.
// Each screen is faceted into short segments so the visible geometry and the
// axis-aligned collision boxes are the same shape — no invisible walls.
import type { BoxSpec, Bounds } from './room';

export interface ScreenSpec {
  /** Mid-point of the concave face, at floor level. */
  x: number; z: number; base: number;
  /** Direction the concave face looks toward, matching the slot yaw convention. */
  facing: number;
  radius: number;
  /** Arc swept, in radians. */
  span: number;
  height: number;
  thickness: number;
}

export interface ArcPoint { x: number; z: number; yaw: number }

/** Points along the concave face, from one end of the arc to the other. */
export function arcPoints(s: ScreenSpec, count: number): ArcPoint[] {
  const cx = s.x + Math.sin(s.facing) * s.radius;
  const cz = s.z + Math.cos(s.facing) * s.radius;
  const mid = Math.atan2(s.x - cx, s.z - cz);
  return Array.from({length: count}, (_, i) => {
    const t = mid + ((count === 1 ? .5 : i / (count - 1)) - .5) * s.span;
    return {x: cx + Math.sin(t) * s.radius, z: cz + Math.cos(t) * s.radius, yaw: t};
  });
}

/** One box per facet. Used for both the mesh and the collision footprint. */
export function screenSegments(s: ScreenSpec, facets: number): (BoxSpec & {yaw: number})[] {
  const points = arcPoints(s, facets + 1);
  const out: (BoxSpec & {yaw: number})[] = [];
  for (let i = 0; i < facets; i++) {
    const a = points[i], b = points[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) continue;
    out.push({
      center: [(a.x + b.x) / 2, s.base + s.height / 2, (a.z + b.z) / 2],
      size: [s.thickness, s.height, length + s.thickness * .5],
      yaw: Math.atan2(dx, dz),
    });
  }
  return out;
}

/**
 * Collision footprints. A rotated facet has no exact axis-aligned box, so the
 * arc is sampled more finely here than it is drawn; each short step stays close
 * to its own bounding box and the screen does not collide wider than it looks.
 */
export function screenFootprints(s: ScreenSpec, steps = 28): (Bounds & {bottom: number; top: number})[] {
  const points = arcPoints(s, steps + 1);
  const half = s.thickness / 2;
  const out: (Bounds & {bottom: number; top: number})[] = [];
  for (let i = 0; i < steps; i++) {
    const a = points[i], b = points[i + 1];
    out.push({
      minX: Math.min(a.x, b.x) - half, maxX: Math.max(a.x, b.x) + half,
      minZ: Math.min(a.z, b.z) - half, maxZ: Math.max(a.z, b.z) + half,
      bottom: s.base, top: s.base + s.height,
    });
  }
  return out;
}

/**
 * A hanging position on a screen: `fraction` runs along the arc and `back`
 * picks the convex face. Returns centre and yaw in the slot convention, where
 * the normal is (sin yaw, cos yaw). The concave face looks back toward the
 * arc's centre, so its yaw is the sweep angle turned through half a turn.
 */
export function screenFace(s: ScreenSpec, fraction: number, back = false) {
  const cx = s.x + Math.sin(s.facing) * s.radius;
  const cz = s.z + Math.cos(s.facing) * s.radius;
  const mid = Math.atan2(s.x - cx, s.z - cz);
  const t = mid + (fraction - .5) * s.span;
  const reach = s.radius + (back ? 1 : -1) * (s.thickness / 2 + .02);
  return {
    x: cx + Math.sin(t) * reach,
    z: cz + Math.cos(t) * reach,
    yaw: back ? t : t + Math.PI,
  };
}
