// Headless Chrome + IWER dressed as a VIVE Focus 3: enter VR, walk on the left stick,
// snap-turn on the right, read the HUD and the log, leave VR, check the desk walk again.
import assert from 'node:assert/strict';
import {visitChecks} from './visit.mjs';
import {spawn} from 'node:child_process';
import {writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
// Usage: npm i --no-save iwer; XR_BASE=http://localhost:3200 XR_TOKEN=<museo_session cookie> node scripts/xr/emulate.mjs <output dir>
// Uses the real Chrome, headless, software WebGL (about 1 fps: fine for flow, meaningless for performance).
const S=process.argv[2]??'.', B=process.env.XR_BASE??'http://localhost:3000', port=9334, t0=Date.now();
const log=(...a)=>console.log(((Date.now()-t0)/1000).toFixed(1)+'s',...a);
const prof=S+'/chrome-vr'; rmSync(prof,{recursive:true,force:true});
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new',`--remote-debugging-port=${port}`,
  '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',`--user-data-dir=${prof}`,'about:blank'],{stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let tabs; for(let i=0;i<50;i++){try{tabs=await (await fetch(`http://127.0.0.1:${port}/json`)).json();break;}catch{await wait(200);}}
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise(r=>ws.onopen=r);
let n=0;const pending=new Map();const errors=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}
  if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails?.exception?.description?.slice(0,3000)??m.params.exceptionDetails?.text);
  if(m.method==='Runtime.consoleAPICalled'&&(m.params.type==='error'||m.params.type==='warning'))errors.push(m.params.type+': '+m.params.args.map(a=>a.value??a.description).join(' ').slice(0,3000));};
const cdp=(method,params={})=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
const js=async(expr)=>{const r=await cdp('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)return 'EXC '+(r.result.exceptionDetails.exception?.description??r.result.exceptionDetails.text);return r.result?.result?.value;};
const shot=async name=>{const r=await cdp('Page.captureScreenshot',{format:'png'});writeFileSync(`${S}/${name}.png`,Buffer.from(r.result.data,'base64'));log('shot',name);};
const until=async(cond,s)=>{for(let i=0;i<s;i++){if(await js(cond)===true)return true;await wait(1000);}return false;};
const pose="(()=>{const m=window.museo;if(!m)return null;const r=m.camera.parent,h=new m.camera.position.constructor();m.camera.getWorldPosition(h);return {rig:[r.position.x,r.position.y,r.position.z].map(v=>+v.toFixed(2)),yawDeg:+(r.rotation.y*180/Math.PI).toFixed(1),head:[h.x,h.y,h.z].map(v=>+v.toFixed(2)),xr:m.gl.xr.isPresenting}})()";

const iwer=readFileSync(process.env.IWER_BUNDLE??new URL('../../node_modules/iwer/build/iwer.min.js',import.meta.url),'utf8');
const install=`;(()=>{
  const I=window.IWER, pad=I.metaQuestTouchPlus.layout;
  const vive={profileId:'htc-vive-focus-3',fallbackProfileIds:['generic-trigger-squeeze-thumbstick'],layout:pad};
  const cfg={...I.metaQuest3,name:'VIVE Focus 3 (emulated)',controllerConfig:vive,supportedFrameRates:[90],internalNominalFrameRate:90,
    supportedFeatures:[...new Set([...I.metaQuest3.supportedFeatures,'local-floor','bounded-floor','hand-tracking'])],
    userAgent:'Mozilla/5.0 (Linux; Android 10; VIVE Focus 3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 VIVEBrowser Mobile VR Safari/537.36'};
  const d=new I.XRDevice(cfg,{stereoEnabled:false});
  d.installRuntime({forceInstall:true});
  window.__xr=d;
  const req=navigator.xr.requestSession.bind(navigator.xr);
  navigator.xr.requestSession=async(...a)=>{const s=await req(...a);window.__session=s;return s;};
})();`;

try{
  await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
  await cdp('Emulation.setDeviceMetricsOverride',{width:800,height:500,deviceScaleFactor:1,mobile:false});
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:iwer+install});
  const tok=process.env.XR_TOKEN??'';
  await cdp('Network.setCookie',{name:'museo_session',value:tok,domain:new URL(B).hostname,path:'/'});
  const logFile=(process.env.MUSEO_DATA_DIR??'.data')+'/xr-log.jsonl';
  const initialLogSize=existsSync(logFile)?readFileSync(logFile).length:0;
  const recentLog=()=>existsSync(logFile)?readFileSync(logFile).subarray(initialLogSize).toString('utf8').trim().split('\n'):[];
  await cdp('Page.navigate',{url:B+'/'});
  log('scene',await until("!!window.museo?.camera?.parent",120));
  log('emulator',await js("JSON.stringify({xr:!!navigator.xr,secure:isSecureContext,device:window.__xr?.name})"));
  log('vr button',await until("[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='進入 VR')",20));
  if(process.env.XR_TEST_VISIT)await js('museo.gl.xr.setFramebufferScaleFactor(.35)');
  log('before',JSON.stringify(await js(pose)));
  log('click',await js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='進入 VR');if(!b)return 'MISSING';b.click();return 'ok'})()"));
  log('presenting',await until("window.museo.gl.xr.isPresenting",20));
  log('session',await js("JSON.stringify({features:window.__session?.enabledFeatures,sources:[...(window.__session?.inputSources??[])].map(s=>[s.handedness,s.profiles,s.gamepad?.axes?.length])})"));
  await wait(3000);
  const a=await js(pose); log('in vr',JSON.stringify(a));
  log('button hidden',await js("![...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='進入 VR')"));
  const visit=process.env.XR_TEST_VISIT?visitChecks({js,until,wait,log,shot}):null;
  if(visit){await visit.setup();if(process.env.XR_TEST_VISIT!=='journal')await visit.floorsAndSeat();}
  if(process.env.XR_TEST_VISIT!=='journal'){
    await shot('vr-1-entered');
    // Left stick forward for two seconds.
    await js("window.__xr.controllers.left.updateAxes('thumbstick',0,-1)");
    await wait(6000);
    await js("window.__xr.controllers.left.updateAxes('thumbstick',0,0)");
    await wait(500);
    const b=await js(pose); log('after walk',JSON.stringify(b),'moved',Math.hypot(b.head[0]-a.head[0],b.head[2]-a.head[2]).toFixed(2),'m');
    // Right stick: one flick right, release, one flick right.
    for(let i=0;i<2;i++){
      await js("window.__xr.controllers.right.updateAxes('thumbstick',1,0)");await wait(400);
      await js("window.__xr.controllers.right.updateAxes('thumbstick',0,0)");await wait(400);
    }
    const c=await js(pose); log('after 2 flicks',JSON.stringify(c),'turned',(c.yawDeg-b.yawDeg).toFixed(1),'deg; head drift',Math.hypot(c.head[0]-b.head[0],c.head[2]-b.head[2]).toFixed(3),'m');
    // Hold right: must still be one turn only.
    await js("window.__xr.controllers.right.updateAxes('thumbstick',-1,0)");await wait(1500);
    await js("window.__xr.controllers.right.updateAxes('thumbstick',0,0)");await wait(400);
    const d=await js(pose); log('after holding left',JSON.stringify(d),'turned',(d.yawDeg-c.yawDeg).toFixed(1),'deg');
    await shot('vr-2-moved');
    await wait(3000);
    log('latest frame',recentLog().at(-1)?.slice(0,600)??'NO LOG');
  }
  let checkAfterEnd;
  // With a seeded gallery, move the emulated head through its real entry
  // volume. From there test the actual input events against the mounted work.
  if(process.env.XR_TEST_ROOM){
    const room=JSON.stringify(process.env.XR_TEST_ROOM);
    const object=JSON.stringify(process.env.XR_TEST_WORK??'seurat');
    const pointer=process.env.XR_TEST_POINTER==='1';
    assert.equal(await js(`(()=>{
      const {camera,scene}=museo,door=scene.getObjectByName('Entrance-'+${room});
      const opening=door?.children.find(o=>o.isMesh);if(!opening)return false;
      const p=camera.parent.worldToLocal(opening.getWorldPosition(camera.position.clone()));
      if(${pointer}){
        const target=camera.parent.worldToLocal(door.children[0].getWorldPosition(camera.position.clone()));
        const yaw=opening.rotation.y-camera.parent.rotation.y;
        p.x=target.x+Math.sin(yaw)*3.8;p.z=target.z+Math.cos(yaw)*3.8;
        __xr.quaternion.set(0,Math.sin(yaw/2),0,Math.cos(yaw/2));
        __xr.controllers.left.position.set(p.x,1.7,p.z);
        __xr.controllers.left.quaternion.set(0,Math.sin(yaw/2),0,Math.cos(yaw/2));
      }
      __xr.position.set(p.x,1.6,p.z);return true;
    })()`),true,'find active hall arch');
    if(pointer){
      assert.ok(await until(`museo.scene.getObjectByName('VR 拱口指引')?.visible===true`,12),'approach reveals spatial sign outside contact radius');
      await js("__xr.controllers.left.updateButtonValue('trigger',1)");await wait(1400);
      await js("__xr.controllers.left.updateButtonValue('trigger',0)");
    }
    assert.ok(await until(`(()=>{
      let work;museo.scene.traverse(o=>{if(o.userData.grab===${object})work=o;});
      if(!work)return false;window.__heldTest=work;return true;
    })()`,35),'enter independent gallery via '+(pointer?'controller ray':'head contact'));
    log('PASS independent gallery via '+(pointer?'controller ray':'arch contact'));
    const localPose='JSON.stringify([__heldTest.position.toArray(),__heldTest.quaternion.toArray(),__heldTest.scale.toArray()])';
    const home=await js(localPose);
    assert.ok(await until(`(()=>{
      const p=museo.camera.parent.worldToLocal(__heldTest.getWorldPosition(museo.camera.position.clone()));
      __xr.controllers.right.position.set(p.x,p.y,p.z);
      return [0,1].some(i=>museo.gl.xr.getControllerGrip(i).getObjectByName('VR 握把接觸點')?.material.color.getHex()===0xffcb78);
    })()`,12),'grip comes within reach after travel');
    await js("__xr.controllers.right.updateButtonValue('squeeze',1)");
    assert.ok(await until('__heldTest.matrixAutoUpdate===false',8),'squeeze attaches picture to hand');
    await js("__xr.controllers.right.position.x+=.32;__xr.controllers.right.quaternion.set(0,.382683,0,.92388)");
    assert.ok(await until(`__heldTest.position.distanceTo(__heldTest.position.clone().fromArray(${JSON.stringify(JSON.parse(home)[0])}))>.1`,12),'held picture follows grip');
    assert.notEqual(await js('JSON.stringify(__heldTest.quaternion.toArray())'),JSON.stringify(JSON.parse(home)[1]),'held picture turns');
    const card="museo.scene.getObjectByName('VR 作品資料卡').visible";
    await js("__xr.controllers.right.updateButtonValue('trigger',1)");
    await wait(1400);
    await js("__xr.controllers.right.updateButtonValue('trigger',0)");
    assert.ok(await until(card,10),'trigger reveals held work details');
    if(visit)await visit.tap();
    await js("__xr.controllers.right.updateButtonValue('squeeze',0)");
    assert.ok(await until(localPose+'==='+JSON.stringify(home),15),'release returns frame to exact mount');
    assert.equal(await js(card),false,'card dismissed on release');
    log('PASS '+(pointer?'controller ray':'arch contact')+', independent gallery, grip, rotate, details, release and restore');
    if(visit)await visit.journal();
    else if(process.env.XR_TEST_SCULPTURE){
      const sculpture=JSON.stringify(process.env.XR_TEST_SCULPTURE);
      assert.equal(await js(`(()=>{
        let root;museo.scene.traverse(o=>{if(o.userData.grab===${sculpture})root=o});
        if(!root)return false;window.__heldTest=root;
        let mesh;root.traverse(o=>{if(!mesh&&o.isMesh)mesh=o});if(!mesh)return false;
        const p=museo.camera.position.clone().fromBufferAttribute(mesh.geometry.attributes.position,0);
        museo.camera.parent.worldToLocal(mesh.localToWorld(p));
        for(const hand of Object.values(__xr.controllers))hand.position.set(p.x,p.y,p.z);
        return true;
      })()`),true,'touch model geometry above stand');
      const mount=await js(localPose);
      await wait(1500);
      await js("__xr.controllers.left.updateButtonValue('squeeze',1)");
      assert.ok(await until('__heldTest.matrixAutoUpdate===false',10),'left hand takes sculpture');
      await js("__xr.controllers.right.updateButtonValue('squeeze',1)");
      await wait(1500);
      await js("__xr.controllers.left.updateButtonValue('squeeze',0)");
      await wait(1500);
      const before=await js(localPose);
      await js("__xr.controllers.right.position.y+=.4");
      assert.ok(await until(localPose+'!=='+JSON.stringify(before),10),'right hand carries sculpture after left releases');
      checkAfterEnd=async()=>assert.equal(await js(localPose),mount,'sculpture restored after leaving session');
      log('PASS sculpture pick-up and handoff');
    }
  }
  // Leave VR.
  log('end',await js("window.__session.end().then(()=>'ended')"));
  if(checkAfterEnd){await checkAfterEnd();log('PASS exit while holding restores sculpture');}
  log('presenting after end',await js("window.museo.gl.xr.isPresenting"));
  await wait(2000);
  const e=await js(pose); log('after end',JSON.stringify(e),'fov',await js("window.museo.camera.fov"));
  log('button back',await until("[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='進入 VR')",10));
  if(visit){
    assert.ok(await until("[...document.querySelectorAll('button')].some(b=>b.textContent.includes('寫手帳'))",12),'desktop desk prompt');
    await js("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('寫手帳')).click()");
    assert.ok(await until("!!document.querySelector('canvas.lower-canvas') && [...document.querySelectorAll('button')].some(b=>b.textContent.includes('匯出拼貼')&&!b.disabled)",18),'saved journal opens in desktop editor');
    log('PASS same-browser web editor opens saved page');
  }else{
    await cdp('Input.dispatchKeyEvent',{type:'keyDown',code:'ArrowUp',key:'ArrowUp',windowsVirtualKeyCode:38});
    await wait(1500);
    await cdp('Input.dispatchKeyEvent',{type:'keyUp',code:'ArrowUp',key:'ArrowUp',windowsVirtualKeyCode:38});
    await wait(800);
    const f=await js(pose); log('desk walk after VR',JSON.stringify(f));
  }
  await shot('vr-3-after');
  log('log tail',recentLog().at(-1)?.slice(0,400)??'NO LOG');
  log('errors',JSON.stringify(errors.filter(Boolean).map(e=>e.slice(0,400)).slice(0,12),null,1));
}catch(err){process.exitCode=1;log('FAIL',err?.stack??err);log('errors',JSON.stringify(errors.slice(0,8)));}
finally{ws.close();chrome.kill();}
