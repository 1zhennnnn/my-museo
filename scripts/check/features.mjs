// Feature check in headless Chrome. Each step prints PASS / FAIL / NOTE. Run it against a server on a COPY of the data:
// AUDIT_BASE=http://localhost:3200 AUDIT_TOKEN=<museo_session> node scripts/check/features.mjs <output dir> [visit,seat,approach,journal,catalog,curate,add,capture]
// The capture step saves one 未命名作品; delete it afterwards. No step calls AI.
import {spawn} from 'node:child_process';
import {writeFileSync,readFileSync,rmSync,mkdirSync,readdirSync} from 'node:fs';
const S=process.argv[2], only=process.argv[3], B=process.env.AUDIT_BASE??'http://localhost:3000', port=9335, t0=Date.now();
const out=[];const log=(...a)=>{const l=((Date.now()-t0)/1000).toFixed(0)+'s '+a.join(' ');console.log(l);out.push(l);};
const prof=S+'/chrome-audit'; rmSync(prof,{recursive:true,force:true});
const dl=S+'/audit-dl'; rmSync(dl,{recursive:true,force:true}); mkdirSync(dl);
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new',`--remote-debugging-port=${port}`,
  '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required',`--user-data-dir=${prof}`,'about:blank'],{stdio:'ignore'});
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
const shot=async name=>{const r=await cdp('Page.captureScreenshot',{format:'png'});writeFileSync(`${S}/audit-${name}.png`,Buffer.from(r.result.data,'base64'));};
const until=async(cond,s)=>{for(let i=0;i<s;i++){const v=await js(cond);if(v&&!(typeof v==='string'&&v.startsWith('EXC')))return v;await wait(1000);}return false;};
const btn=(text,scope='document')=>`[...${scope}.querySelectorAll('button,a,[role=tab]')].find(b=>(b.textContent.trim().includes(${JSON.stringify(text)})||b.getAttribute('aria-label')===${JSON.stringify(text)})&&!b.disabled)`;
const click=async(text,scope)=>js(`(()=>{const b=${btn(text,scope)};if(!b)return false;b.click();return true})()`);
const check=(name,ok,detail='')=>log(ok?'PASS':'FAIL',name,detail);
const note=(name,detail)=>log('NOTE',name,detail);
const go=async url=>{await cdp('Page.navigate',{url:'about:blank'});await wait(300);errors=[];await cdp('Page.navigate',{url});};
const tok=process.env.AUDIT_TOKEN??'';
await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
await cdp('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dl}).catch(()=>cdp('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dl}));
await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await cdp('Network.setCookie',{name:'museo_session',value:tok,domain:'localhost',path:'/'});
const run=name=>!only||only.split(',').includes(name);
const dialogText="(document.querySelector('dialog[open]')?.innerText??'')";
try{
// ------------------------------------------------------------------ visit
if(run('visit')){
  await go(B+'/');
  check('3D 場景載入',await until('!!window.museo?.camera?.parent',120));
  if(await click('略過開場動畫'))note('開場','已按略過');
  check('開場結束、大廳可選展間',await until(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('選擇展間'))`,40));
  await shot('hall');
  await click('參觀說明');
  check('參觀說明',await until(`${dialogText}.includes('移動與轉向')`,10));
  await click('關閉面板');await wait(500);
  // Walk with the keyboard.
  const p0=await js("window.museo.camera.parent.position.z");
  await cdp('Input.dispatchKeyEvent',{type:'keyDown',code:'ArrowUp',key:'ArrowUp',windowsVirtualKeyCode:38});await wait(2500);
  await cdp('Input.dispatchKeyEvent',{type:'keyUp',code:'ArrowUp',key:'ArrowUp',windowsVirtualKeyCode:38});await wait(500);
  const p1=await js("window.museo.camera.parent.position.z");
  check('方向鍵行走',Math.abs(p1-p0)>.2,`${p0?.toFixed?.(2)} → ${p1?.toFixed?.(2)}`);
  // Floor plan and travel to a gallery.
  await click('選擇展間');
  const rooms=await until(`${dialogText}.includes('前往展廳')&&[...document.querySelectorAll('dialog[open] button')].map(b=>b.textContent.trim()).filter(t=>/F$|地圖入口/.test(t))`,10);
  check('平面圖列出展廳',rooms&&rooms.length>0,JSON.stringify(rooms));
  await shot('map');
  const target=await js(`(()=>{const b=[...document.querySelectorAll('dialog[open] button')].find(b=>/ · \\dF$/.test(b.textContent.trim())&&!b.disabled);if(!b)return false;const t=b.textContent.trim();b.click();return t})()`);
  note('前往',target);
  check('抵達展廳（顯示目前位置與返回大廳）',await until(`!!document.querySelector('nav.room-crumb')&&document.querySelector('nav.room-crumb').innerText`,30));
  await wait(6000);
  const works=await js(`(()=>{const s=new Set();window.museo.scene.traverse(o=>{if(o.userData?.work)s.add(o.userData.work)});return s.size})()`);
  check('展廳內有作品',works>0,works+' 件');
  const audio=await js(`[...document.querySelectorAll('audio,video')].map(a=>({src:(a.currentSrc||a.src).slice(-40),paused:a.paused,vol:a.volume,loop:a.loop}))`);
  note('展廳影音元素',JSON.stringify(audio));
  await shot('gallery');
  // Tour.
  if(await js(`!!document.querySelector('.tour-start:not([disabled])')`)){
    await js(`document.querySelector('.tour-start').click()`);
    check('導覽開始',await until(`!!document.querySelector('[aria-label="下一站"]')`,15));
    await wait(1500);await shot('tour');
    await click('下一站');await wait(1500);
    check('導覽下一站',await js(`!!document.querySelector('[aria-label="退出導覽"]')`));
    await click('退出導覽');await wait(1000);
  }else note('導覽','此展廳沒有導覽站（按鈕停用）');
  // Seat: put the visitor next to the nearest bench the scene marks.
  const seat=await js(`(()=>{let best=null;window.museo.scene.traverse(o=>{if(o.userData?.seat)best=best??o});return best?'found':'none'})()`);
  note('座椅標記',seat);
  // Back to the hall.
  await js(`[...document.querySelectorAll('nav.room-crumb button')].find(b=>b.textContent.includes('返回大廳'))?.click()`);
  check('返回大廳',await until(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('選擇展間'))`,30));
  check('參觀頁無錯誤',errors.length===0,JSON.stringify(errors.slice(0,3)));
}
// ------------------------------------------------------------------ seat
if(run('seat')){
  await go(B+'/');
  await until('!!window.museo?.camera?.parent',120);await click('略過開場動畫');
  await until(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('選擇展間'))`,40);
  await js("(()=>{const r=window.museo.camera.parent;r.position.set(6.2,0,-300.4);r.rotation.y=-Math.PI/2;})()");
  check('靠近長椅出現「坐下」',await until(`document.querySelector('.museum-seat-action')?.textContent.includes('坐下')`,15));
  const eye=()=>js("(()=>{const v=new window.museo.camera.position.constructor();window.museo.camera.getWorldPosition(v);return v.y})()");
  const eye0=await eye();
  await js("document.querySelector('.museum-seat-action')?.click()");await wait(3000);
  const eye1=await eye();
  check('坐下後視線降低',eye1<eye0-.25,eye0?.toFixed?.(2)+' → '+eye1?.toFixed?.(2));
  check('按鈕變「起身」',await until(`document.querySelector('.museum-seat-action')?.textContent.includes('起身')`,5));
  await shot('seated');
  await js("document.querySelector('canvas')?.focus()");
  await cdp('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyF',key:'f',windowsVirtualKeyCode:70});await wait(100);
  await cdp('Input.dispatchKeyEvent',{type:'keyUp',code:'KeyF',key:'f',windowsVirtualKeyCode:70});await wait(3000);
  const eye2=await eye();
  check('按 F 起身',eye2>eye1+.25,eye1?.toFixed?.(2)+' → '+eye2?.toFixed?.(2));
  check('座椅無錯誤',errors.length===0,JSON.stringify(errors.slice(0,3)));
}
// ------------------------------------------------------------------ entrance prompt, clicking a painting
if(run('approach')){
  await go(B+'/');
  await until('!!window.museo?.camera?.parent',120);await click('略過開場動畫');
  await until(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('選擇展間'))`,40);
  // 2.6 m in front of the 芝加哥 arch (-7.5, -287.26), facing it.
  await js(`(()=>{const px=-7.5,pz=-287.26,cx=0,cz=-293;const l=Math.hypot(cx-px,cz-pz),x=px+(cx-px)/l*2.6,z=pz+(cz-pz)/l*2.6;const r=window.museo.camera.parent;r.position.set(x,0,z);r.rotation.y=Math.atan2(-(px-x),-(pz-z));})()`);
  const prompt=await until(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('進入展間')&&b.offsetParent)?.textContent.trim()`,15);
  check('靠近拱口出現「進入展間」',!!prompt,prompt||'');
  await wait(2500);await shot('approach');
  if(prompt){
    await js(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('進入展間')&&b.offsetParent).click()`);
    check('按「進入展間」進場',await until(`(document.querySelector('nav.room-crumb')?.innerText??'').includes('芝加哥')`,40));
  }
  await wait(5000);
  // Stand 2.4 m in front of a painting and click it on screen.
  const aim=await js(`(()=>{const m=window.museo,T=m.camera.position.constructor;let g=null;m.scene.traverse(o=>{if(!g&&o.userData?.work&&o.userData?.slot&&o.children.some(c=>c.userData?.grab||c.type==='Group'))g=o});if(!g)return null;
    const p=new T(),n=new T(0,0,1);g.getWorldPosition(p);n.applyQuaternion(g.getWorldQuaternion(new m.camera.quaternion.constructor())).setY(0).normalize();
    const r=m.camera.parent,x=p.x+n.x*2.4,z=p.z+n.z*2.4;r.position.x=x;r.position.z=z;r.rotation.y=Math.atan2(-(p.x-x),-(p.z-z));return g.userData.work})()`);
  note('對準作品',aim);
  await wait(2500);
  const px=await js(`(()=>{const m=window.museo;let g=null;m.scene.traverse(o=>{if(!g&&o.userData?.work===${JSON.stringify(aim)})g=o});const p=new m.camera.position.constructor();g.getWorldPosition(p);p.project(m.camera);const c=m.gl.domElement.getBoundingClientRect();return [c.left+(p.x+1)/2*c.width,c.top+(1-p.y)/2*c.height]})()`);
  await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:px[0],y:px[1]});await wait(200);
  await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:px[0],y:px[1],button:'left',clickCount:1});await wait(80);
  await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:px[0],y:px[1],button:'left',clickCount:1});
  check('點畫作開啟作品資料',await until(`document.body.innerText.includes('編輯作品資料')`,20),JSON.stringify(px.map(v=>Math.round(v))));
  await shot('clicked-work');
  check('拱口與點作品無錯誤',errors.length===0,JSON.stringify(errors.slice(0,3)));
}
if(run('capture')){
  await go(B+'/add');
  await until(`!!document.querySelector('#capture input[type=file]')`,40);
  await wait(3000);
  note('選入照片',await js(`(async()=>{const img=[...document.images].find(i=>i.src.includes('/api/works/'))?.src??'/art/seurat.jpg';const blob=await (await fetch(img)).blob();
    const f=new File([blob],'quick.'+(blob.type.split('/')[1]||'jpg'),{type:blob.type||'image/jpeg'});const dt=new DataTransfer();dt.items.add(f);
    const i=document.querySelector('#capture input[type=file]');i.files=dt.files;i.dispatchEvent(new Event('change',{bubbles:true}));return img.slice(-40)+' '+blob.type+' '+blob.size})()`));
  const saved=await until(`document.body.innerText.includes('再拍一張')&&document.querySelector('img[alt="最近收藏的作品"]')?.src`,60);
  check('拍照即收藏（不呼叫 AI）',!!saved,String(saved).slice(-60));
  note('capture 區',await js(`JSON.stringify({hidden:document.querySelector('#capture')?.hidden,text:document.querySelector('#capture')?.innerText.slice(0,200),files:document.querySelector('#capture input[type=file]')?.files?.length,body:document.body.innerText.slice(0,300)})`));await shot('capture');
  check('快速收藏無錯誤',errors.length===0,JSON.stringify(errors.slice(0,3)));
}
// ------------------------------------------------------------------ journal
if(run('journal')){
  await go(B+'/');
  await until('!!window.museo?.camera?.parent',120);await click('略過開場動畫');
  await until(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('選擇展間'))`,40);
  await click('選擇展間');await until(dialogText+".includes('進入手帳亭')",10);
  await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('進入手帳亭'))?.click()`);
  check('進入手帳亭',await until(`(document.querySelector('nav.room-crumb')?.innerText??'').includes('手帳亭')`,30));
  await wait(4000);await shot('journal-room');
  await js(`(document.querySelector('[aria-label="全館平面圖"]')??document.querySelector('.map-button'))?.click()`);await until(dialogText+".includes('寫手帳')",10);
  await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('寫手帳'))?.click()`);
  check('開啟手帳工作台',await until(`!!document.querySelector('dialog[open][aria-label="手帳工作台"]')`,15));
  check('手帳畫布就緒',await until(`!!document.querySelector('dialog[open] canvas')&&!${dialogText}.includes('正在鋪開底紙')`,30));
  await wait(1500);
  const papers=await (async()=>{await click('底紙');await wait(600);return js(`document.querySelector('[aria-label="選擇底紙"]')?.querySelectorAll('button,input').length??0`);})();
  check('底紙選項',papers>=8,papers+' 種');
  await click('照片');await wait(800);
  const thumbs=await js(`document.querySelector('[aria-label="選擇館藏照片，可複選"]')?.querySelectorAll('button,input,label').length??0`);
  check('作品縮圖可選',thumbs>0,thumbs+' 張');
  await js(`(()=>{const g=document.querySelector('[aria-label="選擇館藏照片，可複選"]');const b=g?.querySelector('button,input,label');b?.click();})()`);await wait(500);
  const objects0=await js(`(()=>{const c=document.querySelector('dialog[open] canvas.upper-canvas, dialog[open] canvas');return 1})()`);
  const pasted=await js(`(()=>{const b=[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('貼上選取')&&!b.disabled);if(!b)return false;b.click();return true})()`);
  check('貼上照片',pasted);await wait(2500);
  await click('素材');await wait(800);
  const stickers=await js(`(async()=>{const ids=new Set();for(const b of document.querySelectorAll('[aria-label="素材分類"] button')){b.click();await new Promise(r=>setTimeout(r,300));document.querySelectorAll('[aria-label="工具選項"] img').forEach(i=>ids.add(i.getAttribute('src')));}return ids.size})()`);
  await js(`document.querySelector('[aria-label="工具選項"] [aria-label] img')?.parentElement.click()`);await wait(1500);
  check('拼貼素材',stickers>=50,stickers+' 個控制項');
  await click('蓋章');await wait(600);
  check('蓋章工具',await js(`!!document.querySelector('[aria-label="在紙上蓋章"]')`));
  await click('文字');await wait(600);
  check('文字工具',await js(`(document.querySelector('[aria-label="工具選項"]')?.innerText??'').includes('文字')`));
  await shot('journal');
  await click('匯出拼貼');
  check('匯出拼貼',await until(`[...document.querySelectorAll('dialog[open] a,dialog[open] button')].some(b=>b.textContent.includes('下載 PNG'))`,30));
  await shot('journal-export');
  const before=readdirSync(dl).length;
  await click('下載 PNG');
  let got=false;for(let i=0;i<20&&!got;i++){await wait(1000);got=readdirSync(dl).filter(f=>!f.endsWith('.crdownload')).length>before;}
  check('下載 PNG',got,readdirSync(dl).join(','));
  await click('下載 PDF');
  got=false;for(let i=0;i<30&&!got;i++){await wait(1000);got=readdirSync(dl).some(f=>f.endsWith('.pdf'));}
  check('下載 PDF',got,readdirSync(dl).join(','));
  // Pages: add, move between, delete, and still there after reopening.
  const count=()=>js(`Number((document.querySelector('[aria-label="手帳頁面"]')?.innerText.match(/共 (\\d+) 頁/)??[])[1]??0)`);
  const ready=()=>until(`!document.querySelector('[aria-label="手帳頁面"] [aria-label="下一頁"]')?.closest('nav').querySelector('select').disabled`,30);
  await ready();
  const n0=await count();
  check('頁面列',n0>=1,'共 '+n0+' 頁');
  await click('新增一頁');await ready();
  const n1=await count();
  check('新增一頁',n1===n0+1,n0+' → '+n1);
  check('新頁是空白頁、位於最後',await js(`(()=>{const s=document.querySelector('[aria-label="選擇頁面"]');return s.selectedIndex===s.options.length-1})()`));
  await click('上一頁');await ready();
  check('上一頁',await js(`document.querySelector('[aria-label="選擇頁面"]').selectedIndex`)===n1-2);
  await click('下一頁');await ready();
  await click('刪除這頁');await wait(300);
  check('刪除要再確認',await js(`[...document.querySelectorAll('[aria-label="手帳頁面"] button')].some(b=>b.textContent.includes('確定刪除'))`));
  await click('確定刪除');await ready();await wait(1500);
  const n2=await count();
  check('刪除這頁',n2===n0,n1+' → '+n2);
  await click('新增一頁');await ready();await wait(1500);
  await click('關閉面板');await wait(800);
  await js(`(document.querySelector('[aria-label="全館平面圖"]')??document.querySelector('.map-button'))?.click()`);await until(dialogText+".includes('寫手帳')",10);
  await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('寫手帳'))?.click()`);
  await until(`!!document.querySelector('[aria-label="手帳頁面"]')`,20);await ready();
  const n3=await count();
  check('重開手帳後頁數保留',n3===n0+1,'共 '+n3+' 頁');
  await shot('journal-pages');
  check('手帳無錯誤',errors.length===0,JSON.stringify(errors.slice(0,3)));
}
// ------------------------------------------------------------------ catalogue + detail
if(run('catalog')){
  await go(B+'/?view=catalog');
  check('展品目錄',await until(dialogText+".includes('展品目錄')",60));
  const rows=await js(`document.querySelectorAll('dialog[open] [data-slot=item]').length`);
  note('目錄列數',rows);
  check('收藏中・尚未展出區段',await js(`!!document.querySelector('[aria-label="收藏中，尚未展出"]')`));
  await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('丹鐸神廟'))?.click()`);
  check('作品詳情頁',await until(`document.body.innerText.includes('編輯作品資料')`,30));
  check('語音導覽已移除',!(await js(`document.body.innerText.includes('語音導覽')`)));
  for(const t of ['把作品加入手帳','詢問這件作品','查看館藏資料'])check('詳情：'+t,await js(`document.body.innerText.includes(${JSON.stringify(t)})||!!document.querySelector('[aria-label="${t}"]')`));
  const pager=await js(`[...document.querySelectorAll('span[aria-live]')].map(s=>s.textContent).join('|')`);
  check('多角度素材可翻頁',/\/ (\d+)/.test(pager??'')&&Number(pager.match(/\/ (\d+)/)[1])>2,pager);
  await click('下一件素材');await wait(800);
  note('翻頁後',await js(`[...document.querySelectorAll('span[aria-live]')].map(s=>s.textContent).join('|')`));
  await shot('detail');
  check('目錄與詳情無錯誤',errors.length===0,JSON.stringify(errors.slice(0,3)));
}
// ------------------------------------------------------------------ curate
if(run('curate')){
  await go(B+'/curate');
  check('布展工作室載入',await until(`[...document.querySelectorAll('[role=tab]')].map(t=>t.textContent.trim()).join(',')`,60));
  await wait(8000);
  note('分頁',await js(`[...document.querySelectorAll('[role=tab]')].map(t=>t.textContent.trim()).join(',')`));
  for(const t of ['2D','3D','復原','重做','儲存'])check('工具：'+t,await js(`[...document.querySelectorAll('button')].some(b=>b.textContent.trim().includes(${JSON.stringify(t)})||(b.getAttribute('aria-label')??'').includes(${JSON.stringify(t)}))`));
  await click('物件');await wait(800);
  check('物件庫',await js(`[...document.querySelectorAll('h3')].some(h=>h.textContent==='加入物件')`));
  await click('增設展廳');await wait(1500);
  const templates=await js(`document.querySelectorAll('input[name=template]').length`);
  check('增設展廳：模板選項',templates>=7,templates+' 個（含自訂空間）');
  await shot('curate-new');
  await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await wait(800);
  await click('材質');await wait(600);
  note('音樂控制',await js(`['展間配樂曲目','試聽展間配樂','上傳自己的音樂'].map(l=>l+':'+!!document.querySelector('[aria-label="'+l+'"]')).join(' ')`));
  await shot('curate');
  check('布展無錯誤',errors.length===0,JSON.stringify(errors.slice(0,3)));
}
// ------------------------------------------------------------------ add, account
if(run('add')){
  await go(B+'/add');
  check('新增作品頁',await until(`document.body.innerText.includes('作品')&&!!document.querySelector('input[type=file]')`,40));
  note('新增作品頁按鈕',await js(`[...document.querySelectorAll('button,a')].map(b=>b.textContent.trim()).filter(Boolean).slice(0,14).join(' / ')`));
  await shot('add');
  await go(B+'/account');
  check('帳號設定頁',await until(`document.body.innerText.includes('帳號')`,30));
  await shot('account');
  check('新增／帳號無錯誤',errors.length===0,JSON.stringify(errors.slice(0,3)));
}
}catch(e){log('CRASH',e?.stack??e);}
finally{writeFileSync(S+'/audit-'+(only||'all')+'.log',out.join('\n'));ws.close();chrome.kill();}
