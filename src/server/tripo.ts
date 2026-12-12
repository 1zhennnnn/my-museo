// Generates a model only after the owner confirms the paid Tripo action.
const base=()=>process.env.TRIPO_API_BASE||'https://openapi.tripo3d.ai';
export const tripoReady=()=>Boolean(process.env.TRIPO_API_KEY);
/** Credits one image-to-model costs, shown before the owner confirms. */
export const TRIPO_COST={credits:40,usd:.4};

export class TripoError extends Error{
  code:'unconfigured'|'balance'|'failed'|'timeout';
  constructor(message:string,code:TripoError['code']){super(message);this.code=code;}
}

async function call<T>(method:string,path:string,body?:BodyInit,json=true):Promise<T>{
  const key=process.env.TRIPO_API_KEY;
  if(!key)throw new TripoError('尚未設定 Tripo 金鑰。','unconfigured');
  const response=await fetch(base()+path,{method,body,
    headers:{Authorization:'Bearer '+key,...(json&&body?{'Content-Type':'application/json'}:{})},
    signal:AbortSignal.timeout(60_000)});
  const envelope=await response.json().catch(()=>null) as {code?:number;message?:string;data?:T}|null;
  if(!response.ok||envelope?.code!==0){
    if(envelope?.code===2010)throw new TripoError('Tripo 點數不足，請先儲值。','balance');
    throw new TripoError('Tripo 回應錯誤：'+(envelope?.message??response.status),'failed');
  }
  return envelope.data as T;
}

export async function tripoBalance(){
  return call<{balance:number;frozen:number}>('GET','/v3/account/balance');
}

/** Every http(s) URL in a task's output, with the path it sits under. */
export function outputUrls(output:unknown,path=''):{field:string;url:string}[]{
  if(typeof output==='string')return /^https?:\/\//.test(output)?[{field:path,url:output}]:[];
  if(Array.isArray(output))return output.flatMap((v,i)=>outputUrls(v,`${path}[${i}]`));
  if(output&&typeof output==='object')return Object.entries(output).flatMap(([k,v])=>outputUrls(v,path?`${path}.${k}`:k));
  return [];
}
/** The model to keep from a finished task: the textured (PBR) GLB first, then any GLB. */
export function pickModel(output:unknown){
  const urls=outputUrls(output), glb=(u:{url:string})=>/\.glb$/i.test(new URL(u.url).pathname);
  return (urls.find(u=>/pbr/i.test(u.field)&&glb(u))??urls.find(glb)??urls.find(u=>/model/i.test(u.field)))?.url;
}

/**
 * Photo in, GLB out. Uploads the picture, starts the task, polls until it is
 * done (a few minutes at most) and downloads the model.
 */
export async function tripoModel(photo:Buffer,mime:string,{timeoutMs=8*60_000}={}){
  const form=new FormData();
  form.append('file',new Blob([new Uint8Array(photo)],{type:mime}),'photo.'+(mime.split('/')[1]||'jpg'));
  const {file_token}=await call<{file_token:string}>('POST','/v3/files',form,false);
  const {task_id}=await call<{task_id:string}>('POST','/v3/generation/image-to-model',JSON.stringify({model:'v3.1-20260211',input:file_token,texture:true,texture_quality:'detailed'}));
  const deadline=Date.now()+timeoutMs;
  for(let wait=2000;;wait=Math.min(wait*1.5,10_000)){
    await new Promise(r=>setTimeout(r,wait));
    const task=await call<{status:string;output?:unknown}>('GET','/v3/tasks/'+encodeURIComponent(task_id));
    if(task.status==='success'){
      const url=pickModel(task.output);
      if(!url)throw new TripoError('Tripo 完成了，但沒有回傳模型檔。','failed');
      const file=await fetch(url,{signal:AbortSignal.timeout(120_000)});
      if(!file.ok)throw new TripoError('下載 Tripo 模型失敗。','failed');
      return {task:task_id,bytes:Buffer.from(await file.arrayBuffer())};
    }
    if(['failed','cancelled','banned','expired'].includes(task.status))throw new TripoError('Tripo 無法從這張照片產生模型（'+task.status+'）。','failed');
    if(Date.now()>deadline)throw new TripoError('Tripo 仍在產生中，請稍後再試。任務 '+task_id,'timeout');
  }
}
