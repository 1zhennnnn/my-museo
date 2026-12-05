import {recognize} from '@/server/ai';
import {recognizeFromMet} from '@/server/metMatch';
import {failed,foreign} from '@/server/http';
export const dynamic='force-dynamic';
export const maxDuration=300;

const max=24*1024*1024;
/** One photo in, one draft record out. The upload page calls this once per photo. */
export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  if(Number(request.headers.get('content-length'))>max+65536)
    return Response.json({ok:false,code:'unreadable',error:'單張照片上限為 24 MB。'},{status:400});
  const form=await request.formData().catch(()=>null);
  const file=form?.get('image');
  if(!(file instanceof File)||!file.size||file.size>max)
    return Response.json({ok:false,code:'unreadable',error:'請選擇 24 MB 以內的照片。'},{status:400});
  const hint={place:String(form?.get('place')??'').slice(0,80),museum:String(form?.get('museum')??'').slice(0,120)};
  try{
    const image=Buffer.from(await file.arrayBuffer());
    // A work the Met holds is found by picture, locally, with no AI quota spent.
    // Anything less than a sure match goes on to the AI as before.
    const met=await recognizeFromMet(image).catch(error=>{
      if(process.env.MUSEO_DEBUG)console.error('met',error);
      return null;
    });
    if(met)return Response.json({ok:true,result:met.result,check:met.check});
    return Response.json({ok:true,result:await recognize(image,hint)});
  }catch(error){return failed(error);}
}
