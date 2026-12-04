// Curved freestanding screens, the exhibition form used in place of closed
// rooms: tall arcs standing in the open that you walk around, or through where
// one carries a doorway. Each screen is faceted into short segments so the
// visible geometry and the axis-aligned collision boxes are the same shape —
// no invisible walls, and no wall where an opening is drawn.
import type { BoxSpec, Bounds } from './room.ts';

export interface ScreenSpec {
  /** Which place on the hall's outline this is. Everything about a bay — the
   *  arch, the wall over it, the slot a work hangs in — has to agree about
   *  WHICH bay, and a position is a poor name for one. */
  place: number;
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

/**
 * Points along the concave face. `from` and `to` are fractions of the span, so
 * a sub-range can be drawn and measured exactly rather than by rounding to
 * whole facets — which is what keeps a doorway the width it claims to be.
 */
export function arcPoints(s: ScreenSpec, count: number, from = 0, to = 1): ArcPoint[] {
  // A straight flank of the hall is a bay with no curvature. It is not an
  // arc of a very large radius — that fudge works until something divides
  // by the radius — so it is walked along its own face instead.
  if (!s.radius) {
    const run = s.span;                       // span is the length, in metres
    const ax = Math.cos(s.facing), az = -Math.sin(s.facing);
    return Array.from({length: count}, (_, i) => {
      const u = count === 1 ? .5 : i / (count - 1);
      const d = (from + (to - from) * u - .5) * run;
      return {x: s.x + ax * d, z: s.z + az * d, yaw: s.facing};
    });
  }
  const cx = s.x + Math.sin(s.facing) * s.radius;
  const cz = s.z + Math.cos(s.facing) * s.radius;
  const mid = Math.atan2(s.x - cx, s.z - cz);
  return Array.from({length: count}, (_, i) => {
    const u = count === 1 ? .5 : i / (count - 1);
    const t = mid + (from + (to - from) * u - .5) * s.span;
    return {x: cx + Math.sin(t) * s.radius, z: cz + Math.cos(t) * s.radius, yaw: t};
  });
}

/**
 * How many facets an arc deserves. A bay used to be twenty-two metres wide
 * and was drawn with a fixed count whatever its size; now that every bay is
 * the same modest width, the count follows the arc instead — a short wall
 * needs few boxes, and a fixed twenty-four on each of fourteen bays would
 * cost more than the five huge ones it replaced.
 */
/**
 * How long a bay is, in metres along its own face. On a curved bay the span
 * is an angle and the length is the arc; on a straight one the span IS the
 * length. Three places were computing `radius * span` and getting zero for
 * every straight bay, which is how an opening came out nought wide.
 */
export function run(s:ScreenSpec){
  return s.radius?s.radius*s.span:s.span;
}

export function facets(s:ScreenSpec,every=1.3,from=0,to=1){
  return Math.max(3,Math.round(run(s)*Math.abs(to-from)/every));
}

/** One box per facet, over the whole arc or one sub-range of it. */
export function screenSegments(s: ScreenSpec, facets: number, from = 0, to = 1): (BoxSpec & {yaw: number})[] {
  const points = arcPoints(s, facets + 1, from, to);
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
export function screenFootprints(s: ScreenSpec, steps = 28, from = 0, to = 1): (Bounds & {bottom: number; top: number})[] {
  const points = arcPoints(s, steps + 1, from, to);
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
 * Half of the doorway, as a fraction of the span. An opening `width` metres
 * across the arc subtends width/radius radians; the geometry and the collision
 * boxes both take their gap from here, so the hole you see is the hole you can
 * walk through.
 */
export function openingHalf(s: ScreenSpec, width: number) {
  return Math.min(.46, width / run(s) / 2);
}

/**
 * A hanging position on a screen: `fraction` runs along the arc and `back`
 * picks the convex face. Returns centre and yaw in the slot convention, where
 * the normal is (sin yaw, cos yaw). The concave face looks back toward the
 * arc's centre, so its yaw is the sweep angle turned through half a turn.
 */
export function screenFace(s: ScreenSpec, fraction: number, back = false) {
  if (!s.radius) {
    const ax = Math.cos(s.facing), az = -Math.sin(s.facing);
    const d = (fraction - .5) * s.span, off = (back ? -1 : 1) * (s.thickness / 2 + .02);
    return {
      x: s.x + ax * d + Math.sin(s.facing) * off,
      z: s.z + az * d + Math.cos(s.facing) * off,
      yaw: back ? s.facing + Math.PI : s.facing,
    };
  }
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
