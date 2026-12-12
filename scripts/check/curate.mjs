// Run against a server on a COPY of the data: AUDIT_BASE=http://localhost:3200 AUDIT_TOKEN=<museo_session> node scripts/check/curate.mjs <output dir>
// It saves twice (a test gallery is created then deleted; a painting is hung on 芝加哥 mount A then taken down).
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
const rooms=`[...document.querySelector('[aria-label="目前展間"]').options].map(o=>o.textContent)`;
const status=`[...document.querySelectorAll('[role=status]')].map(s=>s.textContent).join(' | ')`;
const NAME='驗收測試展廳';
await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await cdp('Network.setCookie',{name:'museo_session',value:tok,domain:'localhost',path:'/'});
try{
  const before=await api();
  log('NOTE 原有展間',before.layout.rooms.map(r=>r.name).join('、'),'revision',before.revision);
  await cdp('Page.navigate',{url:B+'/curate'});
  await until(`!!document.querySelector('[aria-label="目前展間"]')`,60);await wait(6000);
  // Create from a template.
  await click('增設展廳');await wait(1500);
  log('NOTE 建立',await js(`(()=>{const f=[...document.querySelectorAll('form')].find(f=>f.museum);if(!f)return 'no form';const name=f.querySelector('input[name=name],#room-name');if(name){const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(name,${JSON.stringify(NAME)});name.dispatchEvent(new Event('input',{bubbles:true}));}
    const m=f.museum;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(m,${JSON.stringify(NAME)});m.dispatchEvent(new Event('input',{bubbles:true}));
    f.querySelector('input[name=template][value=sculpture]')?.click();f.requestSubmit();return 'sent'})()`));
  check('新展間加入草稿',await until(`${rooms}.some(t=>t.includes(${JSON.stringify(NAME)}))`,20),JSON.stringify(await js(rooms)));
  check('顯示有未儲存的變更',await until(`document.body.innerText.includes('有未儲存的變更')`,5));
  await click('復原');await wait(1500);
  check('復原：新展間移除',!(await js(`${rooms}.some(t=>t.includes(${JSON.stringify(NAME)}))`)));
  await click('重做');await wait(1500);
  check('重做：新展間回來',await js(`${rooms}.some(t=>t.includes(${JSON.stringify(NAME)}))`));
  await click('儲存配置');
  check('儲存配置',await until(`document.body.innerText.includes('配置與導覽順序已儲存')`,20),await js(status));
  const saved=await api();
  const room=saved.layout.rooms.find(r=>r.name===NAME);
  check('資料庫有新展間',!!room,'revision '+before.revision+' → '+saved.revision);
  await cdp('Page.navigate',{url:'about:blank'});await wait(300);
  await cdp('Page.navigate',{url:B+'/curate'});
  await until(`!!document.querySelector('[aria-label="目前展間"]')`,60);await wait(5000);
  check('重新載入後仍在',await js(`${rooms}.some(t=>t.includes(${JSON.stringify(NAME)}))`));
  // The hall gets a doorway for it.
  const doors=await (await fetch(B+'/api/exhibition',{headers})).json();
  check('參觀頁有此展間的入口',doors.layout.rooms.some(r=>r.name===NAME&&!r.placeholder));
  // A stale save from "another window".
  const stale=await fetch(B+'/api/exhibition',{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({revision:before.revision,layout:before.layout})});
  check('舊版本存檔被拒（衝突）',stale.status===409,'HTTP '+stale.status);
  // Delete it again.
  await js(`(()=>{const s=document.querySelector('[aria-label="目前展間"]');const o=[...s.options].find(o=>o.textContent.includes(${JSON.stringify(NAME)}));const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(3000);
  await click('刪除展廳');await wait(1000);
  check('刪除前確認對話框',await until(`document.body.innerText.includes('刪除整個「${NAME}」')`,5));
  await click('確認刪除');await wait(1500);
  check('刪除後從草稿移除',!(await js(`${rooms}.some(t=>t.includes(${JSON.stringify(NAME)}))`)));
  await click('儲存配置');
  check('刪除後儲存',await until(`document.body.innerText.includes('配置與導覽順序已儲存')`,20),await js(status));
  const after=await api();
  check('資料庫已無此展間、其他展間不變',!after.layout.rooms.some(r=>r.name===NAME)&&after.layout.rooms.length===before.layout.rooms.length,after.layout.rooms.map(r=>r.name).join('、'));
  check('展出作品數不變',after.layout.placements.length===before.layout.placements.length,before.layout.placements.length+' → '+after.layout.placements.length);
  // Hang a newly imported painting on an empty mount in 芝加哥藝術博物館, save, see it in the visit, take it down again.
  await js(`(()=>{const s=document.querySelector('[aria-label="目前展間"]');const o=[...s.options].find(o=>o.textContent.includes('芝加哥'));const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(4000);
  await click('物件');await wait(1000);
  const found='展畫 A';
  log('NOTE 選掛點',await js(`(()=>{const it=[...[...document.querySelectorAll('h3')].find(h=>h.textContent==='展間內的物件').closest('section').querySelectorAll('[data-slot=item]')].find(i=>i.textContent.trim()==='展畫 A');if(!it)return false;it.click();return true})()`));await wait(1200);
  log('NOTE 空掛點',found);
  const target='盛開的果園';
  await js(`(()=>{const s=document.querySelector('#part-work');const o=[...s.options].find(o=>o.textContent===${JSON.stringify(target)});const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(800);
  await click('掛上作品');await wait(1500);
  await click('儲存配置');
  check('掛畫後儲存',await until(`document.body.innerText.includes('配置與導覽順序已儲存')`,20));
  const hung=await api();
  const workId=Object.values(hung.collection).find(w=>w.title===target)?.id;
  const placement=hung.layout.placements.find(p=>p.work===workId);
  check('資料庫多一件展出',!!placement&&hung.layout.placements.length===before.layout.placements.length+1,placement?.slot??'');
  await shot('hung');
  // In the visit: go to the gallery and look for it in the scene.
  await cdp('Page.navigate',{url:'about:blank'});await wait(300);
  await cdp('Page.navigate',{url:B+'/'});
  await until('!!window.museo?.camera?.parent',120);await click('略過開場動畫');
  await until(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('選擇展間'))`,40);
  await click('選擇展間');await wait(1500);
  await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('芝加哥'))?.click()`);
  await until(`!!document.querySelector('nav.room-crumb')`,30);await wait(8000);
  check('參觀時展廳裡看得到這件',await js(`(()=>{let f=false;window.museo.scene.traverse(o=>{if(o.userData?.work===${JSON.stringify(workId)})f=true});return f})()`));
  check('展品目錄列入這件',await (async()=>{await cdp('Page.navigate',{url:B+'/?view=catalog'});return until(`(()=>{const sec=document.querySelector('[aria-label="收藏中，尚未展出"]');const rows=[...document.querySelectorAll('dialog[open] button')].filter(b=>b.textContent.includes(${JSON.stringify(target)}));return rows.length>0&&!sec?.innerText.includes(${JSON.stringify(target)})})()`,30);})());
  // Take it down through the studio.
  await cdp('Page.navigate',{url:B+'/curate'});
  await until(`!!document.querySelector('[aria-label="目前展間"]')`,60);await wait(6000);
  await js(`(()=>{const s=document.querySelector('[aria-label="目前展間"]');const o=[...s.options].find(o=>o.textContent.includes('芝加哥'));const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(4000);
  // Click the painting on the studio's 3D canvas, as a curator would.
  const px=await js(`(()=>{const m=window.museoStudio;let g=null;m.scene.traverse(o=>{if(!g&&o.userData?.work===${JSON.stringify(workId)})g=o});if(!g)return null;m.camera.updateMatrixWorld();const p=new m.camera.position.constructor();g.getWorldPosition(p);p.project(m.camera);const c=m.gl.domElement.getBoundingClientRect();return [c.left+(p.x+1)/2*c.width,c.top+(1-p.y)/2*c.height,p.z]})()`);
  log('NOTE 畫在畫面上的位置',JSON.stringify(px));
  if(px){for(const type of ['mouseMoved','mousePressed','mouseReleased'])await cdp('Input.dispatchMouseEvent',{type,x:px[0],y:px[1],button:'left',clickCount:1});}
  check('點畫作出現「從展廳撤下」',await until(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('從展廳撤下'))`,10));
  await shot('selected-work');
  await click('從展廳撤下');await wait(1500);
  await click('儲存配置');await until(`document.body.innerText.includes('配置與導覽順序已儲存')`,20);
  const down=await api();
  check('撤下後儲存、回到原本件數',down.layout.placements.length===before.layout.placements.length&&!down.layout.placements.some(p=>p.work===workId),before.layout.placements.length+' → '+down.layout.placements.length);
  await shot('after');
  check('無錯誤',errors.length===0,JSON.stringify(errors.slice(0,3)));
}catch(e){log('CRASH',e?.stack??e);}
finally{ws.close();chrome.kill();}
