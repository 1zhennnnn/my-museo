import {test} from 'node:test';
import assert from 'node:assert/strict';
import {arcReach,benchSection,extent,stairSection,sweptArc} from './sweep.ts';

const near=(a:number,b:number,slack=.02)=>
  assert.ok(Math.abs(a-b)<slack,`${a.toFixed(3)} != ${b.toFixed(3)}`);

test('the bench is as long as its arc and as deep as its section',()=>{
  const bench=sweptArc(2.1,2.2,benchSection);
  const {size,lo,hi}=extent(bench);
  // Between the chord struck at the nominal radius and the one struck at
  // the outside of the section: the ends taper in, so the widest point is
  // somewhere between the two and nowhere near either extreme.
  const bare=2*2.1*Math.sin(2.2/2), full=2*(2.1+.52)*Math.sin(2.2/2);
  assert.ok(size[0]>bare&&size[0]<full,
    `${size[0].toFixed(2)} should be between ${bare.toFixed(2)} and ${full.toFixed(2)}`);
  assert.ok(size[0]>4,'a bench the visitor can sit on');
  near(size[1],.482);                 // the domed top, from the floor
  near(lo[1],0);                      // and it sits on the floor
  // And it stands where it is put: the middle of the arc's centre line on
  // the origin, the section reaching half its width in front of that, and
  // the ends curving away behind — not the whole piece a radius further out.
  near(hi[2],.52);
  assert.ok(lo[2]<-.3,'the ends sweep back behind the middle');
});

test('the ends close to a point, so there is no flat cut',()=>{
  const {position}=sweptArc(2.1,2.2,benchSection);
  const n=benchSection.length;
  const first=[...Array(n)].map((_,j)=>position.slice(j*3,j*3+3));
  for(const p of first.slice(1))
    for(let k=0;k<3;k++)near(p[k],first[0][k],1e-6);
});

test('the middle of the arc sits on the origin',()=>{
  // What placed the bench out of shot: with the origin at the centre of
  // curvature the whole piece was `radius` further out than its placement.
  for(const r of [1.4,2.4,4]){
    const {position}=sweptArc(r,2.2,benchSection);
    const mid=Math.floor((position.length/3)/2);
    const z=position[mid*3+2], x=position[mid*3];
    near(x,0,.3);near(z,0,.05);
  }
});

test('a longer bench is longer, not fatter',()=>{
  const a=extent(sweptArc(2.1,1.4,benchSection)).size;
  const b=extent(sweptArc(2.1,2.6,benchSection)).size;
  assert.ok(b[0]>a[0],'span should drive the length');
  near(a[1],b[1]);
});

test('every triangle refers to a vertex that exists',()=>{
  const {position,index}=sweptArc(2.1,2.2,benchSection,{steps:12});
  const count=position.length/3;
  for(const i of index)assert.ok(i<count,`index ${i} of ${count}`);
  assert.equal(index.length%3,0);
});

test('an arc takes up much less floor toward its concave side than across it',()=>{
  const {inner,bulk}=arcReach(2.4,2.2,benchSection);
  near(inner,.52);
  assert.ok(bulk>2&&bulk<3.2,`${bulk.toFixed(2)} across`);
  assert.ok(inner<bulk/3,'the thing is a band, not a disc');
});

test('a rise turns the arc into a helix the stairs can be cut from',()=>{
  const climb=9.4;
  const {position}=sweptArc(13,1.23,stairSection,{steps:40,round:0,rise:climb});
  const n=stairSection.length, rings=position.length/3/n;
  const low=[],high=[];
  for(let j=0;j<n;j++){
    low.push(position[j*3+1]);
    high.push(position[((rings-1)*n+j)*3+1]);
  }
  // The TREAD is the top of the section; the soffit hangs below it.
  near(Math.max(...low),0,1e-6);
  near(Math.max(...high),climb,1e-6);
  // Monotonic: every ring is higher than the one before it. How big a step
  // a VISITOR takes is a different question, and belongs with the walk —
  // see building.test.ts, which knows the speed and the frame clamp.
  for(let s=1;s<rings;s++){
    const a=position[((s-1)*n)*3+1], b=position[(s*n)*3+1];
    assert.ok(b>a,`ring ${s} should be above ${s-1}`);
  }
});

test('with no rounding the flight keeps its full width at both ends',()=>{
  const {position}=sweptArc(13,1.23,stairSection,{steps:12,round:0,rise:4});
  const n=stairSection.length;
  // Measured from the centre of curvature, which sits a radius behind the
  // origin — the sweep puts the middle of the arc on the origin, not the
  // compass point that drew it.
  const spread=(ring:number)=>{
    let lo=Infinity,hi=-Infinity;
    for(let j=0;j<n;j++){
      const x=position[(ring*n+j)*3], z=position[(ring*n+j)*3+2]+13;
      const d=Math.hypot(x,z);
      lo=Math.min(lo,d);hi=Math.max(hi,d);
    }
    return hi-lo;
  };
  near(spread(0),spread(6),.02);
});
