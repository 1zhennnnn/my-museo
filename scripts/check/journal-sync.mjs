// Two browsers, one account: AUDIT_BASE=http://localhost:3200 AUDIT_TOKEN=<museo_session> node scripts/check/journal-sync.mjs <output dir>
// Writes journal pages to that account (adds two, deletes one). Use a server on a COPY of the data.
// Two browsers (separate profiles = separate IndexedDB), one account: the journal follows the account.
import {spawn} from 'node:child_process';
import {readFileSync,rmSync} from 'node:fs';
const S=process.argv[2], B=process.env.AUDIT_BASE??'http://localhost:3200', t0=Date.now();
const log=(...a)=>console.log(((Date.now()-t0)/1000).toFixed(0)+'s '+a.join(' '));
const check=(name,ok,detail='')=>log(ok?'PASS':'FAIL',name,detail);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const tok=process.env.AUDIT_TOKEN??'';
const headers={Cookie:'museo_session='+tok,Origin:B};
async function device(name,port){
  const prof=S+'/chrome-sync-'+name; rmSync(prof,{recursive:true,force:true});
  const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new',`--remote-debugging-port=${port}`,
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',`--user-data-dir=${prof}`,'about:blank'],{stdio:'ignore'});
  let tabs; for(let i=0;i<50;i++){try{tabs=await (await fetch(`http://127.0.0.1:${port}/json`)).json();break;}catch{await wait(200);}}
  const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let n=0;const pending=new Map();const errors=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}
    if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails?.exception?.description?.slice(0,200));};
  const cdp=(method,params={})=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
  const js=async expr=>{const r=await cdp('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,userGesture:true});return r.result?.result?.value;};
  const until=async(cond,s)=>{for(let i=0;i<s;i++){const v=await js(cond);if(v)return v;await wait(1000);}return false;};
  await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
  await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await cdp('Network.setCookie',{name:'museo_session',value:tok,domain:'localhost',path:'/'});
  const click=t=>js(`(()=>{const b=[...document.querySelectorAll('button,a')].find(b=>(b.textContent.trim().includes(${JSON.stringify(t)})||b.getAttribute('aria-label')===${JSON.stringify(t)})&&!b.disabled);if(!b)return false;b.click();return true})()`);
  const count=()=>js(`Number((document.querySelector('[aria-label="手帳頁面"]')?.innerText.match(/共 (\\d+) 頁/)??[])[1]??0)`);
  const idle=()=>until(`!document.querySelector('[aria-label="選擇頁面"]')?.disabled`,40);
  const status=()=>js(`[...document.querySelectorAll('dialog[open] small[role=status]')].map(s=>s.textContent).join('')`);
  async function openJournal(){
    await cdp('Page.navigate',{url:'about:blank'});await wait(300);
    await cdp('Page.navigate',{url:B+'/'});
    await until('!!window.museo?.camera?.parent',120);await click('略過開場動畫');
    await until(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('選擇展間'))`,40);
    await click('選擇展間');await wait(1200);
    await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('進入手帳亭'))?.click()`);
    await until(`(document.querySelector('nav.room-crumb')?.innerText??'').includes('手帳亭')`,30);await wait(1500);
    await js(`(document.querySelector('[aria-label="全館平面圖"]')??document.querySelector('.map-button'))?.click()`);await wait(1200);
    await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('寫手帳'))?.click()`);
    await until(`!!document.querySelector('[aria-label="手帳頁面"]')`,30);await idle();await wait(1500);
  }
  return {js,until,click,count,idle,status,openJournal,errors,close:()=>{ws.close();chrome.kill();}};
}
const server=async()=>(await (await fetch(B+'/api/journal',{headers})).json()).pages;
let A,Bdev;
try{
  log('NOTE 帳號上原有頁數',(await server()).filter(p=>!p.deleted).length);
  A=await device('a',9341);
  await A.openJournal();
  const a0=await A.count();
  check('裝置 A 開啟手帳',a0>=1,'共 '+a0+' 頁 · '+await A.status());
  // Put a collection photo on the current page.
  await A.click('照片');await wait(800);
  await A.js(`document.querySelector('[aria-label="選擇館藏照片，可複選"]')?.querySelector('button,input,label')?.click()`);await wait(500);
  await A.js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('貼上選取')&&!b.disabled)?.click()`);
  check('裝置 A 同步完成',await A.until(`[...document.querySelectorAll('dialog[open] small[role=status]')].some(s=>s.textContent.includes('已同步到帳號'))`,30),await A.status());
  await A.click('新增一頁');await A.idle();await wait(2500);
  const a1=await A.count();
  const onServer=(await server()).filter(p=>!p.deleted);
  check('帳號上的頁數與裝置 A 相同',onServer.length===a1,a1+' / '+onServer.length);
  check('帳號上的頁面含照片',onServer.some(p=>p.draft?.scene?.includes('"type":"Image"')||p.draft?.scene?.includes('"type":"image"')));
  A.close();A=null;
  // A different browser, nothing stored locally.
  Bdev=await device('b',9342);
  await Bdev.openJournal();
  const b0=await Bdev.count();
  check('裝置 B 看到同樣的頁數',b0===a1,'A '+a1+' / B '+b0);
  check('裝置 B 顯示已同步',(await Bdev.status()).includes('已同步'),await Bdev.status());
  const pages=await Bdev.js(`[...document.querySelector('[aria-label="選擇頁面"]').options].map(o=>o.textContent)`);
  // Go to the page with the photo (the first) and count objects on its canvas.
  await Bdev.js(`(()=>{const s=document.querySelector('[aria-label="選擇頁面"]');const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,'0');s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await Bdev.idle();await wait(3000);
  log('NOTE B 的頁面',JSON.stringify(pages));
  // B deletes the last page.
  await Bdev.js(`(()=>{const s=document.querySelector('[aria-label="選擇頁面"]');const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,String(s.options.length-1));s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await Bdev.idle();await wait(1000);
  await Bdev.click('刪除這頁');await wait(300);await Bdev.click('確定刪除');await Bdev.idle();await wait(2000);
  check('裝置 B 刪除並同步',(await Bdev.status()).includes('其他裝置也會刪除'),await Bdev.status());
  const b1=await Bdev.count();
  Bdev.close();Bdev=null;
  // Back on A, whose own browser still holds the deleted page.
  const {spawn:_s}=await import('node:child_process');
  A=await (async()=>{ // reopen with A's original profile directory (not wiped)
    const port=9344, prof=S+'/chrome-sync-a';
    const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new',`--remote-debugging-port=${port}`,
      '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',`--user-data-dir=${prof}`,'about:blank'],{stdio:'ignore'});
    let tabs; for(let i=0;i<50;i++){try{tabs=await (await fetch(`http://127.0.0.1:${port}/json`)).json();break;}catch{await wait(200);}}
    const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
    let n=0;const pending=new Map();
    ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}};
    const cdp=(method,params={})=>new Promise(r=>{const id=++n;pending.set(id,r);ws.send(JSON.stringify({id,method,params}));});
    const js=async expr=>(await cdp('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,userGesture:true})).result?.result?.value;
    const until=async(cond,s)=>{for(let i=0;i<s;i++){const v=await js(cond);if(v)return v;await wait(1000);}return false;};
    await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
    await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
    await cdp('Network.setCookie',{name:'museo_session',value:tok,domain:'localhost',path:'/'});
    await cdp('Page.navigate',{url:B+'/'});
    await until('!!window.museo?.camera?.parent',120);
    await js(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('略過開場動畫'))?.click()`);
    await until(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('選擇展間'))`,40);
    await js(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('選擇展間'))?.click()`);await wait(1200);
    await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('進入手帳亭'))?.click()`);
    await until(`(document.querySelector('nav.room-crumb')?.innerText??'').includes('手帳亭')`,30);await wait(1500);
    await js(`(document.querySelector('[aria-label="全館平面圖"]')??document.querySelector('.map-button'))?.click()`);await wait(1200);
    await js(`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.includes('寫手帳'))?.click()`);
    await until(`!!document.querySelector('[aria-label="手帳頁面"]')`,30);await wait(4000);
    const n2=await js(`Number((document.querySelector('[aria-label="手帳頁面"]')?.innerText.match(/共 (\\d+) 頁/)??[])[1]??0)`);
    return {n2,close:()=>{ws.close();chrome.kill();}};
  })();
  check('裝置 A 重開後也少了被刪的頁',A.n2===b1,'A '+A.n2+' / B '+b1);
  A.close();A=null;
  check('帳號上的頁數一致',(await server()).filter(p=>!p.deleted).length===b1);
}catch(e){log('CRASH',e?.stack??e);}
finally{A?.close();Bdev?.close();}
