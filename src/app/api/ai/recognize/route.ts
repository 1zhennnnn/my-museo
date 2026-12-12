import {identify} from '@/server/identify';
import {failed,foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
import {paidAllowed} from '@/server/paidAi';
export const dynamic='force-dynamic';
export const maxDuration=300;

const max=24*1024*1024;
/** One photo in, one finished record out, already checked. The upload page calls this once per photo. */
export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();
  if(!account)return signedOut();
  if(Number(request.headers.get('content-length'))>max+65536)
    return Response.json({ok:false,code:'unreadable',error:'單張照片上限為 24 MB。'},{status:400});
  const form=await request.formData().catch(()=>null);
  const file=form?.get('image');
  if(!(file instanceof File)||!file.size||file.size>max)
    return Response.json({ok:false,code:'unreadable',error:'請選擇 24 MB 以內的照片。'},{status:400});
  const hint={place:String(form?.get('place')??'').slice(0,80),museum:String(form?.get('museum')??'').slice(0,120)};
  try{
    const image=Buffer.from(await file.arrayBuffer());
    // Search, recognition and every check run here; the page gets the result.
    const {result,check}=await identify(image,hint,{paid:paidAllowed(account)});
    return Response.json({ok:true,result,...(check?{check}:{})});
  }catch(error){return failed(error);}
}
