// EVERY NAMED WORK GETS AN INTRODUCTION, WITHOUT ANYONE ASKING. Recognition
// (paid) only names a work; this writes its introduction with a free model
// (introduce runs free-only) in the background, one work at a time, whenever
// the museum is opened or a work is added. A work the visitor has written
// about, or still calls 未命名作品, is left alone. When the free quota runs
// out it waits a while and tries again on a later visit. The visitor can
// always have it rewritten from the work's own page (「請 AI 重新撰寫」).
import {introduce} from './ai';
import {readAsset,readCatalog,updateWork,type Owner} from './exhibition.ts';
import type {Work} from '../museum/collection.ts';

/** A stored, named work with no introduction yet. */
export const wantsIntro=(w:Work)=>Boolean(w.image?.startsWith('/api/works/')&&!w.description?.trim()&&w.title?.trim()&&w.title!=='未命名作品');

const running=new Set<Owner>();
const restingUntil=new Map<Owner,number>();
const REST=15*60_000;

/** Start writing the missing introductions for one museum, unless that is already under way. */
export function queueIntros(owner:Owner){
  if(process.env.MUSEO_AUTO_INTRO==='off'||running.has(owner)||(restingUntil.get(owner)??0)>Date.now())return;
  running.add(owner);
  void (async()=>{
    const tried=new Set<string>();
    try{
      for(;;){
        const next=Object.values(readCatalog(owner)).find(w=>wantsIntro(w)&&!tried.has(w.id));
        if(!next)break;
        tried.add(next.id);
        const row=readAsset(owner,next.id,false);
        let text='';
        try{text=(await introduce(next,row?Buffer.from(row.bytes as Uint8Array):null)).trim();}
        catch{restingUntil.set(owner,Date.now()+REST);break;}   // quota or service down: try again later
        // Written to only if still empty: the visitor may have typed one meanwhile.
        const now=readCatalog(owner)[next.id];
        if(text&&now&&wantsIntro(now))updateWork(owner,next.id,{description:text.slice(0,2000),aiIntro:true});
      }
    }catch{restingUntil.set(owner,Date.now()+REST);}
    finally{running.delete(owner);}
  })();
}
