// Drag from the 展示 tab's collection onto the studio's 3D room. AUDIT_BASE=http://localhost:3200 AUDIT_TOKEN=<museo_session> node scripts/check/curate-drag.mjs <dir>
// Saves once on the copy (芝加哥 mount A), then puts the layout back.
// Curating studio: create a gallery, save, reload, undo/redo, delete, save, and a stale-revision save.
import {spawn} from 'node:child_process';
import {writeFileSync,readFileSync,rmSync} from 'node:fs';
const S=process.argv[2], B=process.env.AUDIT_BASE??'http://localhost:3000', port=9336, t0=Date.now();
const log=(...a)=>console.log(((Date.now()-t0)/1000).toFixed(0)+'s '+a.join(' '));
const prof=S+'/chrome-curate'; rmSync(prof,{recursive:true,force:true});
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new',`--remote-debugging-port=${port}`,
  '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',`--user-data-dir=${prof}`,'about:blank'],{stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let tabs; for(let i=0;i<50;i++){try{tabs=await (await fetch(`http://127.0.0.1:${port}/json`)).json();break;}catch{await wait(200);}}
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise(r=>ws.onopen=r);
let n=0;const pending=new Map();let errors=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}
  if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails?.exception?.description?.slice(0,300)??m.params.exceptionDetails?.text);
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(a=>a.value??a.description).join(' ').slice(0,300));};
const cdp=(method,params={})=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
const js=async(expr)=>{const r=await cdp('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,userGesture:true});if(r.result?.exceptionDetails)return 'EXC '+(r.result.exceptionDetails.exception?.description??r.result.exceptionDetails.text).slice(0,200);return r.result?.result?.value;};
const shot=async name=>{const r=await cdp('Page.captureScreenshot',{format:'png'});writeFileSync(`${S}/curate-${name}.png`,Buffer.from(r.result.data,'base64'));};
const until=async(cond,s)=>{for(let i=0;i<s;i++){const v=await js(cond);if(v&&!(typeof v==='string'&&v.startsWith('EXC')))return v;await wait(1000);}return false;};
const click=t=>js(`(()=>{const b=[...document.querySelectorAll('button,[role=tab]')].find(b=>(b.textContent.trim().includes(${JSON.stringify(t)})||b.getAttribute('aria-label')===${JSON.stringify(t)})&&!b.disabled);if(!b)return false;b.click();return true})()`);
const check=(name,ok,detail='')=>log(ok?'PASS':'FAIL',name,detail);
const tok=process.env.AUDIT_TOKEN??'';
const headers={Cookie:'museo_session='+tok,Origin:B};
const api=async()=> (await fetch(B+'/api/exhibition',{headers})).json();
const status=`[...document.querySelectorAll('[role=status]')].map(s=>s.textContent).join(' | ')`;
await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await cdp('Network.setCookie',{name:'museo_session',value:tok,domain:'localhost',path:'/'});
// Drop a library card's payload on the 3D canvas over a slot (synthetic HTML5 drag).
const dropOn=(title,slot)=>js(`(()=>{const m=window.museoStudio;let g=null;m.scene.traverse(o=>{if(!g&&o.userData?.slot===${JSON.stringify(slot)})g=o});if(!g)return 'no slot';
  const p=new m.camera.position.constructor();
  g.getWorldPosition(p);p.y+=1.4;p.project(m.camera);const c=m.gl.domElement.getBoundingClientRect();const x=c.left+(p.x+1)/2*c.width,y=c.top+(1-p.y)/2*c.height;
  const card=[...document.querySelectorAll('[aria-label="收藏作品，可拖曳"] button')].find(b=>b.textContent.includes(${JSON.stringify(title)}));if(!card)return 'no card';
  const dt=new DataTransfer();card.dispatchEvent(new DragEvent('dragstart',{dataTransfer:dt,bubbles:true}));
  const el=m.gl.domElement;el.dispatchEvent(new DragEvent('dragover',{dataTransfer:dt,clientX:x,clientY:y,bubbles:true,cancelable:true}));
  el.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,clientX:x,clientY:y,bubbles:true,cancelable:true}));return [Math.round(x),Math.round(y)]})()`);
try{
  const before=await api();
  await cdp('Page.navigate',{url:B+'/curate'});
  await until(`!!document.querySelector('[aria-label="目前展間"]')`,60);await wait(5000);
  await js(`(()=>{const s=document.querySelector('[aria-label="目前展間"]');const o=[...s.options].find(o=>o.textContent.includes('芝加哥'));const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(4000);
  await click('展示');await wait(1500);
  const cards=await js(`document.querySelectorAll('[aria-label="收藏作品，可拖曳"] button').length`);
  check('展示分頁先列出收藏作品',cards>10,cards+' 張卡片');
  check('展組收在「進階」裡',await js(`document.body.innerText.includes('進階：同一個位置展出多件')&&!document.body.innerText.includes('套用到展間')`));
  await click('未展出');await wait(600);
  check('篩選「未展出」',await js(`![...document.querySelectorAll('[aria-label="收藏作品，可拖曳"] button')].some(b=>b.textContent.includes('展出中'))`));
  await click('全部');await wait(600);
  await shot('drag-0-library');
  log('NOTE 拖放位置',JSON.stringify(await dropOn('盛開的果園','paintings-a')));await wait(1500);
  check('拖到空畫位即展出',await until(`document.body.innerText.includes('已展出「盛開的果園」')`,5),await js(status));
  await shot('drag-1-hung');
  log('NOTE 拖放位置',JSON.stringify(await dropOn('夾竹桃與書本','paintings-a')));await wait(1500);
  check('拖到有畫的位置會互換',await until(`document.body.innerText.includes('換成「夾竹桃與書本」')`,5),await js(status));
  const sculpture=await js(`(()=>{const b=[...document.querySelectorAll('[aria-label="收藏作品，可拖曳"] button')].find(b=>b.textContent.includes('河馬'));return b?.textContent})()`);
  log('NOTE 拖放位置',JSON.stringify(await dropOn('河馬','paintings-b')));await wait(1200);
  check('立體作品拖到牆上被拒並提示',await js(`document.body.innerText.includes('立體作品請拖到展台、展櫃或地面')`),sculpture||'');
  await click('儲存配置');
  check('儲存',await until(`document.body.innerText.includes('配置與導覽順序已儲存')`,20));
  const after=await api();
  const id=t=>Object.values(after.collection).find(w=>w.title===t)?.id;
  check('畫位 A 是夾竹桃與書本、果園未展出',after.layout.placements.some(p=>p.slot==='paintings-a'&&p.work===id('夾竹桃與書本'))&&!after.layout.placements.some(p=>p.work===id('盛開的果園')),after.layout.placements.length+' 件');
  // Put the copy back as it was.
  const back=await fetch(B+'/api/exhibition',{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({revision:after.revision,layout:before.layout})});
  log('NOTE 復原副本',back.status);
  check('無錯誤',errors.length===0,JSON.stringify(errors.slice(0,3)));
}catch(e){log('CRASH',e?.stack??e);}
finally{ws.close();chrome.kill();}
