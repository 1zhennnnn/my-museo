import {finishSession} from '@/server/signin';
import {foreign} from '@/server/http';
export const dynamic='force-dynamic';

export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  await finishSession();
  return Response.json({ok:true});
}
