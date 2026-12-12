import type {Work} from './collection.ts';
export const mediaLabels={view:'多角度照片',page:'書頁／手稿',video:'錄像',audio:'聲音',caption:'影片字幕',model:'立體模型'} as const;
export type MediaKind=keyof typeof mediaLabels;
export interface ExhibitMedia {id:string;kind:MediaKind;name:string;source?:string}
import {staticEdition} from './edition.ts';
// In the static VIVERSE edition the export script saves each file as media/<id>.<ext>.
export const mediaUrl=(id:string)=>staticEdition?'./media/'+id:'/api/exhibit-media?id='+encodeURIComponent(id);
export const mediaAccept:Record<MediaKind,string>={view:'image/jpeg,image/png,image/webp',page:'image/jpeg,image/png,image/webp',video:'video/mp4,video/webm',audio:'.mp3,.m4a,.wav,.ogg',caption:'.vtt',model:'.glb'};

export function sculptureModelUrl(work:Work){
  const model=work.media?.find(m=>m.kind==='model');
  return model?mediaUrl(model.id):undefined;
}

export function readerItems(work:Work){
  const media=work.media??[];
  const model=media.find(m=>m.kind==='model');
  const photo=work.kind==='sculpture'&&work.image
    ? [{kind:'view',name:work.credit?'館方展示照片':'作品照片',src:work.image}] : [];
  return [
    ...(model?[{...model,src:mediaUrl(model.id)}]:[]),
    ...photo,
    ...media.filter(m=>m.kind!=='caption'&&m!==model).map(m=>({...m,src:mediaUrl(m.id)})),
  ];
}
