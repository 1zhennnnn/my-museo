import * as T from 'three';

// A closed, twisting bronze ribbon. Varying width and depth produce a different
// silhouette as the visitor walks around it.
export function ribbon() {
  const vertices:number[]=[],indices:number[]=[];
  const segments=200, sides=18;
  const center=(t:number)=>new T.Vector3(.46*Math.sin(t)+.18*Math.sin(2*t+.25), .98*Math.cos(t), .39*Math.sin(2*t-.4));
  for(let i=0;i<=segments;i++){
    const t=Math.PI*2*i/segments, c=center(t);
    const tangent=center(t+.001).sub(center(t-.001)).normalize();
    const u=new T.Vector3(0,0,1).cross(tangent).normalize();
    u.applyAxisAngle(tangent,.7*Math.sin(t-.4)+.62);
    const v=new T.Vector3().crossVectors(tangent,u).normalize();
    for(let j=0;j<=sides;j++){
      const a=j*2*Math.PI/sides;
      const p=c.clone().addScaledVector(u,(.18+.09*Math.cos(t*2+.5))*Math.cos(a)).addScaledVector(v,.11*Math.sin(a));
      vertices.push(p.x,p.y,p.z);
      if(i<segments&&j<sides){
        const k=i*(sides+1)+j;indices.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1);
      }
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
