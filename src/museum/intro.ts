// THE OPENING, as a timetable rather than a pile of timeouts. One clock, read
// by everyone who has to move: the cube gathers, the camera comes down the
// axis of the hall, and the interface arrives last.
//
// The stages are the ones the design calls for, in milliseconds from the first
// frame the hall is drawn:
//
//   0 – 800    the room, the dais, and the cube's pieces standing apart
//   800 – 2200 the pieces gather into the cube
//   2200 – 3400 the camera moves in along the axis and levels off
//   3400 – 4000 the interface fades in; from here it is a visit
//
// Nothing here waits on a load: the clock starts when the scene is ready, so
// the first stage is a held composition and never a black screen.
export const stages={hold:800, gather:2200, travel:3400, settle:4000} as const;

/**
 * The clock itself, held as one mutable object rather than React state: the
 * opening touches the camera and twenty-six cubies on every frame, and running
 * that through a re-render of the whole page four times a second would make
 * the move it is trying to play stutter. React is told once, when it ends.
 */
export interface Opening {t:number; cube:number; camera:number; live:boolean}
export const newOpening=(playing:boolean):Opening=>
  playing?{t:0,cube:0,camera:0,live:false}:{t:stages.settle,...settled};

/** Advances the clock and returns true on the frame the opening finishes. */
export function advance(o:Opening,deltaMs:number):boolean{
  if(o.live)return false;
  o.t+=deltaMs;
  const now=readIntro(o.t);
  o.cube=now.cube;o.camera=now.camera;
  if(!now.live)return false;
  o.live=true;return true;
}
/** Jump to the end, for the skip control and for reduced motion. */
export function finish(o:Opening){o.t=stages.settle;}

export interface Intro {
  /** 0 before the pieces move, 1 once the cube is whole. */
  cube:number;
  /** 0 at the far viewpoint, 1 at the standing one. */
  camera:number;
  /** 0 to 1 as the interface arrives. */
  chrome:number;
  /** True once the visitor may walk, click and travel. */
  live:boolean;
}
export const settled:Intro={cube:1,camera:1,chrome:1,live:true};

const span=(t:number,from:number,to:number)=>
  Math.min(1,Math.max(0,(t-from)/(to-from)));
/** Out-cubic: most of the distance early, then a long settle. */
export const easeOut=(u:number)=>1-Math.pow(1-u,3);
/** In-out-cubic, for the camera, which must not start or stop abruptly. */
export const easeBoth=(u:number)=>
  u<.5 ? 4*u*u*u : 1-Math.pow(-2*u+2,3)/2;

export function readIntro(elapsed:number):Intro{
  return {
    cube:easeOut(span(elapsed,stages.hold,stages.gather)),
    camera:easeBoth(span(elapsed,stages.gather,stages.travel)),
    chrome:span(elapsed,stages.travel,stages.settle),
    live:elapsed>=stages.settle,
  };
}
