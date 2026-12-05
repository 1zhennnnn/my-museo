'use client';
import {useEffect,useMemo} from 'react';
import {useLoader} from '@react-three/fiber';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Reflector} from 'three/examples/jsm/objects/Reflector.js';
import type {designHall,Surface} from './hallDesign';

type Design=ReturnType<typeof designHall>;
const stoneFiles=['white_plaster_02-diff','white_plaster_02-nor_gl','marble_01-diff','marble_01-nor_gl']
  .map(name=>'/materials/'+name+'.jpg');
const litUnits=['Arcade','Loggia','Orangery','Belvedere','CoralSalon','IrisSalon','SageSalon','StairWall'];
const lightFiles=litUnits.map(name=>'/models/hall-light-'+name+'.png');
const plasterNames=new Set(['Plaster','Limestone','Coral','Sage','Iris']);
const marbleNames=new Set(['Marble','Travertine']);

/** A flat unit's origin stays at the wall face. Transform normals by the
 * inverse transpose of the bend so bevels keep the normals authored in Blender. */
function curveUnit(source:T.BufferGeometry,r:number){
  const g=source.clone(),pos=g.getAttribute('position'),norm=g.getAttribute('normal');
  const n=new T.Vector3();
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),a=x/r,c=Math.cos(a),s=Math.sin(a),rr=r-z;
    pos.setXYZ(i,rr*s,pos.getY(i),r-rr*c);
    n.fromBufferAttribute(norm,i);const nx=n.x*r/rr;
    n.set(nx*c-n.z*s,n.y,nx*s+n.z*c).normalize();
    norm.setXYZ(i,n.x,n.y,n.z);
  }
  g.computeBoundingBox();g.computeBoundingSphere();return g;
}

function surfaceGeometry(s:Surface){
  const g=new T.BufferGeometry();
  const index:number[]=[];
  for(const f of s.faces)for(let i=1;i+1<f.length;i++)index.push(f[0],f[i],f[i+1]);
  g.setAttribute('position',new T.Float32BufferAttribute(s.points.flat(),3));g.setIndex(index);
  const uv=s.points.flatMap(([x,y,z])=>[x/3.4,(s.material==='Plaster'?z+y:z)/3.4]);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
}

function MarbleReflection({design}:{design:Design}){
  const mirror=useMemo(()=>{
    const s=design.surfaces.find(s=>s.material==='Marble')!;
    const geo=surfaceGeometry(s);
    // Reflector's normal is local +Z. Rotate the horizontal geometry into
    // that frame, then rotate the object back onto the floor.
    geo.rotateX(Math.PI/2);
    const obj=new Reflector(geo,{textureWidth:640,textureHeight:384,clipBias:.002,multisample:0});
    obj.rotation.x=-Math.PI/2;obj.position.y=.012;obj.renderOrder=2;obj.raycast=()=>{};
    const m=obj.material as T.ShaderMaterial;
    m.transparent=true;m.depthWrite=false;
    m.vertexShader=m.vertexShader.replace('void main() {','varying vec3 vFloorWorld;\nvoid main() {\nvFloorWorld=(modelMatrix*vec4(position,1.0)).xyz;');
    m.fragmentShader=m.fragmentShader.replace('void main() {','varying vec3 vFloorWorld;\nvoid main() {')
      .replace(/gl_FragColor = vec4\( blendOverlay\( base.rgb, color \), 1.0 \);/,
        'float grazing=1.0-abs(normalize(cameraPosition-vFloorWorld).y); gl_FragColor=vec4(base.rgb,0.045+0.25*pow(grazing,3.0));');
    return obj;
  },[design]);
  useEffect(()=>()=>{mirror.geometry.dispose();mirror.dispose();},[mirror]);
  return <primitive object={mirror}/>;
}

export function HallModel({design}:{design:Design}){
  const file=useLoader(GLTFLoader,'/models/hall-atrium.glb');
  const textures=useLoader(T.TextureLoader,stoneFiles);
  const lightmaps=useLoader(T.TextureLoader,lightFiles);
  const built=useMemo(()=>{
    lightmaps.forEach(t=>{t.channel=1;t.flipY=false;t.colorSpace=T.NoColorSpace;t.anisotropy=4;});
    textures.forEach((t,i)=>{t.colorSpace=i%2?T.NoColorSpace:T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=6;});
    const group=new T.Group();group.name='Blender · MUSEO atrium';
    const mats=new Map<string,T.MeshStandardMaterial>(),geos:T.BufferGeometry[]=[];
    function material(name:string,original?:T.MeshStandardMaterial,colors=false,unitName=""){
      const key=name+(colors?' occluded':'')+unitName;
      const cached=mats.get(key);if(cached)return cached;
      const m=original?.clone()??new T.MeshStandardMaterial();
      m.name=name;m.vertexColors=colors;m.side=T.DoubleSide;
      if(!original)m.color.set(({Plaster:'#e4cbb9',Limestone:'#e7d6bc',Brass:'#bb9765',Opal:'#decfea',Travertine:'#ead1b6',Marble:'#bfaec4'} as Record<string,string>)[name]??'#efe5d9');
      if(plasterNames.has(name)||marbleNames.has(name)){
        const slab=marbleNames.has(name),i=slab?2:0;
        m.map=textures[i];m.normalMap=textures[i+1];m.normalScale.setScalar(slab?.065:.12);
        m.roughness=name==='Marble'?.21:slab?.43:.74;
        // Match the native scene's gentle mineral tint; preserve dark veins.
        m.onBeforeCompile=shader=>{
          shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
            'vec4 stoneSample=texture2D(map,vMapUv); float mineral=dot(stoneSample.rgb,vec3(.2126,.7152,.0722)); diffuseColor.rgb*=mix(vec3(1.),vec3(mineral),'+(slab?'.48':'.34')+');');
        };
        m.customProgramCacheKey=()=>slab?'quarried-stone':'lime-plaster';
      }
      if(name==='Opal'){m.transparent=true;m.opacity=.27;m.depthWrite=false;m.roughness=.15;m.metalness=.24;}
      if(name==='Brass'){m.roughness=.34;m.metalness=.74;}
      const lightIndex=litUnits.indexOf(unitName);
      if(lightIndex>=0){m.lightMap=lightmaps[lightIndex];m.lightMapIntensity=1.35;}
      mats.set(key,m);return m;
    }
    const byType=new Map<string,Design['units']>();
    for(const u of design.units){
      const key=u.name+'·'+u.curve;
      if(!byType.has(key))byType.set(key,[]);
      byType.get(key)!.push(u);
    }
    const transform=new T.Object3D();
    for(const placements of byType.values()){
      const unit=placements[0],source=file.scene.getObjectByName(unit.name);
      if(!source)throw Error('Missing Blender unit '+unit.name);
      source.traverse(node=>{
        if(!(node instanceof T.Mesh))return;
        const geo=unit.curve?curveUnit(node.geometry,unit.curve):node.geometry;
        if(unit.curve)geos.push(geo);
        const base=node.material as T.MeshStandardMaterial;
        const mat=material(base.name,base,!!geo.getAttribute('color'),unit.name);
        const mesh=new T.InstancedMesh(geo,mat,placements.length);mesh.name=unit.name+' · '+base.name;
        mesh.castShadow=true;mesh.receiveShadow=true;
        placements.forEach((p,i)=>{
          transform.position.fromArray(p.at);transform.rotation.set(0,p.yaw,0);transform.scale.setScalar(p.scale);
          transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
        });
        mesh.computeBoundingSphere();group.add(mesh);
      });
    }
    for(const surface of design.surfaces){
      const geo=surfaceGeometry(surface);geos.push(geo);
      const m=material(surface.material),o=new T.Mesh(geo,m);o.name=surface.name;
      o.castShadow=!m.transparent&&surface.material!=='Marble';o.receiveShadow=true;group.add(o);
    }
    return {group,dispose:()=>{group.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();});geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());}};
  },[design,file,textures,lightmaps]);
  useEffect(()=>()=>built.dispose(),[built]);
  return <><primitive object={built.group}/><MarbleReflection design={design}/></>;
}
