import {ask,type Exchange} from '@/server/ai';
import {readWork} from '@/server/exhibition';
import {failed,foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
export const dynamic='force-dynamic';
export const maxDuration=90;

/** One question about one work, with the few exchanges before it for context. */
export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();
  if(!account)return signedOut();
  const body=await request.json().catch(()=>null);
  const work=typeof body?.workId==='string'?readWork(account.id,body.workId):null;
  const question=typeof body?.question==='string'?body.question.trim():'';
  if(!work)return Response.json({ok:false,code:'unreadable',error:'找不到這件作品。'},{status:404});
  if(!question||question.length>500)return Response.json({ok:false,code:'unreadable',error:'請輸入 500 字以內的問題。'},{status:400});
  const history:Exchange[]=Array.isArray(body.history)
    ?body.history.filter((t:unknown):t is Exchange=>typeof (t as Exchange)?.q==='string'&&typeof (t as Exchange)?.a==='string')
      .map((t:Exchange)=>({q:t.q.slice(0,500),a:t.a.slice(0,2000)}))
    :[];
  try{return Response.json({ok:true,answer:await ask(account.id,work,question,history)});}
  catch(error){return failed(error);}
}
