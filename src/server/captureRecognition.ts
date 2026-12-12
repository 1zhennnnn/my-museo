// 拍照即收藏, then recognised in the background. The photo is saved first as
// 未命名作品 so nothing is lost; recognition (the same identify() the upload
// page uses: the free picture search first, paid Gemini only for accounts
// allowed it) runs here on the server, so it finishes even if the visitor
// leaves the page. Its answer is written only while the work is still
// untitled — a name the visitor typed meanwhile always wins — and the free
// introduction follows through queueIntros.
import {identify} from './identify.ts';
import {AiError} from './ai';
import {recognizedFields} from './recognizedFields.ts';
import {readWork,updateWork,type Owner} from './exhibition.ts';
import {queueIntros} from './autoIntro.ts';

export const UNTITLED='未命名作品';

export type CaptureRecognition=
  |{state:'running'}
  |{state:'done';title:string;artist:string;checked:boolean;note:string}
  |{state:'unrecognized';note:string}
  |{state:'failed';note:string};

// What the capture page polls for. In memory: a restart forgets it, and the
// page then simply stops showing progress; the work itself is already saved.
// Kept on globalThis: Next.js may load this module once per route, and the
// route that starts a recognition is not the one the page polls.
const shared=globalThis as {museoCaptureStates?:Map<string,CaptureRecognition>};
const states=shared.museoCaptureStates??=new Map<string,CaptureRecognition>();
const key=(owner:Owner,id:string)=>owner+'/'+id;
export const captureState=(owner:Owner,id:string)=>states.get(key(owner,id));

export function recognizeCapture(owner:Owner,id:string,photo:Buffer,paid:boolean){
  const k=key(owner,id);
  states.set(k,{state:'running'});
  void (async()=>{
    try{
      const {result,check}=await identify(photo,{},{paid});
      const fields=recognizedFields(result,check);
      if(!fields){states.set(k,{state:'unrecognized',note:result.evidence||'沒有認出這件作品，請自行填寫名稱。'});return;}
      const now=readWork(owner,id);
      if(!now||now.title!==UNTITLED){states.set(k,{state:'unrecognized',note:'你已經自己填了名稱，辨識結果沒有覆寫。'});return;}
      updateWork(owner,id,fields);
      const checked=!check||check.status==='confirmed';
      states.set(k,{state:'done',title:fields.title!,artist:fields.artist??'',checked,
        note:checked?'已和館藏資料核對。':(check?.note||'請確認名稱是否正確。')});
      queueIntros(owner);
    }catch(error){
      states.set(k,{state:'failed',note:error instanceof AiError?error.message:'辨識失敗，照片已收藏，可以自行填寫名稱。'});
    }
    // Forget it after a while; the page polls for at most a few minutes.
    setTimeout(()=>states.delete(k),30*60_000).unref?.();
  })();
}
