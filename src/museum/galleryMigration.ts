import {galleryDesign,isGalleryTemplate} from './galleryDesign.ts';
import type {GalleryRoom} from './building.ts';
import type {Layout} from './exhibition.ts';

// The previous release gave its seven sample rooms fixed IDs. Only remove
// untouched, empty samples. A chosen template belongs to its room from now on.
export function migrateTemplateRooms(raw:Layout,hadSampleMigration:boolean):Layout {
  const legacyNames:Record<string,string>={paintings:'芝加哥藝術博物館',impressionists:'印象派收藏',sculpture:'我的雕塑展'};
  const previous=raw.rooms??Object.keys(legacyNames).map(id=>({
    id,name:legacyNames[id],floor:1 as const,museum:id==='paintings'?legacyNames[id]:undefined
  }));
  const rooms:GalleryRoom[]=previous.flatMap((room:GalleryRoom)=>{
    if(room.template||room.blueprint)return [room];
    const template=isGalleryTemplate(room.id)?room.id:'paintings';
    if(!isGalleryTemplate(room.id))return [{...room,template,floor:hadSampleMigration?2:room.floor}];
    const design=galleryDesign(template);
    const defaultTitle=room.name===design.name||room.name===legacyNames[room.id];
    const defaultCopy=!room.blurb||room.blurb===design.description||room.blurb==='示範收藏 · 公共領域畫作'||room.blurb==='示範分類 · 尚未建置';
    const defaultCategory=(!room.museum||room.museum===legacyNames[room.id])&&
      (!room.exhibition||room.exhibition===legacyNames[room.id]||room.exhibition===design.name);
    const placed=raw.placements.some(p=>p.slot.slice(0,p.slot.lastIndexOf('-'))===room.id);
    if(!placed&&defaultTitle&&defaultCopy&&defaultCategory)return [];
    const name=room.name===design.name?(room.exhibition||room.museum||room.name):room.name;
    return [{...room,template,name,blurb:defaultCopy?undefined:room.blurb}];
  });
  return {...raw,rooms};
}
