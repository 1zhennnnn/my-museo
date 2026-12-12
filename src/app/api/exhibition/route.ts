import {isUploadId} from '@/museum/music';
import {audioMetadata} from '@/server/music';
import { readExhibition, saveExhibition } from '@/server/exhibition';
import { parseLayout } from '@/museum/exhibition';
import { currentAccount, signedOut } from '@/server/session';
export const dynamic='force-dynamic';

export async function GET() {
  const account=await currentAccount();
  if(!account)return signedOut();
  return Response.json(readExhibition(account.id),{headers:{'Cache-Control':'no-store'}});
}
export async function PUT(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== request.headers.get('host')) return new Response(null,{status:403});
  const account=await currentAccount();
  if(!account)return signedOut();
  const body = await request.json().catch(()=>null);
  const current=readExhibition(account.id);
  const layout=parseLayout(body?.layout,current.collection,false,current.layout.placements);
  if (!layout || !Number.isSafeInteger(body.revision) || body.revision < 0) {
    return Response.json({error:'展位或導覽資料無效，請檢查設定。'},{status:400});
  }
  if(layout.rooms.some(r=>r.music&&isUploadId(r.music.track)&&!audioMetadata(account.id,r.music.track))){
    return Response.json({error:'找不到所選的上傳配樂，請重新選擇。'},{status:400});
  }
  const saved = saveExhibition(account.id,body.revision,layout);
  if (!saved) return Response.json({error:'另一個視窗已儲存新版。你的草稿仍在畫面上，請重新載入最新版後再修改。'},{status:409});
  return Response.json(saved);
}
