import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {collection,type Work} from '../museum/collection.ts';
import {baseOutline,enclose,validPlan} from '../museum/freeBuild.ts';
import { migrateTemplateRooms } from '../museum/galleryMigration.ts';
import {presetPlan} from '../museum/templateParts.ts';
import {isGalleryTemplate} from '../museum/galleryDesign.ts';
import { initialLayout, parseLayout, type Layout, type Snapshot } from '../museum/exhibition.ts';

/**
 * Every museum belongs to one account. A visitor's works, the edits they made
 * to the works that ship with the build, and their layout are all kept under
 * their account id — `owner` below — and every read and write here names it,
 * so one account can never see or change another's.
 *
 * What was in the database before accounts existed has owner '' (and the
 * layout the id 'first-gallery'). The first account to sign up takes it over:
 * see claimUnowned.
 */
export type Owner=string;
const unclaimedLayout='first-gallery';

let connection: DatabaseSync;
export function database() {
  if (connection) return connection;
  const directory = process.env.MUSEO_DATA_DIR || join(process.cwd(),'.data');
  mkdirSync(directory,{recursive:true});
  const db = new DatabaseSync(join(directory,'museo.sqlite'));
  try {
    db.exec('PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS exhibitions (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, layout TEXT NOT NULL)');
    db.exec('CREATE TABLE IF NOT EXISTS exhibit_media (id TEXT PRIMARY KEY, owner TEXT NOT NULL, work TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, data BLOB NOT NULL, rank INTEGER NOT NULL DEFAULT 0)');
    db.exec('CREATE INDEX IF NOT EXISTS exhibit_media_owner_work ON exhibit_media(owner,work)');
    db.exec('CREATE TABLE IF NOT EXISTS music (owner TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,mime TEXT NOT NULL,data BLOB NOT NULL,PRIMARY KEY(owner,id))');
    // The journal's pages, one row each, so the same pages open on every device signed in to the account. A deleted page keeps its row (deleted=1, no draft) so another device does not send it back.
    db.exec('CREATE TABLE IF NOT EXISTS journal_pages (owner TEXT NOT NULL,id TEXT NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL,deleted INTEGER NOT NULL DEFAULT 0,draft TEXT,PRIMARY KEY(owner,id))');
    db.exec('CREATE TABLE IF NOT EXISTS works (id TEXT PRIMARY KEY, metadata TEXT NOT NULL, original BLOB NOT NULL, image BLOB NOT NULL, mime TEXT NOT NULL)');
    // Edits to the works that ship with the build. They have no row in
    // `works` — their pictures live in /public — so what the visitor changes
    // about them (an introduction written for them, a corrected date) is kept
    // here and laid over the shipped record when the catalog is read.
    db.exec('CREATE TABLE IF NOT EXISTS work_overrides (id TEXT PRIMARY KEY, metadata TEXT NOT NULL)');
    db.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
      password TEXT NOT NULL, created INTEGER NOT NULL)`);
    // Only a hash of each session token is kept, so a copy of the database
    // does not let anyone sign in as anybody.
    db.exec('CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL)');
    db.exec('BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS museo_migrations (id TEXT PRIMARY KEY)');
    if(!db.prepare("SELECT 1 FROM pragma_table_info('exhibit_media') WHERE name='model_source'").get())db.exec('ALTER TABLE exhibit_media ADD COLUMN model_source TEXT');
    if(!db.prepare("SELECT 1 FROM pragma_table_info('exhibit_media') WHERE name='rank'").get())db.exec('ALTER TABLE exhibit_media ADD COLUMN rank INTEGER NOT NULL DEFAULT 0');
    if(db.prepare('INSERT OR IGNORE INTO museo_migrations VALUES (?)').run('accounts-v1').changes){
      db.exec(`ALTER TABLE works ADD COLUMN owner TEXT NOT NULL DEFAULT '';
        CREATE INDEX works_owner ON works(owner);
        CREATE TABLE work_overrides_v2 (owner TEXT NOT NULL, id TEXT NOT NULL, metadata TEXT NOT NULL, PRIMARY KEY(owner,id));
        INSERT INTO work_overrides_v2 SELECT '',id,metadata FROM work_overrides;
        DROP TABLE work_overrides;
        ALTER TABLE work_overrides_v2 RENAME TO work_overrides;`);
    }
    // Until somebody signs up, the museum that ships is the one waiting for them.
    if(!db.prepare('SELECT 1 FROM users LIMIT 1').get())
      db.prepare('INSERT OR IGNORE INTO exhibitions VALUES (?,0,?)').run(unclaimedLayout,JSON.stringify(initialLayout));
    const previous=db.prepare('SELECT 1 FROM museo_migrations WHERE id=?').get('reference-galleries-v1');
    const first=db.prepare('INSERT OR IGNORE INTO museo_migrations VALUES (?)').run('gallery-templates-v2');
    if(first.changes){
      for(const row of db.prepare('SELECT id,layout FROM exhibitions').all()){
        const raw=JSON.parse(String(row.layout));
        const upgraded=migrateTemplateRooms(raw,!!previous);
        if(JSON.stringify(raw)!==JSON.stringify(upgraded))
          db.prepare('UPDATE exhibitions SET layout=?, revision=revision+1 WHERE id=?')
            .run(JSON.stringify(upgraded),row.id);
      }
    }
    // Upgrade the old bare-plot starting point once. Preserve authored rooms
    // and never reconstruct walls that a curator deliberately deletes later.
    if(db.prepare('INSERT OR IGNORE INTO museo_migrations VALUES (?)').run('studio-indoor-start-v1').changes){
      for(const row of db.prepare('SELECT id,layout FROM exhibitions').all()){
        const layout=JSON.parse(String(row.layout)) as Layout;
        let changed=false;
        for(const room of layout.rooms??[]){
          const plan=room.blueprint;
          if(!validPlan(plan)||plan.walls.length||plan.floors.some(f=>f.ceiling!==undefined))continue;
          const enclosed=enclose(plan,baseOutline,()=>crypto.randomUUID());
          if(enclosed){room.blueprint=enclosed;changed=true;}
        }
        if(changed)db.prepare('UPDATE exhibitions SET layout=?,revision=revision+1 WHERE id=?').run(JSON.stringify(layout),row.id);
      }
    }
    // One scene editor for every room: a template room becomes a blueprint
    // room whose template objects are its starting furniture. Its display
    // positions keep their keys, so nothing hung in it moves.
    if(db.prepare('INSERT OR IGNORE INTO museo_migrations VALUES (?)').run('unified-rooms-v1').changes){
      for(const row of db.prepare('SELECT id,layout FROM exhibitions').all()){
        const layout=JSON.parse(String(row.layout)) as Layout;
        let changed=false;
        for(const room of layout.rooms??[]){
          if(room.blueprint||room.placeholder)continue;
          room.template=room.template??(isGalleryTemplate(room.id)?room.id:'paintings');
          room.blueprint=presetPlan(room.template);
          changed=true;
        }
        if(changed)db.prepare('UPDATE exhibitions SET layout=?,revision=revision+1 WHERE id=?').run(JSON.stringify(layout),row.id);
      }
    }
    db.exec('COMMIT');
  } catch (error) {
    db.close();
    throw error;
  }
  connection = db;
  return db;
}

/**
 * Hand what was there before accounts to `owner`. Called once, for the first
 * account, inside the transaction that creates it.
 */
export function claimUnowned(owner:Owner){
  const db=database();
  db.prepare("UPDATE works SET owner=? WHERE owner=''").run(owner);
  db.prepare("UPDATE work_overrides SET owner=? WHERE owner=''").run(owner);
  db.prepare('UPDATE exhibitions SET id=? WHERE id=?').run(owner,unclaimedLayout);
}

export function readCatalog(owner:Owner){
  const catalog={...collection};
  for(const row of database().prepare('SELECT metadata FROM work_overrides WHERE owner=?').all(owner)){
    const work=JSON.parse(String(row.metadata)) as Work;
    if(catalog[work.id])catalog[work.id]={...catalog[work.id],...work};
  }
  for(const row of database().prepare('SELECT metadata FROM works WHERE owner=?').all(owner)){
    const work=JSON.parse(String(row.metadata)) as Work;catalog[work.id]=work;
  }
  for(const work of Object.values(catalog))if(work.media){catalog[work.id]={...work};delete catalog[work.id].media;}
  for(const row of database().prepare('SELECT id,work,kind,name,model_source FROM exhibit_media WHERE owner=? ORDER BY rank,rowid').all(owner)){
    const work=catalog[String(row.work)];
    if(work)catalog[work.id]={...work,media:[...(work.media??[]),{id:String(row.id),kind:row.kind as NonNullable<Work['media']>[number]['kind'],name:String(row.name),...(row.model_source?{source:String(row.model_source)}:{})}]};
  }
  return catalog;
}
export function readWork(owner:Owner,id:string):Work|null{
  return readCatalog(owner)[id]??null;
}
/**
 * Swap the picture a stored work shows, leaving the visitor's original photo
 * as it is. The record's image URL changes with it (a version mark), since the
 * picture itself is served as immutable.
 */
export function replaceDisplay(owner:Owner,id:string,image:Buffer,patch:Partial<Work>):Work|null{
  const db=database();
  const row=db.prepare('SELECT metadata FROM works WHERE id=? AND owner=?').get(id,owner);
  if(!row)return null;
  const work={...JSON.parse(String(row.metadata)) as Work,...patch,id,image:`/api/works/${id}?v=${Date.now()}`};
  db.prepare('UPDATE works SET image=?,metadata=? WHERE id=? AND owner=?').run(image,JSON.stringify(work),id,owner);
  return work;
}
/**
 * Change the written record of one work. An uploaded work is rewritten in
 * place; a shipped one gets an override row, because its picture is a file
 * in the build and only its words belong to the visitor.
 */
export function updateWork(owner:Owner,id:string,patch:Partial<Work>):Work|null{
  const db=database();
  const row=db.prepare('SELECT metadata FROM works WHERE id=? AND owner=?').get(id,owner);
  if(row){
    const work={...JSON.parse(String(row.metadata)) as Work,...patch,id};
    db.prepare('UPDATE works SET metadata=? WHERE id=? AND owner=?').run(JSON.stringify(work),id,owner);
    return work;
  }
  if(!Object.hasOwn(collection,id))return null;
  const work={...readCatalog(owner)[id],...patch,id};
  db.prepare('INSERT INTO work_overrides (owner,id,metadata) VALUES (?,?,?) ON CONFLICT(owner,id) DO UPDATE SET metadata=excluded.metadata')
    .run(owner,id,JSON.stringify(work));
  return work;
}
/** The stored work, or null when that id is already someone else's. */
export function storeWork(owner:Owner,work:Work,original:Buffer,image:Buffer,mime:string):Work|null{
  const db=database();
  const result=db.prepare('INSERT INTO works (id,metadata,original,image,mime,owner) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
    .run(work.id,JSON.stringify(work),original,image,mime,owner);
  if(result.changes)return work;
  // Retrying a capture after a lost response returns the already saved record.
  const row=db.prepare('SELECT metadata FROM works WHERE id=? AND owner=?').get(work.id,owner);
  return row?JSON.parse(String(row.metadata)) as Work:null;
}
export function readAsset(owner:Owner,id:string,original:boolean){
  return database().prepare(original
    ?'SELECT original AS bytes,mime FROM works WHERE id=? AND owner=?'
    :"SELECT image AS bytes,'image/webp' AS mime FROM works WHERE id=? AND owner=?").get(id,owner);
}
export function readExhibition(owner:Owner): Snapshot {
  const db=database();
  // A new account starts from the museum the build ships with.
  db.prepare('INSERT OR IGNORE INTO exhibitions VALUES (?,0,?)').run(owner,JSON.stringify(initialLayout));
  const row = db.prepare('SELECT revision,layout FROM exhibitions WHERE id=?').get(owner)!;
  const catalog=readCatalog(owner);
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
export function saveExhibition(owner:Owner,revision: number, layout: Layout): Snapshot | null {
  const result = database().prepare('UPDATE exhibitions SET revision=revision+1, layout=? WHERE id=? AND revision=?')
    .run(JSON.stringify(layout),owner,revision);
  return result.changes === 1 ? {revision:revision+1,layout,collection:readCatalog(owner)} : null;
}
