// Ways to sort a growing collection into piles a visitor can scan: where they
// saw it, flat or in the round, who made it, or the movement it belongs to.
// Used by the catalogue and by the journal's photo picker, so both find a
// work the same way once there are dozens of them.
import {UNFILED,categories,isFlat,type Work} from './collection.ts';

export type GroupBy='place'|'kind'|'artist'|'movement';
export const groupLabels:Record<GroupBy,string>={place:'博物館與展覽',kind:'平面／立體',artist:'作者',movement:'流派'};
export interface WorkGroup{key:string;title:string;subtitle?:string;works:Work[]}

const clean=(s?:string)=>(s??'').trim();
/** Every word typed must appear in the title, artist, movement, museum or exhibition. */
export function matches(w:Work,query:string){
  const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(!words.length)return true;
  const hay=[w.title,w.english,w.artist,w.movement,w.museum,w.exhibition,w.date].map(clean).join(' ').toLowerCase();
  return words.every(word=>hay.includes(word));
}

// 文森・梵谷 and 文森．梵谷 are one painter: names typed with different dots
// or spaces go in the same pile, shown the way they were first written.
const same=(s:string)=>s.replace(/[・．·•.‧\s]/g,'').toLowerCase();
function piles(works:Work[],name:(w:Work)=>string,rest:string):WorkGroup[]{
  const map=new Map<string,{title:string;works:Work[]}>();
  for(const w of works){
    const title=name(w)||rest,k=same(title);
    const pile=map.get(k);if(pile)pile.works.push(w);else map.set(k,{title,works:[w]});
  }
  // The biggest piles first; the catch-all pile always last.
  return [...map.values()].sort((x,y)=>Number(x.title===rest)-Number(y.title===rest)||y.works.length-x.works.length||x.title.localeCompare(y.title,'zh-Hant'))
    .map(p=>({key:p.title,...p}));
}

export function groupWorks(works:Work[],by:GroupBy):WorkGroup[]{
  if(by==='place')return categories(Object.fromEntries(works.map(w=>[w.id,w])))
    .map(c=>({key:c.key,title:c.museum,subtitle:c.exhibition??undefined,works:c.works}));
  if(by==='kind')return piles(works,w=>isFlat(w)?'平面作品':'立體作品','');
  if(by==='artist')return piles(works,w=>clean(w.artist),'作者不詳');
  return piles(works,w=>clean(w.movement),UNFILED);
}
