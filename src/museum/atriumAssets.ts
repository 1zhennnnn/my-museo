import * as THREE from 'three';
import { bakeEnvironment } from './surfaces';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

export const atriumModel = '/atrium/petal-atrium.glb';
export const atriumSky = '/atrium/sunset.jpg';

export function atriumCubeMixer(root:THREE.Object3D,clips:THREE.AnimationClip[]) {
  const clip=THREE.AnimationClip.findByName(clips,'Gallery cube');
  if(!clip)return null;
  const mixer=new THREE.AnimationMixer(root);
  mixer.clipAction(clip).play();
  return mixer;
}

export const atriumDetailUrls = [
  '/atrium/rose-veins.webp', '/materials/white_plaster_02-diff.jpg',
  '/atrium/honed-stone.webp', '/atrium/boucle.webp',
];

export function atriumSurfaces(textures: THREE.Texture[], anisotropy: number) {
  for (const texture of textures) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(8, anisotropy);
    texture.needsUpdate = true;
  }
  const [marble, plaster, travertine, boucle] = textures;
  return { marble, plaster, travertine, boucle };
}

type Surfaces = ReturnType<typeof atriumSurfaces>;

// Baked light uses its own atlas. Project the fine surface texture in local metres
// so that a wall, the underside of an arch and a stair tread have the same grain size.
function detail(material: THREE.Material, texture: THREE.Texture, repeat: number, mid: number, strength: number, fabric = false) {
  material.customProgramCacheKey = () => fabric ? 'atrium-wool' : 'atrium-mineral';
  material.onBeforeCompile = shader => {
    shader.uniforms.surfaceDetail = { value: texture };
    shader.uniforms.detailSettings = { value: new THREE.Vector3(repeat, mid, strength) };
    const varyings = 'varying vec3 detailPosition; varying vec3 detailNormal;';
    shader.vertexShader = varyings + '\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n detailPosition = position; detailNormal = normal;');
    shader.fragmentShader = varyings + '\nuniform sampler2D surfaceDetail; uniform vec3 detailSettings;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec3 coord = detailPosition * detailSettings.x;
      vec3 weights = pow(abs(normalize(detailNormal)), vec3(6.0));
      weights /= max(dot(weights, vec3(1.0)), 0.0001);
      float grain = dot(weights, vec3(texture2D(surfaceDetail, coord.zy).r,
        texture2D(surfaceDetail, coord.xz).r, texture2D(surfaceDetail, coord.xy).r));
      diffuseColor.rgb *= clamp(1.0 + (grain - detailSettings.y) * detailSettings.z, 0.36, 1.42);
    `);
    if (fabric) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec3 dpX = dFdx(-vViewPosition), dpY = dFdy(-vViewPosition);
        vec3 across = cross(dpY, normal), along = cross(normal, dpX);
        float area = dot(dpX, across);
        vec3 yarnSlope = across * dFdx(grain) + along * dFdy(grain);
        normal = normalize(normal - (0.0017 * sign(area) / max(abs(area), 0.0000001)) * yarnSlope);
      `);
    }
  };
  return material;
}

export function atriumMaterial(source: THREE.MeshStandardMaterial, anisotropy: number, surfaces: Surfaces) {
  if (source.map) source.map.anisotropy = Math.min(8, anisotropy);
  if (source.name.startsWith('Radiance ')) {
    const baked = new THREE.MeshBasicMaterial({ name: source.name, map: source.map, side: THREE.DoubleSide, toneMapped: false });
    switch (source.name) {
      case 'Radiance Paving': return detail(baked, surfaces.marble, .40, .50, 1.28);
      case 'Radiance Architecture': return detail(baked, surfaces.plaster, .76, .555, .90);
      case 'Radiance Staircase': return detail(baked, surfaces.travertine, .92, .53, .76);
      default: return baked;
    }
  }
  if (source.name === '座椅｜羊毛圈絨') {
    const wool = new THREE.MeshPhysicalMaterial({
      name: source.name, color: source.color.clone().multiplyScalar(.83), roughness: .94,
      sheen: .65, sheenColor: 0xd8cbbb, sheenRoughness: .85, side: THREE.DoubleSide,
    });
    return detail(wool, surfaces.boucle, 4.25, .43, 1.25, true);
  }
  const material = source.clone();
  material.side = THREE.DoubleSide;
  if (material.name.startsWith('玻璃')) {
    material.depthWrite = false; material.transparent = true; material.roughness = .18;
  }
  if (material.name === '洞石｜階梯與展台') return detail(material, surfaces.travertine, .92, .53, .76);
  return material;
}

export function atriumMetalReflections(renderer: THREE.WebGLRenderer, materials: Iterable<THREE.Material>) {
  const env = bakeEnvironment(renderer, {
    sky: '#b2a397', horizon: '#5a4c49', ground: '#4d4241', window: '#fff1db', windowIntensity: 5.8,
  });
  for (const material of materials) {
    if (!(material instanceof THREE.MeshStandardMaterial) || material.metalness < .48) continue;
    if (!/鍍金|香檳金|黃銅|古銅暗紋/.test(material.name)) continue;
    material.envMap = env.texture;
    material.envMapIntensity = 1.10;
    material.needsUpdate = true;
  }
  return env;
}

export function atriumMirror() {
  const mirror = new Reflector(new THREE.PlaneGeometry(17.2, 27.2), { textureWidth: 640, textureHeight: 400, multisample: 0, clipBias: .001 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.y = .011; mirror.raycast = () => {};
  const mat = mirror.material as THREE.ShaderMaterial;
  mat.transparent = true; mat.depthWrite = false;
  mat.vertexShader = 'varying float floorFresnel;\n' + mat.vertexShader.replace('#include <logdepthbuf_vertex>', `
    #include <logdepthbuf_vertex>
    vec3 eye = normalize(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz);
    floorFresnel = pow(1.0 - abs(eye.y), 3.0);
  `);
  mat.fragmentShader = 'varying float floorFresnel;\n' + mat.fragmentShader.replace(
    'gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );', `
    vec2 uv = vUv.xy / vUv.w;
    vec2 radius = vec2(1.8 / 640.0, 1.8 / 400.0);
    vec3 reflected = base.rgb * .40;
    reflected += .15 * (texture2D(tDiffuse, uv + radius).rgb + texture2D(tDiffuse, uv - radius).rgb
      + texture2D(tDiffuse, uv + vec2(radius.x, -radius.y)).rgb + texture2D(tDiffuse, uv + vec2(-radius.x, radius.y)).rgb);
    gl_FragColor = vec4(reflected, mix(.055, .235, floorFresnel));`);
  return mirror;
}
