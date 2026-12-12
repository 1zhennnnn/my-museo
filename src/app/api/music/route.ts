import {maxAudioBytes} from '@/museum/music';
import {soundType,storeMusic} from '@/server/music';
import {foreign} from '@/server/http';
import {currentAccount,signedOut} from '@/server/session';

export async function POST(request:Request){
  if(foreign(request))return new Response(null,{status:403});
  const account=await currentAccount();
  if(!account)return signedOut();
  const tooLarge=()=>Response.json({error:'每首配樂上限為 32 MB。'},{status:413});
  if(Number(request.headers.get('content-length'))>maxAudioBytes)return tooLarge();
  const name=new URL(request.url).searchParams.get('name')?.trim();
  if(!name||name.length>160||!request.body)return Response.json({error:'請選擇音檔並提供曲名。'},{status:400});
  const reader=request.body.getReader(),chunks:Uint8Array[]=[];
  let size=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>maxAudioBytes){await reader.cancel();return tooLarge();}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const bytes=Buffer.concat(chunks,size),mime=soundType(bytes);
  if(!mime)return Response.json({error:'無法辨識音檔，請選擇 MP3、M4A（AAC）、WAV 或 OGG。'},{status:415});
  return Response.json(storeMusic(account.id,name,mime,bytes),{status:201});
}
