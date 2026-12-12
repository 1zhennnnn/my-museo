// The journal's pages as the account keeps them (see src/museum/journalSync.ts
// for how a device merges them with its own). The later edit wins.
import {database,type Owner} from './exhibition.ts';

export interface StoredPage{id:string;created:number;updated:number;deleted:boolean;draft:unknown}
/** Largest page accepted: a page with a few of the visitor's own photos in it. */
export const PAGE_LIMIT=24*1024*1024;
export const pageId=(id:unknown):id is string=>typeof id==='string'&&/^[0-9a-f]{32}$/.test(id);
const stamp=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0&&n<Date.now()+86_400_000;

/** A draft as the journal writes it: a few short strings and the canvas as JSON text, or nothing yet. */
export function validDraft(d:unknown){
  if(d===null)return true;
  if(!d||typeof d!=='object')return false;
  const x=d as Record<string,unknown>;
  return typeof x.scene==='string'&&['workId','place','date'].every(k=>typeof x[k]==='string'&&String(x[k]).length<=200)&&
    (x.format===undefined||x.format==='journal'||x.format==='kraft');
}

export function readJournal(owner:Owner):StoredPage[]{
  return database().prepare('SELECT id,created,updated,deleted,draft FROM journal_pages WHERE owner=? ORDER BY created,id').all(owner)
    .map(r=>({id:String(r.id),created:Number(r.created),updated:Number(r.updated),deleted:Boolean(r.deleted),draft:r.draft?JSON.parse(String(r.draft)):null}));
}

/** Store one page unless the account already holds a later edit of it. Returns what is kept. */
export function writePage(owner:Owner,page:{id:string;created:number;updated:number;draft:unknown}):StoredPage|null{
  if(!pageId(page.id)||!stamp(page.created)||!stamp(page.updated)||!validDraft(page.draft))return null;
  const db=database();
  db.exec('BEGIN IMMEDIATE');
  try{
    const held=db.prepare('SELECT updated FROM journal_pages WHERE owner=? AND id=?').get(owner,page.id);
    if(!held||Number(held.updated)<=page.updated)
      db.prepare(`INSERT INTO journal_pages(owner,id,created,updated,deleted,draft) VALUES(?,?,?,?,0,?)
        ON CONFLICT(owner,id) DO UPDATE SET created=excluded.created,updated=excluded.updated,deleted=0,draft=excluded.draft`)
        .run(owner,page.id,page.created,page.updated,page.draft===null?null:JSON.stringify(page.draft));
    db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
  return readJournal(owner).find(p=>p.id===page.id)??null;
}

/** Mark a page deleted (it stays as a marker so other devices drop it too). */
export function removePage(owner:Owner,id:string,updated:number){
  if(!pageId(id)||!stamp(updated))return false;
  database().prepare(`INSERT INTO journal_pages(owner,id,created,updated,deleted,draft) VALUES(?,?,?,?,1,NULL)
    ON CONFLICT(owner,id) DO UPDATE SET updated=max(updated,excluded.updated),deleted=1,draft=NULL`).run(owner,id,updated,updated);
  return true;
}
