import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {collection,type Work} from '@/museum/collection';
import { initialLayout, parseLayout, type Layout, type Snapshot } from '@/museum/exhibition';

let connection: DatabaseSync;
function database() {
  if (connection) return connection;
  const directory = process.env.MUSEO_DATA_DIR || join(process.cwd(),'.data');
  mkdirSync(directory,{recursive:true});
  const db = new DatabaseSync(join(directory,'museo.sqlite'));
  try {
    db.exec('PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS exhibitions (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, layout TEXT NOT NULL)');
    db.exec('CREATE TABLE IF NOT EXISTS works (id TEXT PRIMARY KEY, metadata TEXT NOT NULL, original BLOB NOT NULL, image BLOB NOT NULL, mime TEXT NOT NULL)');
    db.prepare('INSERT OR IGNORE INTO exhibitions VALUES (?,0,?)').run('first-gallery',JSON.stringify(initialLayout));
  } catch (error) {
    db.close();
    throw error;
  }
  connection = db;
  return db;
}
export function readCatalog(){
  const catalog={...collection};
  for(const row of database().prepare('SELECT metadata FROM works').all()){
    const work=JSON.parse(String(row.metadata)) as Work;catalog[work.id]=work;
  }
  return catalog;
}
export function storeWork(work:Work,original:Buffer,image:Buffer,mime:string){
  database().prepare('INSERT INTO works VALUES (?,?,?,?,?)').run(work.id,JSON.stringify(work),original,image,mime);
}
export function readAsset(id:string,original:boolean){
  return database().prepare(original?'SELECT original AS bytes,mime FROM works WHERE id=?':"SELECT image AS bytes,'image/webp' AS mime FROM works WHERE id=?").get(id);
}
export function readExhibition(): Snapshot {
  const row = database().prepare('SELECT revision,layout FROM exhibitions WHERE id=?').get('first-gallery')!;
  const catalog=readCatalog();
  const raw=JSON.parse(String(row.layout));
  // A row still at revision 0 with no rooms has never been curated — it is the
  // seed this build shipped with, so it follows the current seed rather than
  // stranding works on slots that no longer exist.
  const layout = row.revision===0 && raw.rooms===undefined
    ? initialLayout
    : parseLayout(raw,catalog,true);
  if (!layout) throw new Error('無法讀取展廳配置');
  return {revision:Number(row.revision),layout,collection:catalog};
}
export function saveExhibition(revision: number, layout: Layout): Snapshot | null {
  const result = database().prepare('UPDATE exhibitions SET revision=revision+1, layout=? WHERE id=? AND revision=?')
    .run(JSON.stringify(layout),'first-gallery',revision);
  return result.changes === 1 ? {revision:revision+1,layout,collection:readCatalog()} : null;
}
