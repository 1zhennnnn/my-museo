import {foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';
import {PAGE_LIMIT,removePage,writePage} from '@/server/journal';
export const dynamic='force-dynamic';

const bad=(error:string,status=400)=>Response.json({error},{status});

export async function PUT(request:Request,{params}:{params:Promise<{id:string}>}){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();if(!account)return signedOut();
  if(Number(request.headers.get('content-length'))>PAGE_LIMIT)return bad('這一頁太大，無法同步（上限 24 MB）。',413);
  const text=await request.text();
  if(text.length>PAGE_LIMIT)return bad('這一頁太大，無法同步（上限 24 MB）。',413);
  let body:{created?:unknown;updated?:unknown;draft?:unknown};
  try{body=JSON.parse(text);}catch{return bad('資料格式不正確。');}
  const {id}=await params;
  const kept=writePage(account.id,{id,created:Number(body.created),updated:Number(body.updated),draft:body.draft??null});
  return kept?Response.json({page:{...kept,draft:undefined}}):bad('資料格式不正確。');
}

export async function DELETE(request:Request,{params}:{params:Promise<{id:string}>}){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();if(!account)return signedOut();
  const {id}=await params,updated=Number(new URL(request.url).searchParams.get('at'))||Date.now();
  return removePage(account.id,id,updated)?new Response(null,{status:204}):bad('資料格式不正確。');
}
