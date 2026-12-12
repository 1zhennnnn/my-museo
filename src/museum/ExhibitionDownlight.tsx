'use client';
import {FrontSide} from 'three';
import type {ExhibitionLight} from './exhibitionLight';

const beamVertex=`
  varying float heightFraction;
  varying vec3 surfaceNormal;
  varying vec3 toEye;
  void main(){
    heightFraction=uv.y;
    surfaceNormal=normalMatrix*normal;
    vec4 eyePosition=modelViewMatrix*vec4(position,1.);
    toEye=-eyePosition.xyz;
    gl_Position=projectionMatrix*eyePosition;
  }`;
const beamFragment=`
  uniform vec3 tint;
  varying float heightFraction;
  varying vec3 surfaceNormal;
  varying vec3 toEye;
  void main(){
    float depth=1.-heightFraction;
    float chord=clamp(dot(normalize(surfaceNormal),normalize(toEye)),0.,1.);
    float density=(.32+.42*exp(-3.2*depth))*pow(chord,1.40);
    vec3 light=mix(tint,vec3(1.,.96,.86),.30+.58*exp(-3.*depth));
    gl_FragColor=vec4(light,density);
    #include <colorspace_fragment>
  }`;

export function ExhibitionDownlight({light}:{light:ExhibitionLight}){
  const {height,depth,color}=light;
  return <group position={[0,0,depth]} name="展廳拱頂聚光">
    <mesh position={[0,height+.047,0]} raycast={()=>null}>
      <cylinderGeometry args={[.17,.135,.10,32]}/><meshStandardMaterial color="#a68050" metalness={.67} roughness={.36}/>
    </mesh>
    <mesh position={[0,height-.004,0]} rotation={[Math.PI/2,0,0]} raycast={()=>null}>
      <circleGeometry args={[.108,32]}/><meshBasicMaterial color="#fff8df" toneMapped={false}/>
    </mesh>
    <mesh position={[0,height/2,0]} raycast={()=>null}>
      <cylinderGeometry args={[.11,.11+.43*height,height,48,1,true]}/>
      <shaderMaterial uniforms={{tint:{value:color}}} vertexShader={beamVertex} fragmentShader={beamFragment}
        transparent depthWrite={false} side={FrontSide} toneMapped={false}/>
    </mesh>
  </group>;
}
