import {createHash} from 'node:crypto';
import {isPlainGlb} from './glb.ts';

export type Museum='cleveland'|'smithsonian';
export interface MuseumModel {museum:Museum;id:string;title:string;source:string;license:string}
interface FileRecord extends MuseumModel {file:string;sha256?:string}
const maxSize=64*1024*1024;
const accession=/^[\da-z][\da-z.()-]{0,59}$/i;
const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const cmaApi='https://openaccess-api.clevelandart.org/api/artworks/';
const siApi='https://3d-api.si.edu/api/v1.0/content/file/search?';

async function json(url:string){
  const res=await fetch(url,{signal:AbortSignal.timeout(18000),redirect:'error'});
  if(res.status===404)return null;
  if(!res.ok)throw Error('館方服務暫時無法使用，請稍後重試。');
  return res.json();
}
interface ClevelandWork {accession_number:string;title:string;share_license_status:string;models?:{mobile?:{url:string;sha256?:string}}}
function cleveland(row:ClevelandWork):FileRecord[]{
  const id=row.accession_number,asset=row.models?.mobile;
  if(!accession.test(id)||!asset||row.share_license_status!=='CC0')return [];
  const url=URL.parse(asset.url);
  if(url?.origin!=='https://3d.clevelandart.org'||!url.pathname.startsWith('/'+id+'/')||!url.pathname.endsWith('.glb'))return [];
  return [{museum:'cleveland',id,title:row.title,license:'CC0',source:'https://www.clevelandart.org/art/'+id,file:url.href,sha256:asset.sha256}];
}
interface SmithsonianRow {title:string;url?:string;content:{model_url?:string;uri:string;file_type:string;quality?:string}}
function smithsonian(row:SmithsonianRow):FileRecord[]{
  const id=(row.content.model_url??row.url??'').replace(/^3d_package:/,'');
  const url=URL.parse(row.content.uri);
  if(!uuid.test(id)||row.content.file_type!=='glb'||url?.origin!=='https://3d-api.si.edu'||
     !url.pathname.startsWith('/content/document/3d_package:'+id+'/')||!url.pathname.endsWith('.glb'))return [];
  return [{museum:'smithsonian',id,title:row.title,license:'Smithsonian Open Access',source:'https://3d-api.si.edu/voyager/3d_package:'+id,file:url.href}];
}
async function siRows(key:'q'|'model_url',value:string){
  const params=new URLSearchParams({[key]:value,file_type:'glb',rows:'40'});
  const data=await json(siApi+params);
  const rows:SmithsonianRow[]=data?.rows??[];
  // Prefer the web viewer's textured medium file over a very large master.
  return rows.sort((a,b)=>Number(b.content.quality==='Medium')-Number(a.content.quality==='Medium')).flatMap(smithsonian);
}

export async function searchModels(museum:Museum,term:string):Promise<MuseumModel[]>{
  let files:FileRecord[];
  if(museum==='smithsonian'){
    files=await siRows(uuid.test(term)?'model_url':'q',term);
  }else if(accession.test(term)&&/^\d/.test(term)){
    const data=await json(cmaApi+encodeURIComponent(term));
    files=data?.data?cleveland(data.data):[];
  }else{
    const data=await json(cmaApi+'?'+new URLSearchParams({q:term,is_3d:'1',limit:'30'}));
    files=(data?.data??[]).flatMap(cleveland);
  }
  const seen=new Set<string>();
  return files.filter(f=>!seen.has(f.id)&&seen.add(f.id)).slice(0,8).map(({file,sha256,...item})=>item);
}

export async function fetchMuseumModel(museum:Museum,id:string){
  let file:FileRecord|undefined;
  if(museum==='smithsonian'&&uuid.test(id)){
    file=(await siRows('model_url',id)).find(f=>f.id===id);
  }else if(museum==='cleveland'&&accession.test(id)){
    const data=await json(cmaApi+encodeURIComponent(id));
    if(data?.data)file=cleveland(data.data).find(f=>f.id===id);
  }
  if(!file)return null;
  const res=await fetch(file.file,{redirect:'error',signal:AbortSignal.timeout(90000)});
  if(!res.ok||!res.body)throw Error('館方模型暫時無法下載。');
  if(Number(res.headers.get('content-length'))>maxSize){await res.body.cancel();throw Error('館方模型超過 64 MB。');}
  const reader=res.body.getReader(),chunks:Uint8Array[]=[];
  let total=0;
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      total+=value.length;
      if(total>maxSize){await reader.cancel();throw Error('館方模型超過 64 MB。');}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const bytes=Buffer.concat(chunks,total);
  if(file.sha256&&createHash('sha256').update(bytes).digest('hex')!==file.sha256)throw Error('下載未通過館方檔案校驗，請重新匯入。');
  if(!isPlainGlb(bytes))throw Error('此館方模型的格式暫時無法展示。');
  return {file,bytes};
}
