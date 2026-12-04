// THE SHAPE OF THE HALL.
//
// It was a circle: the ring divided into equal places and the radius read
// back from the bay width. That is a drum, and the design is not a drum —
// its views look down a long room, a window wall running away to a lit
// opening at the far end, and its cutaway is an oval half again as long as
// it is wide. A rotunda has no "away".
//
// So the plan is a racetrack: two straight flanks closed by two half-round
// ends. That shape is long, and it keeps the one property the whole kit
// rests on — there are still only TWO kinds of bay, a straight one and an
// end one, so each is modelled once, bent once and instanced. An ellipse
// would read just as well and would need a different bend for every bay.

/** One place on the perimeter, measured to the middle of its inner face. */
export interface Bay {
  index:number;
  x:number; z:number;
  /** The bearing its face looks along, toward the inside of the hall. */
  facing:number;
  /** 0 on a straight flank; the radius it is bent to on an end. */
  curve:number;
  /** How far round the perimeter its middle sits. */
  along:number;
}

export interface Hall {
  cx:number; cz:number; base:number;
  /** Half the width: the radius of each half-round end. */
  half:number;
  /** The length of each straight flank, between the two ends. */
  straight:number;
  bays:Bay[];
  perimeter:number;
}

/**
 * `ends` is how many bays each half-round end is divided into, which is what
 * fixes the width; `sides` how many each straight flank takes, which is what
 * makes the room long. Keeping both whole means no bay ever straddles the
 * join between a flank and an end — which would need a bay that is part
 * straight and part curved, and there is no such module.
 */
export function layout(bayWidth:number,ends:number,sides:number,
  centre={cx:0,cz:0,base:0}):Hall{
  const half=ends*bayWidth/Math.PI;
  const straight=sides*bayWidth;
  const perimeter=2*straight+2*Math.PI*half;
  const bays:Bay[]=[];
  const n=2*ends+2*sides;

  for(let i=0;i<n;i++){
    const along=(i+.5)*bayWidth;
    bays.push({index:i,along,...at(along,half,straight,centre)});
  }
  return {...centre,half,straight,bays,perimeter};
}

/**
 * Which way a point `a` radians round an end faces, in the slot convention
 * where a bearing f means the direction (sin f, cos f). The inward normal
 * is -(cos a, sin a), and `a + pi/2` — which this was — only happens to
 * agree with that at the very top of the arc.
 */
const inward=(a:number)=>Math.atan2(-Math.cos(a),-Math.sin(a));

/**
 * Walk the perimeter anticlockwise from the middle of the +x flank. The
 * order is: up the +x flank, round the far end, down the -x flank, round
 * the near end and back.
 */
function at(along:number,half:number,straight:number,c:{cx:number;cz:number}){
  const quarter=straight/2, arc=Math.PI*half;
  let s=along;
  // First half of the +x flank, running toward +z.
  if(s<quarter)
    return {x:c.cx+half,z:c.cz+s,facing:-Math.PI/2,curve:0};
  s-=quarter;
  // The far end, from facing -x round to facing +x.
  if(s<arc){
    const a=s/half;                       // 0 at +x, pi at -x
    return {x:c.cx+Math.cos(a)*half,z:c.cz+quarter+Math.sin(a)*half,
      facing:inward(a),curve:half};
  }
  s-=arc;
  // The -x flank, running back toward -z.
  if(s<straight)
    return {x:c.cx-half,z:c.cz+quarter-s,facing:Math.PI/2,curve:0};
  s-=straight;
  // The near end.
  if(s<arc){
    const a=Math.PI+s/half;
    return {x:c.cx+Math.cos(a)*half,z:c.cz-quarter+Math.sin(a)*half,
      facing:inward(a),curve:half};
  }
  s-=arc;
  // And the second half of the +x flank, closing the loop.
  return {x:c.cx+half,z:c.cz-quarter+s,facing:-Math.PI/2,curve:0};
}

/** True where (x, z) is inside the racetrack, inset by `margin`. */
export function inside(h:Hall,x:number,z:number,margin=0){
  const dx=x-h.cx, dz=z-h.cz, quarter=h.straight/2, r=h.half-margin;
  if(r<=0)return false;
  if(Math.abs(dz)<=quarter)return Math.abs(dx)<=r;
  const d=Math.abs(dz)-quarter;
  return Math.hypot(dx,d)<=r;
}
