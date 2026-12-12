// Drive public WebXR input poses and buttons. The scene is read only to locate
// the authored panels; all navigation, editing and storage run in the app.
import assert from 'node:assert/strict';
export function visitChecks({js,until,wait,log,shot}){
  async function evaluated(fn,...args){
    const result=await js('('+fn.toString()+')(...'+JSON.stringify(args)+')');
    assert.ok(!(typeof result==='string'&&result.startsWith('EXC ')),String(result));
    return result;
  }
  async function setup(){
    await evaluated(()=>{
      const {camera,scene}=museo,rig=camera.parent;
      window.visitEvent={selectstart:0,selectend:0};
      for(const type of ['selectstart','selectend'])__session.addEventListener(type,e=>{if(e.inputSource.handedness==='right')visitEvent[type]++;});
      window.visitAt=(x,z,r=.25)=>{const eye=camera.getWorldPosition(camera.position.clone());return Math.hypot(eye.x-x,eye.z-z)<r;};
      window.visitHead=(x,z)=>{
        const p=rig.worldToLocal(camera.position.clone().set(x,rig.position.y+1.6,z));__xr.position.set(p.x,1.6,p.z);
      };
      window.visitAim=world=>{
        const target=rig.worldToLocal(world.clone()),start=camera.position.clone();start.y-=.15;
        const hand=__xr.controllers.right;
        const q=camera.quaternion.clone().setFromUnitVectors(start.clone().set(0,0,-1),target.sub(start).normalize());
        hand.position.set(start.x,start.y,start.z);hand.quaternion.set(q.x,q.y,q.z,q.w);
      };
      window.visitPanel=(name,u,v)=>{
        const m=scene.getObjectByName(name);if(!m)return false;
        const {width,height}=m.geometry.parameters;
        visitAim(m.localToWorld(camera.position.clone().set((u-.5)*width,(.5-v)*height,0)));return true;
      };
      window.visitPage=()=>new Promise((resolve,reject)=>{
        const req=indexedDB.open('my-museo-journal',1);
        req.onerror=()=>reject(req.error);
        req.onsuccess=()=>{
          const db=req.result;if(!db.objectStoreNames.contains('pages')){db.close();resolve(null);return;}
          const get=db.transaction('pages').objectStore('pages').getAll();
          get.onsuccess=()=>{db.close();const p=get.result.find(p=>p.id===sessionStorage.getItem('my-museo-journal-last-page'));resolve(p?.draft&&JSON.parse(p.draft.scene));};
        };
      });
    });
  }
  const trigger=async(value)=>{
    const type=value?'selectstart':'selectend',before=await js('visitEvent.'+type);
    await js("__xr.controllers.right.updateButtonValue('trigger',"+value+")");
    assert.ok(await until('visitEvent.'+type+'>'+before,10),'emulator emits '+type);
  };
  const tap=async()=>{await trigger(1);await trigger(0);};
  async function aim(name,u,v){
    assert.equal(await evaluated((n,u,v)=>visitPanel(n,u,v),name,u,v),true,'panel '+name);
    await wait(1400);
  }
  async function floorsAndSeat(){
    for(const [name,y,height] of [['一樓大廳',104,4.55],['二樓迴廊',192,1.65],['維納斯天台',104,0]]){
      await aim('樓層傳送 · '+name,.5,y/260);
      await tap();
      assert.ok(await until('Math.abs(museo.camera.parent.position.y-'+height+')<.01',8),'teleport from '+name);
    }
    log('PASS first floor, upper gallery and terrace round trip');
    await evaluated(()=>visitHead(6.35,-300.4));await wait(1800);
    await evaluated(()=>visitAim(museo.camera.position.clone().set(7.64,.54,-300.4)));
    await wait(1400);const yaw=await js('museo.camera.parent.rotation.y');
    await tap();
    assert.ok(await until('museo.camera.parent.position.y < -.12',8),'sit on atrium cushion');
    assert.equal(await js('museo.camera.parent.rotation.y'),yaw,'keep approach direction');
    await tap();
    assert.ok(await until('Math.abs(museo.camera.parent.position.y)<.02',8),'stand');
    log('PASS seat, orientation and stand');
  }
  async function journal(){
    await evaluated(()=>{
      let door;museo.scene.traverse(o=>{if(o.userData.portal?.startsWith('return-')&&o.children.some(k=>k.geometry?.type==='PlaneGeometry'))door=o;});
      const p=door.getWorldPosition(museo.camera.position.clone());visitHead(p.x,p.z);
    });
    assert.ok(await until("!!museo.scene.getObjectByName('樓層傳送 · 一樓大廳')",22),'back in hall');
    async function enterDesk(){
      // Cross from the walkable side after the hall's arrival transition.
      await wait(1600);
      await evaluated(()=>visitHead(6.6,-288.2));await wait(1400);
      await evaluated(()=>visitHead(7.9983,-286.5389));
      const arrived=await until("visitAt(52,-298.25) && !!museo.scene.getObjectByName('VR 手帳工作台')",30);
      if(!arrived)log('arrival pose',await js("museo.camera.getWorldPosition(museo.camera.position.clone()).toArray()"));
      assert.ok(arrived,'journal opens');
      assert.ok(await until("museo.scene.getObjectByName('VR 手帳工作台')?.material.map.image.getContext('2d').getImageData(35,70,1,1).data[0]>110",18),'journal paper ready');
      await evaluated(()=>visitHead(52,-299.65));await wait(700);
    }
    await enterDesk();
    const point=(x,y)=>aim('VR 手帳工作台',x/1010,y/904);
    await point(715,108);await tap();
    assert.ok(await until("visitPage().then(p=>p?.objects?.some(o=>o.name==='artwork')===true)",12),'collected art saved on page');
    const first=await js("visitPage().then(p=>p.objects.find(o=>o.name==='artwork'))");
    await point(20+first.left,58+first.top);await trigger(1);
    await point(20+first.left+65,58+first.top+85);await trigger(0);
    assert.ok(await until("visitPage().then(p=>p.objects.find(o=>o.name==='artwork').left>"+(first.left+35)+")",12),'drag persists');
    await point(714,390);await tap();await point(165,600);await tap();
    await point(895,767);await tap();
    assert.ok(await until("visitPage().then(p=>p.objects.some(o=>o.type.toLowerCase()==='group'))",12),'postmark saved');
    await shot('vr-journal');
    const saved=await js("visitPage().then(p=>JSON.stringify(p.objects))");
    await evaluated(()=>visitHead(52,-296.8));
    assert.ok(await until("visitAt(5.94,-288.99) && !!museo.scene.getObjectByName('樓層傳送 · 一樓大廳')",35),'arrive outside journal curtains');
    log('PASS return from atelier to hall');
    await enterDesk();
    await point(895,767);await tap();
    assert.equal(await js("visitPage().then(p=>JSON.stringify(p.objects))"),saved,'reopen objects with original positions and stamp');
    await point(705,766);await tap();
    assert.ok(await until("visitPage().then(p=>p?.objects.length===0)",10),'new empty page');
    await point(330,28);await tap();
    assert.ok(await until("visitPage().then(p=>p?.objects.some(o=>o.name==='artwork')===true)",12),'browse back to saved collage');
    log('PASS collect, enter atelier, place photo, drag, stamp, save, reopen and switch pages');
  }
  return {setup,floorsAndSeat,tap,journal};
}
