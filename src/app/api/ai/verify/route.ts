import {verify} from '@/server/verify';
import {foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
import type {Recognition} from '@/server/ai';
export const dynamic='force-dynamic';
export const maxDuration=120;

const text=(v:unknown,max:number)=>typeof v==='string'?v.slice(0,max):'';
/**
 * Check a recognition against Wikidata. Separate from recognition itself so
 * the page can show the AI's draft at once and the check when it arrives;
 * Wikidata is asked gently, one lookup at a time, and can take a while.
 */
export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();
  if(!account)return signedOut();
  const body=await request.json().catch(()=>null);
  if(!body||typeof body!=='object')return Response.json({ok:false,error:'資料格式不正確。'},{status:400});
  const r={title:text(body.title,200),original_title:text(body.original_title,200),artist:text(body.artist,120),
    artist_original:text(body.artist_original,120),museum:text(body.museum,120)} as Recognition;
  return Response.json({ok:true,check:await verify(r,{museum:text(body.hint,120)})});
}
