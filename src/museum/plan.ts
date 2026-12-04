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
    // Centres, not leading edges: bay 0 sits ON the far end's apex rather
    // than half a bay past it.
    const along=i*bayWidth;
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
 * Walk the perimeter from the apex of the FAR end, running toward -x: the
 * second half of that end, down the -x flank, round the near end, up the +x
 * flank, and back over the first half of the far end.
 *
 * It used to start at the middle of the +x flank, and that quietly decided
 * whether any bay stood on the room's axis at all. A bay lands in the first
 * flank section when (i + 1/2)·w < sides·w/2, so with an odd number of
 * flank bays the far end's apex falls BETWEEN two bays — the one place the
 * whole shape is built around, and nothing there. Starting the walk at the
 * apex makes bay 0 the axis by construction, for every room size.
 */
function at(along:number,half:number,straight:number,c:{cx:number;cz:number}){
  const quarter=straight/2, arc=Math.PI*half, apex=c.cz+quarter;
  let s=along;
  // The far end, from its apex round to the -x junction. Bearings on an end
  // run from 0 at +x through pi/2 at the apex to pi at -x.
  if(s<arc/2){
    const a=Math.PI/2+s/half;
    return {x:c.cx+Math.cos(a)*half,z:apex+Math.sin(a)*half,
      facing:inward(a),curve:half};
  }
  s-=arc/2;
  // The -x flank, running back toward -z.
  if(s<straight)
    return {x:c.cx-half,z:c.cz+quarter-s,facing:Math.PI/2,curve:0};
  s-=straight;
  // The near end, from its -x junction round to +x.
  if(s<arc){
    const a=Math.PI+s/half;
    return {x:c.cx+Math.cos(a)*half,z:c.cz-quarter+Math.sin(a)*half,
      facing:inward(a),curve:half};
  }
  s-=arc;
  // The +x flank, running back toward +z.
  if(s<straight)
    return {x:c.cx+half,z:c.cz-quarter+s,facing:-Math.PI/2,curve:0};
  s-=straight;
  // And the first half of the far end, closing the loop at the apex.
  const a=s/half;
  return {x:c.cx+Math.cos(a)*half,z:apex+Math.sin(a)*half,
    facing:inward(a),curve:half};
}

/** True where (x, z) is inside the racetrack, inset by `margin`. */
export function inside(h:Hall,x:number,z:number,margin=0){
  const dx=x-h.cx, dz=z-h.cz, quarter=h.straight/2, r=h.half-margin;
  if(r<=0)return false;
  if(Math.abs(dz)<=quarter)return Math.abs(dx)<=r;
  const d=Math.abs(dz)-quarter;
  return Math.hypot(dx,d)<=r;
}

/**
 * The outline as a closed ring of points, for anything that has to DRAW the
 * room rather than ask questions about it.
 *
 * `inside()` knew the shape and the floor did not: the floor was a disc of
 * `hall.radius`, which on a racetrack is the half-width. It stopped eight
 * metres short of each end, so the visitor arrived standing past the edge of
 * the stone they were walking on and the ceremonial steps hung over nothing.
 * One outline, read by both.
 *
 * Anticlockwise from the far end's apex, matching the order the bays are
 * laid out in. `out` widens it — the apron the floor carries past the wall.
 */
export function outline(h:Hall,out=0,perEnd=28):{x:number;z:number}[]{
  const r=h.half+out, quarter=h.straight/2, ring:{x:number;z:number}[]=[];
  const arc=(cz:number,from:number)=>{
    for(let i=0;i<=perEnd;i++){
      const a=from+Math.PI*i/perEnd;
      ring.push({x:h.cx+Math.cos(a)*r,z:cz+Math.sin(a)*r});
    }
  };
  // The far end, +x junction round to -x; then the near end, -x round to +x.
  // The two straight flanks are the segments BETWEEN those arcs, which a
  // closed polygon draws for free.
  arc(h.cz+quarter,0);
  arc(h.cz-quarter,Math.PI);
  return ring;
}
