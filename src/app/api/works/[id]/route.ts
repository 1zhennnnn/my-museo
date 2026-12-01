import {readAsset} from '@/server/exhibition';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  const row=readAsset(id,new URL(request.url).searchParams.get('original')==='1');
  if(!row)return new Response(null,{status:404});
  return new Response(new Uint8Array(row.bytes as Uint8Array),{headers:{'Content-Type':String(row.mime),'X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=31536000, immutable'}});
}
