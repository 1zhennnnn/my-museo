// THE JOURNAL ON TWO DEVICES. Each device keeps its pages in IndexedDB; the
// account keeps a copy on the server. Opening the journal merges the two:
// for each page the later edit wins, a page deleted anywhere stays deleted
// (the server keeps a marker), and anything this device has that the account
// lacks or holds an older version of is sent up.

export interface SyncedPage<D>{id:string;created:number;updated?:number;revision:number;draft:D|null}
export interface RemotePage<D>{id:string;created:number;updated:number;deleted:boolean;draft:D|null}

const stamp=(p:{updated?:number;created:number})=>p.updated??p.created;

export function mergePages<D>(local:SyncedPage<D>[],remote:RemotePage<D>[]){
  const theirs=new Map(remote.map(r=>[r.id,r]));
  const pages:SyncedPage<D>[]=[], push:string[]=[], take:string[]=[], drop:string[]=[];
  for(const mine of local){
    const r=theirs.get(mine.id);
    if(!r){pages.push(mine);push.push(mine.id);continue;}
    if(r.deleted&&r.updated>=stamp(mine)){drop.push(mine.id);continue;}
    if(r.deleted||stamp(mine)>r.updated){pages.push(mine);push.push(mine.id);continue;}
    if(r.updated>stamp(mine)){pages.push({...mine,created:r.created,updated:r.updated,draft:r.draft});take.push(mine.id);continue;}
    pages.push(mine);
  }
  const known=new Set(local.map(p=>p.id));
  for(const r of remote)if(!known.has(r.id)&&!r.deleted){
    pages.push({id:r.id,created:r.created,updated:r.updated,revision:0,draft:r.draft});take.push(r.id);
  }
  pages.sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));
  return {pages,push,take,drop};
}
