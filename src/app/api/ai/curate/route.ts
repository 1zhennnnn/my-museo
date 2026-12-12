import {proposeExhibition} from '@/server/ai';
import {readCatalog} from '@/server/exhibition';
import {failed,foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
import {PAID_ONLY,paidAllowed} from '@/server/paidAi';
import {catalogLines,fitTemplate,roomLimit,roomLines,split,type Curation} from '@/museum/curate';
export const dynamic='force-dynamic';
export const maxDuration=120;

/**
 * An exhibition proposal (JSON `{theme}`) from the visitor's own collection.
 * Nothing is saved: the studio shows the proposal, the visitor adjusts it, and
 * building it only adds a room to their draft layout.
 */
export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();
  if(!account)return signedOut();
  if(!paidAllowed(account))return Response.json({ok:false,code:'unconfigured',error:PAID_ONLY},{status:403});
  try{
    const body=await request.json().catch(()=>null);
    const theme=typeof body?.theme==='string'?body.theme.trim():'';
    if(!theme||theme.length>500)return Response.json({ok:false,code:'unreadable',error:'請用 500 字以內描述想要的展覽。'},{status:400});
    const catalog=readCatalog(account.id);
    if(!Object.keys(catalog).length)return Response.json({ok:false,code:'unreadable',error:'收藏裡還沒有作品，先新增作品再來策展。'},{status:400});
    const limit=roomLimit();
    const p=await proposeExhibition(theme,catalogLines(catalog),roomLines(),limit);
    // Only works that exist, each once; then no more than a room can hold.
    const seen=new Set<string>();
    const picks=p.works.filter(w=>catalog[w.id]&&!seen.has(w.id)&&seen.add(w.id))
      .map(w=>({id:w.id,reason:w.reason.trim().slice(0,80)}));
    const {flats,objects}=split(catalog,picks.map(w=>w.id));
    const keep=new Set([...flats.slice(0,limit.walls),...objects.slice(0,limit.stands)]);
    const chosen=picks.filter(w=>keep.has(w.id));
    const counts=split(catalog,chosen.map(w=>w.id));
    const curation:Curation={title:p.title.trim().slice(0,40)||theme.slice(0,16),blurb:p.blurb.trim().slice(0,80),
      template:fitTemplate(p.room,counts.flats.length,counts.objects.length),picks:chosen};
    return Response.json({ok:true,curation});
  }catch(error){return failed(error);}
}
