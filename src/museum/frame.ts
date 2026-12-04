// Picture frames with a section.
//
// A frame was two boxes: a big flat one and a smaller flat one in front of
// it. That reads as two boxes. Every frame in the design is gold with a
// moulding on it, and what makes a moulding is the curve of its section
// catching light along its length — the one thing a box cannot do.
//
// Each picture is a different shape, so a modelled frame would not fit any
// of them. The section is swept round the picture's own rectangle instead:
// an extruded ring with a bevel, which gives the outer edge a chamfer and
// the inner edge a return, and costs one geometry per distinct size.
import * as T from 'three';

const made=new Map<string,T.BufferGeometry>();

/**
 * `w` and `h` are the picture; `band` is how far the frame stands out from
 * it all round, and `depth` how far it stands off the wall.
 *
 * Geometries are shared by size, because a wall of six pictures at three
 * sizes should cost three frames and not six.
 */
export function frameGeometry(w:number,h:number,band=.17,depth=.13){
  const key=[w,h,band,depth].map(v=>v.toFixed(3)).join('/');
  const found=made.get(key);
  if(found)return found;

  const rect=(s:T.Shape|T.Path,x:number,y:number)=>{
    s.moveTo(-x,-y);s.lineTo(x,-y);s.lineTo(x,y);s.lineTo(-x,y);s.closePath();
  };
  // The bevel opens a hole out by its own size at the front and back faces,
  // so the opening is cut short by that much to begin with: the frame then
  // laps over the edge of the picture the way a real one holds a canvas,
  // instead of leaving a gap of bare wall all round it.
  const lip=band*.42;
  const outer=new T.Shape();
  rect(outer,w/2+band,h/2+band);
  const hole=new T.Path();
  rect(hole,w/2-lip,h/2-lip);
  outer.holes.push(hole);

  const geometry=new T.ExtrudeGeometry(outer,{
    depth,bevelEnabled:true,
    // A deep, shallow-angled bevel: the long soft highlight down a gilt
    // moulding comes from the slope, not from the step.
    bevelSize:lip,bevelThickness:depth*.5,bevelSegments:3,
    curveSegments:1,steps:1,
  });
  geometry.center();
  geometry.computeVertexNormals();
  made.set(key,geometry);
  return geometry;
}

/** The gilding, and the darker choice a curator can make instead. */
export const gilt={color:'#bf9549',roughness:.33,metalness:.78,envMapIntensity:1.6};
export const ebony={color:'#2b2c27',roughness:.72,metalness:.06,envMapIntensity:.9};
