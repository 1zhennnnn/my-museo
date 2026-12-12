import {audioMetadata,audioRange,audioSlice} from '@/server/music';
import {currentAccount,signedOut} from '@/server/session';

async function serve(request:Request,{params}:{params:Promise<{id:string}>}){
  const account=await currentAccount();
  if(!account)return signedOut();
  const {id}=await params;
  const meta=audioMetadata(account.id,id);
  if(!meta)return new Response(null,{status:404});
  const size=Number(meta.size),range=request.headers.get('range');
  const headers=new Headers({'Content-Type':String(meta.mime),'Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
  const bounds=range?audioRange(range,size):[0,size-1];
  if(!bounds){headers.set('Content-Range','bytes */'+size);return new Response(null,{status:416,headers});}
  const [start,end]=bounds;
  headers.set('Content-Length',String(end-start+1));
  if(range)headers.set('Content-Range',`bytes ${start}-${end}/${size}`);
  const body=request.method==='HEAD'?null:new Uint8Array(audioSlice(account.id,id,start,end)!);
  return new Response(body,{status:range?206:200,headers});
}
export {serve as GET,serve as HEAD};
