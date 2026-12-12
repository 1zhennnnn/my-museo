// Pack the museum as it was last curated into the VIVERSE visitor edition:
// viverse/snapshot.json (layout + works) and viverse/public/{works,media}/*.
// Reads a consistent copy of the database, never the live one.
//   node scripts/viverse/export.mjs [owner email]
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const root=process.cwd(), live=join(root,'.data','museo.sqlite');
const copy=mkdtempSync(join(tmpdir(),'museo-viverse-'));
execFileSync('sqlite3',[live,`.backup '${join(copy,'museo.sqlite')}'`]);
process.env.MUSEO_DATA_DIR=copy;
process.env.MUSEO_AUTO_INTRO='off';
const ex=await import(join(root,'src/server/exhibition.ts'));
const db=ex.database();
const email=process.argv[2];
const owner=(email?db.prepare('SELECT id FROM users WHERE email=?').get(email.toLowerCase()):db.prepare('SELECT id FROM users ORDER BY rowid LIMIT 1').get())?.id;
if(!owner)throw new Error('No such account.');
const {layout,collection}=ex.readExhibition(owner);

const out=join(root,'viverse'), pub=join(out,'public');
// Only the packed pictures are replaced; anything else kept in viverse/
// (thumbnails for the VIVERSE page, notes) is left alone.
rmSync(pub,{recursive:true,force:true});
mkdirSync(join(pub,'works'),{recursive:true});mkdirSync(join(pub,'media'),{recursive:true});
const ext=mime=>({'image/webp':'webp','image/jpeg':'jpg','image/png':'png','model/gltf-binary':'glb','video/mp4':'mp4','audio/mpeg':'mp3','audio/wav':'wav','audio/ogg':'ogg'})[mime]??'bin';
let bytes=0;
for(const work of Object.values(collection)){
  if(work.image?.startsWith('/api/works/')){
    const row=ex.readAsset(owner,work.id,false);
    if(row){const name=`${work.id}.${ext(String(row.mime))}`;writeFileSync(join(pub,'works',name),row.bytes);bytes+=row.bytes.length;work.image='./works/'+name;}
    else delete work.image;
  }
  delete work.original;            // the visitor's own upload stays private
  delete work.note;                // so do their notes
  if(work.media)work.media=work.media.flatMap(m=>{
    const row=db.prepare('SELECT mime,data FROM exhibit_media WHERE id=? AND owner=?').get(m.id,owner);
    if(!row)return [];
    const id=`${m.id}.${ext(String(row.mime))}`;
    writeFileSync(join(pub,'media',id),row.data);bytes+=row.data.length;
    return [{...m,id}];
  });
}
writeFileSync(join(out,'snapshot.json'),JSON.stringify({layout,collection,exported:new Date().toISOString()}));
rmSync(copy,{recursive:true,force:true});
console.log(`rooms ${layout.rooms?.length??0} · placements ${layout.placements?.length??0} · works ${Object.keys(collection).length} · files ${(bytes/1048576).toFixed(1)} MB`);
