// AUDIT_BASE=http://localhost:3200 AUDIT_TOKEN=<museo_session> node scripts/check/phone.mjs <output dir>
// Phone-size check (390×844, touch): every page fits the width, the menu opens, the walk pad moves the visitor, the journal opens.
import {spawn} from 'node:child_process';
import {writeFileSync,readFileSync,rmSync} from 'node:fs';
const S=process.argv[2], B=process.env.AUDIT_BASE??'http://localhost:3200', port=9337, t0=Date.now();
const log=(...a)=>console.log(((Date.now()-t0)/1000).toFixed(0)+'s '+a.join(' '));
const prof=S+'/chrome-phone'; rmSync(prof,{recursive:true,force:true});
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
const shot=async name=>{const r=await cdp('Page.captureScreenshot',{format:'png'});writeFileSync(`${S}/phone-${name}.png`,Buffer.from(r.result.data,'base64'));};
const until=async(cond,s)=>{for(let i=0;i<s;i++){const v=await js(cond);if(v&&!(typeof v==='string'&&v.startsWith('EXC')))return v;await wait(1000);}return false;};
const check=(name,ok,detail='')=>log(ok?'PASS':'FAIL',name,detail);
const go=async url=>{await cdp('Page.navigate',{url:'about:blank'});await wait(300);errors=[];await cdp('Page.navigate',{url});};
// Anything wider than the screen, by its right edge; fixed-position canvases and hidden things ignored.
const overflow=`(()=>{const w=innerWidth;const out=[];for(const e of document.querySelectorAll('body *')){const r=e.getBoundingClientRect();if(r.width&&r.right>w+2&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[hidden],dialog:not([open])'))out.push((e.tagName+'.'+String(e.className).slice(0,30)).trim()+':'+Math.round(r.right));}
  return {page:document.documentElement.scrollWidth,screen:w,wide:out.slice(0,5)}})()`;
const tok=process.env.AUDIT_TOKEN??'';
await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
await cdp('Network.setCookie',{name:'museo_session',value:tok,domain:'localhost',path:'/'});
const fits=async(name)=>{const o=await js(overflow);check(name+'：不超出螢幕寬度',o.page<=o.screen+1,JSON.stringify(o));};
try{
  for(const [name,path,ready] of [['新增作品','/add',"!!document.querySelector('input[type=file]')"],['帳號設定','/account',"document.body.innerText.includes('帳號')"],['布展工作室','/curate',"!!document.querySelector('[aria-label=\"目前展間\"]')"]]){
    await go(B+path);check(name+'：載入',await until(ready,60));await wait(4000);await fits(name);await shot(path.slice(1));
  }
  await go(B+'/');
  check('參觀：場景載入',await until('!!window.museo?.camera?.parent',120));
  await js(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('略過開場動畫'))?.click()`);
  await until(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('選擇展間'))`,40);await wait(2000);
  await fits('參觀');await shot('hall');
  check('參觀：有觸控方向鈕',await js(`!!document.querySelector('[aria-label="行走方向"]')`));
  // Hold "前進" on the pad.
  const z0=await js('window.museo.camera.parent.position.z');
  const pt=await js(`(()=>{const b=[...document.querySelectorAll('[aria-label="行走方向"] button')].find(b=>b.textContent.includes('前進')||b.getAttribute('aria-label')?.includes('前進'));if(!b)return null;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  if(pt){
    await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pt[0],y:pt[1]}]});await wait(2000);
    await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(500);
  }
  const z1=await js('window.museo.camera.parent.position.z');
  check('參觀：按住前進會走',pt&&Math.abs(z1-z0)>.2,`${z0?.toFixed?.(2)} → ${z1?.toFixed?.(2)}`);
  check('選單按鈕',await js(`(()=>{const b=document.querySelector('[aria-label="開啟選單"]');if(!b)return false;b.click();return true})()`));
  await wait(800);await shot('menu');
  check('選單列出頁面',await js(`['展品目錄','新增作品','布展工作室'].every(t=>document.body.innerText.includes(t))`));
  await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await wait(500);
  await go(B+'/?view=catalog');
  check('目錄：載入',await until(`(document.querySelector('dialog[open]')?.innerText??'').includes('展品目錄')`,60));await wait(1500);
  await fits('目錄');await shot('catalog');
  await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('丹鐸神廟'))?.click()`);
  check('作品詳情：載入',await until(`document.body.innerText.includes('編輯作品資料')`,30));await wait(2000);
  await fits('作品詳情');await shot('detail');
  // Journal from the hall's floor plan.
  await go(B+'/');await until('!!window.museo?.camera?.parent',120);
  await js(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('略過開場動畫'))?.click()`);
  await until(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('選擇展間'))`,40);
  await js(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('選擇展間'))?.click()`);await wait(1200);
  await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('進入手帳亭'))?.click()`);
  await until(`(document.querySelector('nav.room-crumb')?.innerText??'').includes('手帳亭')`,30);await wait(2000);
  await js(`(document.querySelector('[aria-label="全館平面圖"]')??document.querySelector('.map-button'))?.click()`);await wait(1200);
  await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('寫手帳'))?.click()`);
  check('手帳：開啟',await until(`!!document.querySelector('dialog[open] canvas')&&!!document.querySelector('[aria-label="手帳頁面"]')`,30));await wait(3000);
  await fits('手帳');await shot('journal');
  check('全程無錯誤',errors.length===0,JSON.stringify(errors.slice(0,3)));
}catch(e){log('CRASH',e?.stack??e);}
finally{ws.close();chrome.kill();}
