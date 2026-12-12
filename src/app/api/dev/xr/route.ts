import {appendFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
export const dynamic='force-dynamic';

/**
 * What a headset session measured (see src/museum/XrSupport.tsx), appended to
 * .data/xr-log.jsonl so a test in the headset can be read off afterwards.
 * Development only: a production build answers 404.
 */
export async function POST(request:Request){
  if(process.env.NODE_ENV==='production')return new Response(null,{status:404});
  const text=await request.text();
  if(text.length>20_000)return new Response(null,{status:413});
  let body:unknown;
  try{body=JSON.parse(text);}catch{return new Response(null,{status:400});}
  if(!body||typeof body!=='object'||Array.isArray(body))return new Response(null,{status:400});
  const dir=process.env.MUSEO_DATA_DIR||join(process.cwd(),'.data');
  await mkdir(dir,{recursive:true});
  await appendFile(join(dir,'xr-log.jsonl'),JSON.stringify({at:new Date().toISOString(),...body})+'\n');
  return Response.json({ok:true});
}
