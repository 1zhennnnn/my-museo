// Sweeping a cross-section along an arc.
//
// Most of this museum's furniture is a shape dragged round a curve: the
// bench, and the mouldings that will follow it. three gives you a torus,
// whose section is a circle, and a circle is the one section no piece of
// furniture has — the bench built from a squashed torus read as a surfboard
// laid on edge from anywhere in the room.
//
// Kept apart from the components, and tested, because a mistake here is a
// thing that is the wrong size in the corner of a five-minute render.

/** A point of the section: `across` is radial, `out` is up. */
export type Section=[across:number,up:number][];

export interface Swept {position:Float32Array; index:Uint32Array}

export interface Sweep {
  steps?:number;
  /**
   * Fraction of the arc at each end over which the section shrinks to
   * nothing, giving a soft cap instead of a flat cut. Zero for anything that
   * has to meet something at its ends — a flight of stairs does not taper
   * into a point at the bottom.
   */
  round?:number;
  /** Height gained from one end of the arc to the other. A helix. */
  rise?:number;
  /**
   * How that height is spent along the arc, 0 to 1. The default is a
   * straight helix. A flight wants a flat stretch at the bottom, and the
   * SAME function has to be given to whatever decides where the visitor's
   * feet are — draw a helix and walk a profile and the two disagree about
   * where the first step is.
   */
  climb?:(t:number)=>number;
}

/**
 * `profile` is swept along an arc of `span` radians at `radius`, and the
 * MIDDLE OF THE ARC sits on the local origin — not the centre of curvature,
 * which is `radius` behind it on the concave side. A piece of furniture is
 * placed by where it is, not by where the compass point that drew it went:
 * leaving the origin at the centre of curvature put the bench two and a half
 * metres further out than its own placement said, which threw it from 34°
 * off the view axis to 64° and clean out of shot.
 *
 * With a `rise` the arc becomes a helix, which is all a curving flight of
 * stairs is: the bench and the staircase are the same sweep with different
 * sections and one of them climbing.
 */
export function sweptArc(radius:number,span:number,profile:Section,
  {steps=56,round=.11,rise=0,climb=(t:number)=>t}:Sweep={}):Swept{
  const n=profile.length;
  const position=new Float32Array((steps+1)*n*3);
  const index=new Uint32Array(steps*(n-1)*6);
  let p=0,i=0;
  for(let s=0;s<=steps;s++){
    const t=s/steps, a=(t-.5)*span;
    const u=round>0?Math.min(1,Math.min(t,1-t)/round):1;
    const k=Math.sqrt(Math.max(0,1-(1-u)*(1-u)));
    const lift=rise*climb(t);
    const sin=Math.sin(a), cos=Math.cos(a);
    for(let j=0;j<n;j++){
      const r=radius+profile[j][0]*k;
      position[p++]=sin*r;
      position[p++]=profile[j][1]*k+lift;
      position[p++]=cos*r-radius;
    }
  }
  for(let s=0;s<steps;s++)for(let j=0;j<n-1;j++){
    const a=s*n+j, b=a+n;
    index[i++]=a;index[i++]=b;index[i++]=a+1;
    index[i++]=a+1;index[i++]=b;index[i++]=b+1;
  }
  return {position,index};
}

/** The extent of a swept piece, for the tests and for placing it. */
export function extent({position}:Swept){
  const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<position.length;i+=3)for(let k=0;k<3;k++){
    lo[k]=Math.min(lo[k],position[i+k]);
    hi[k]=Math.max(hi[k],position[i+k]);
  }
  return {lo,hi,size:[hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]]};
}

/**
 * The bench in the design: wider than it is tall, a slightly domed top and
 * both ends rounded off. Measured in metres across the seat.
 */
export const benchSection:Section=[
  [-.50,.00],[-.52,.12],[-.52,.30],[-.49,.39],[-.40,.45],[-.22,.475],
  [0,.482],[.22,.475],[.40,.45],[.49,.39],[.52,.30],[.52,.12],[.50,.00],
];

/**
 * How much floor a swept arc actually occupies around the point it is placed
 * at: `inner` toward the concave side, `bulk` in the worst direction.
 *
 * These are not its radius of curvature, and treating them as one number is
 * what put the bench a metre and a half further from the middle of the hall
 * than it needed to be — a 2.4 m curvature was read as 2.4 m of floor, when
 * the thing is half a metre thick.
 */
export function arcReach(radius:number,span:number,profile:Section){
  let inner=0, outer=0;
  for(const [across] of profile){
    inner=Math.max(inner,-across);
    outer=Math.max(outer,across);
  }
  const lateral=(radius+outer)*Math.sin(span/2);
  const back=radius*(1-Math.cos(span/2))+outer;
  return {inner,bulk:Math.max(lateral,back)};
}

/**
 * The flight: a slab two and a half metres across with a soffit under it.
 * Closed, unlike the bench's section, because you see the underside of a
 * stair from the floor it climbs away from.
 */
export const stairSection:Section=[
  [-1.25,.00],[1.25,.00],[1.25,-.28],[-1.25,-.28],[-1.25,.00],
];

/**
 * The balustrade and its handrail, on the INNER edge of the flight — the
 * side facing the open hall, which is the side you could fall off. The wall
 * is on the other one.
 */
export const balustradeSection:Section=[
  [-1.21,.04],[-1.15,.04],[-1.15,1.04],[-1.21,1.04],[-1.21,.04],
];
export const handrailSection:Section=[
  [-1.26,1.04],[-1.10,1.04],[-1.08,1.10],[-1.10,1.16],[-1.26,1.16],
  [-1.28,1.10],[-1.26,1.04],
];
