import {Color,Vector4,type Material} from 'three';
import type {HallPortal} from './petalHall';

const recessDepth=.50;
const lensDrop=.09;
export function exhibitionLight(door:Pick<HallPortal,'backX'|'backZ'|'floor'|'base'|'yaw'>,tint:string){
  // The soffits of the baked recesses sit at 3.90 m downstairs and
  // 3.59 m above the balcony. The lens sits just below the stone.
  const height=(door.floor===2?3.59:3.90)-lensDrop;
  return {
    depth:recessDepth,height,
    source:new Vector4(door.backX+Math.sin(door.yaw)*recessDepth,door.base+height,
      door.backZ+Math.cos(door.yaw)*recessDepth,height),
    color:new Color(tint).lerp(new Color('#fff3d8'),.22),
  };
}
export type ExhibitionLight=ReturnType<typeof exhibitionLight>;

// Architecture and paving carry baked illumination on MeshBasicMaterial.
// Project the cone onto the actual surfaces after the atlas and grain are read.
export function lightBakedSurfaces(material:Material,lights:ExhibitionLight[]){
  if(!lights.length||!['Radiance Architecture','Radiance Paving','Radiance Staircase'].includes(material.name))return;
  const previous=material.onBeforeCompile,previousKey=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>previousKey+'-downlight-'+lights.length;
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.uniforms.exhibitSources={value:lights.map(light=>light.source)};
    shader.uniforms.exhibitTints={value:lights.map(light=>light.color)};
    shader.vertexShader='varying vec3 exhibitWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n exhibitWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader=`varying vec3 exhibitWorld;
      uniform vec4 exhibitSources[${lights.length}];
      uniform vec3 exhibitTints[${lights.length}];\n`+shader.fragmentShader.replace('#include <opaque_fragment>',`
      for(int i=0;i<${lights.length};i++){
        vec3 delta=exhibitSources[i].xyz-exhibitWorld;
        if(delta.y<=0.0 || delta.y>exhibitSources[i].w+.06)continue;
        float radius=.11+.43*delta.y;
        float radial=length(delta.xz)/radius;
        float spot=1.0-smoothstep(.47,1.0,radial);
        float energy=spot*(.96+.30/(.25+delta.y));
        outgoingLight+=energy*exhibitTints[i]*(.28+.70*diffuseColor.rgb);
      }
      #include <opaque_fragment>`);
  };
}
