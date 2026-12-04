// THE KIT OF PARTS. The arcade used to be drawn as boxes: one bay was a
// hundred-odd of them, the ring was fourteen hundred draw calls, and the
// silhouette of a cornice made of three stacked cubes reads as three stacked
// cubes from any distance. The stonework is modelled in Blender instead
// (`tools/blender/bay.py`, `npm run assets`) and loaded here.
//
// The modules arrive FLAT, and that is deliberate. The rotunda's radius is
// decided by how many galleries the visitor keeps, so a module baked at one
// radius would be wrong at every other; bending a flat module is the twenty
// lines below, and it means the same file serves a museum of three rooms and
// one of eleven.
import * as T from 'three';

/**
 * One vertex of a flat module, placed on an arc about the origin.
 *
 * The module runs `-W/2 .. W/2` along x, up in y, and `out` in z with +z
 * toward the room; its x = 0, z = 0 line is the middle of the wall's
 * thickness. A screen's `radius` is measured to its *concave* face — the one
 * facing the room — so the wall's middle sits half a thickness further out,
 * and an arc length of x at the concave face subtends x/radius.
 *
 * The result is in hall-local space with the module's middle looking along
 * +z, so a bay anywhere in the ring is the same geometry turned about y.
 */
export function bendPoint(x:number,y:number,z:number,radius:number,thickness:number){
  const t=x/radius, r=radius+thickness/2-z;
  return [Math.sin(t)*r,y,Math.cos(t)*r] as [number,number,number];
}

/**
 * The same, over a whole geometry. Normals are recomputed rather than rotated
 * because bending is not a rigid motion — the inner face of the wall ends up
 * slightly compressed and the outer face stretched, and a rotated normal
 * would be subtly wrong on every curved surface.
 */
export function bend(source:T.BufferGeometry,radius:number,thickness:number){
  // A straight flank of the hall is a bay with no curvature at all, and the
  // module is already built flat — so there is nothing to do but hand it
  // back. Bending it to a very large radius would nearly work, which is
  // worse: it would be wrong by a hair everywhere and right nowhere.
  if(!radius)return source.clone();
  const geometry=source.clone();
  const position=geometry.getAttribute('position') as T.BufferAttribute;
  for(let i=0;i<position.count;i++){
    const [x,y,z]=bendPoint(position.getX(i),position.getY(i),position.getZ(i),
      radius,thickness);
    position.setXYZ(i,x,y,z);
  }
  position.needsUpdate=true;
  geometry.deleteAttribute('normal');
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export interface Part {
  /** The Blender material the primitive carried: 'stone' or 'trim'. */
  material:string;
  geometry:T.BufferGeometry;
}

/**
 * Pull the primitives out of a loaded glTF scene. Blender writes one
 * primitive per material, so this comes back as the stonework and the
 * mouldings separately — which is what lets each be one instanced draw call
 * with this project's own painted surfaces rather than Blender's flat colour.
 */
export function parts(scene:T.Object3D):Part[] {
  const found:Part[]=[];
  scene.traverse(node=>{
    const mesh=node as T.Mesh;
    if(!mesh.isMesh)return;
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    const groups=mesh.geometry.groups.length?mesh.geometry.groups:
      [{start:0,count:Infinity,materialIndex:0}];
    for(const group of groups){
      const material=materials[group.materialIndex??0];
      const piece=mesh.geometry.clone();
      if(groups.length>1){
        piece.clearGroups();
        piece.setDrawRange(group.start,group.count);
      }
      found.push({material:material?.name||'stone',geometry:piece});
    }
  });
  return found;
}
