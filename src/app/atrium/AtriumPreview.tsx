'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import {atriumCubeMixer,atriumDetailUrls,atriumSurfaces,atriumMetalReflections,atriumMaterial,atriumMirror,atriumModel,atriumSky} from '@/museum/atriumAssets';
import styles from './atrium.module.css';

type Triple = [number, number, number];
type View = { name: string; image: string; eye: Triple; target: Triple; lens: number };

const views: View[] = [
  { name: '入口', image: 'entry', eye: [-0.12, 2.35, 18.65], target: [-0.3, 4.30, -1.5], lens: 23 },
  { name: '維納斯', image: 'venus', eye: [4.29, 5.20, -12.90], target: [1.65, 5.04, -18.795], lens: 15.5 },
  { name: '魔方', image: 'cube', eye: [0.75, 2.35, 9.65], target: [-0.25, 3.227, 0.88], lens: 31 },
  { name: '曲梯', image: 'stair', eye: [-2.40, 2.17, 10.9], target: [-0.62, 3.45, -2.5], lens: 19 },
  { name: '花藤', image: 'flowers', eye: [-2.10, 1.88, 7.75], target: [-5.67, 1.63, 3.85], lens: 34 },
  { name: '二樓', image: 'balcony', eye: [-5.10, 4.24, 6.7], target: [-7.25, 5.18, -1.30], lens: 22 },
  { name: '展望台', image: 'terrace', eye: [1.59, 5.18, -13.25], target: [1.70, 4.94, -20.04], lens: 12.5 },
  { name: '窗邊', image: 'window', eye: [4.50, 2.05, 10.7], target: [-2.17, 3.22, -2.26], lens: 21 },
  { name: '回望', image: 'reverse', eye: [-0.27, 3.13, -14.17], target: [-0.2, 3.28, 2.8], lens: 20 },
];

function createViewer(canvas: HTMLCanvasElement, onReady: () => void, onError: () => void) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e7bbc5');
  const camera = new THREE.PerspectiveCamera(52, 1, 0.045, 160);
  camera.rotation.order = 'YXZ';
  scene.add(new THREE.HemisphereLight(0xffeadc, 0xcfaabd, 1.50));
  const sun = new THREE.DirectionalLight(0xffdfaf, 2.0);
  sun.position.set(10, 8, 3);
  scene.add(sun);
  const bounce = new THREE.DirectionalLight(0xcac7ff, 0.72);
  bounce.position.set(-6, 5, -8);
  scene.add(bounce);
  let alive = true;
  let frame = 0;
  let mixer: THREE.AnimationMixer | null = null;
  let previousTime = 0;
  let showStill = false;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let lens = views[0].lens;
  let zoom = 1;
  let model: THREE.Object3D | undefined;
  let mirror: Reflector | undefined;
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const geometries = new Set<THREE.BufferGeometry>();
  function draw() {
    if (!alive || frame || showStill || document.hidden) return;
    frame = requestAnimationFrame(time => {
      frame = 0;
      if (!alive || showStill || document.hidden) return;
      if (mixer && !motion.matches) mixer.update(previousTime ? Math.min((time-previousTime)/1000,.1) : 0);
      previousTime = time;
      renderer.render(scene, camera);
      if (mixer && !motion.matches) draw();
    });
  }
  function resume() { previousTime = 0; draw(); }
  motion.addEventListener('change',resume);
  document.addEventListener('visibilitychange',resume);
  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(18 / (lens * Math.max(1.04, camera.aspect) * zoom)));
    camera.updateProjectionMatrix();
    draw();
  }
  function setView(index: number) {
    const view = views[index];
    camera.position.fromArray(view.eye);
    camera.lookAt(...view.target);
    lens = view.lens;
    zoom = 1;
    resize();
  }
  function adjustZoom(factor: number) {
    zoom = THREE.MathUtils.clamp(zoom * factor, 0.75, 2.4);
    resize();
  }
  function turn(yaw: number, pitch: number) {
    camera.rotation.y -= yaw;
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - pitch, -1.25, 1.25);
    draw();
  }
  const pointers = new Map<number, THREE.Vector2>();
  const distance = () => { const [a, b] = [...pointers.values()]; return a.distanceTo(b); };
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY));
  }
  function move(e: PointerEvent) {
    const point = pointers.get(e.pointerId);
    if (!point) return;
    if (pointers.size === 2) {
      const before = distance();
      point.set(e.clientX, e.clientY);
      if (before > 1) adjustZoom(distance() / before);
    } else {
      turn((e.clientX - point.x) * 0.003, (e.clientY - point.y) * 0.003);
      point.set(e.clientX, e.clientY);
    }
  }
  function up(e: PointerEvent) { pointers.delete(e.pointerId); }
  function wheel(e: WheelEvent) { e.preventDefault(); adjustZoom(Math.exp(-e.deltaY * 0.0012)); }
  function key(e: KeyboardEvent) {
    const steps: Record<string, [number, number]> = { ArrowRight: [0.07, 0], ArrowLeft: [-0.07, 0], ArrowUp: [0, -0.07], ArrowDown: [0, 0.07] };
    if (steps[e.key]) { e.preventDefault(); turn(...steps[e.key]); }
    if (e.key === '+' || e.key === '=') adjustZoom(1.12);
    if (e.key === '-') adjustZoom(1 / 1.12);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('lostpointercapture', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('keydown', key);
  const sky = new THREE.TextureLoader().load(atriumSky, () => {
    if (!alive) return;
    sky.mapping = THREE.EquirectangularReflectionMapping; sky.colorSpace = THREE.SRGBColorSpace;
    scene.background = sky; scene.backgroundIntensity = 0.80; scene.environment = sky; scene.environmentIntensity = 0.72; draw();
  });
  textures.add(sky);
  const detailLoader=new THREE.TextureLoader();
  const detailMaps=atriumDetailUrls.map(url=>detailLoader.load(url,draw));
  detailMaps.forEach(texture=>textures.add(texture));
  const surfaces=atriumSurfaces(detailMaps,renderer.capabilities.getMaxAnisotropy());
  let reflections:THREE.WebGLRenderTarget | undefined;
  function releaseTree(tree: THREE.Object3D) {
    tree.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      geometries.add(child.geometry);
      for (const mat of Array.isArray(child.material) ? child.material : [child.material]) {
        materials.add(mat);
        for (const value of Object.values(mat)) if (value instanceof THREE.Texture) textures.add(value);
      }
    });
  }
  function releaseAssets() {
    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
    for (const tex of textures) tex.dispose();
  }
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(atriumModel, file => {
    releaseTree(file.scene);
    if (!alive) { releaseAssets(); return; }
    model = file.scene;
    const baked = new Map<THREE.Material, THREE.Material>();
    model.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const adapt = (m: THREE.MeshStandardMaterial) => {
        const cached=baked.get(m);
        if(cached)return cached;
        const material=atriumMaterial(m,renderer.capabilities.getMaxAnisotropy(),surfaces);
        baked.set(m,material);materials.add(material);return material;
      };
      o.material = Array.isArray(o.material) ? o.material.map(adapt) : adapt(o.material);
    });
    reflections=atriumMetalReflections(renderer,baked.values());
    scene.add(model);
    mixer=atriumCubeMixer(model,file.animations);
    // A narrow transparent reflection overlays the baked window light on the marble.
    mirror=atriumMirror();
    scene.add(mirror);
    resume();
    onReady();
  }, undefined, () => { if (alive) onError(); });
  setView(0);
  return {
    setView,
    setStill(value:boolean) { showStill = value; resume(); },
    dispose() {
      alive = false; cancelAnimationFrame(frame); observer.disconnect();
      motion.removeEventListener('change',resume);
      document.removeEventListener('visibilitychange',resume);
      mixer?.stopAllAction();
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('lostpointercapture', up); canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('keydown', key);
      if (model) scene.remove(model);
      if (mirror) { mirror.geometry.dispose(); mirror.dispose(); }
      reflections?.dispose();
      releaseAssets(); renderer.dispose();
    },
  };
}

export default function AtriumPreview() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<ReturnType<typeof createViewer> | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'still'>('loading');
  const [view, setView] = useState(0);
  const [still, setStill] = useState(false);
  function selectView(index: number) {
    api.current?.setView(index);
    setView(index);
    window.history.replaceState(null, '', '#' + views[index].image);
  }
  useEffect(() => {
    if (!canvas.current) return;
    const followLink = () => {
      const index = Math.max(0, views.findIndex(v => '#' + v.image === window.location.hash));
      setView(index);
      api.current?.setView(index);
    };
    try {
      api.current = createViewer(canvas.current, () => setStatus('ready'), () => setStatus('still'));
    }
    catch { setStatus('still'); }
    followLink();
    window.addEventListener('hashchange', followLink);
    return () => {
      window.removeEventListener('hashchange', followLink);
      api.current?.dispose();
      api.current = null;
    };
  }, []);
  useEffect(()=>{api.current?.setStill(still);},[still]);
  return <section className={styles.preview} aria-label="花瓣拱廳場景預覽">
    <img className={styles.poster} src={'/atrium/' + views[view].image + '.jpg'} alt={views[view].name + '視角的 Blender 光影渲染'} />
    <canvas className={styles.scene} data-ready={status === 'ready' && !still} ref={canvas} tabIndex={status === 'ready' && !still ? 0 : -1} aria-label="大廳 3D 視角，可拖曳環視或用方向鍵轉向" />
    <div className={styles.top}><span className={styles.brand}>My Museo</span><div className={styles.mode}><h1>花瓣拱廳</h1>{status === 'ready' && <button type="button" aria-pressed={still} onClick={() => setStill(previous => !previous)}>{still ? '返回 3D' : '定點渲染'}</button>}</div></div>
    <div className={styles.controls}>
      <span role="status">{status === 'loading' ? '正在開啟 3D 場景…' : status === 'still' || still ? 'Blender 定點渲染' : '拖曳環視・滾動或雙指縮放'}</span>
      {status !== 'loading' && <div role="group" aria-label="切換觀景位置" className={styles.views}>{views.map((v, i) =>
        <button key={v.name} aria-pressed={i === view} onClick={() => selectView(i)}>{v.name}</button>)}</div>}
    </div>
  </section>;
}
