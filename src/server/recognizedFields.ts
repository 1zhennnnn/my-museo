// What a recognition writes into a work's record. Pure, so it is tested directly.
import type {Recognition} from './ai';
import type {Check} from './verify.ts';
import type {Work} from '../museum/collection.ts';

const cut=(v:string|undefined,max:number)=>(v??'').trim().slice(0,max)||undefined;

/** The written fields a recognition fills in, or null when it named nothing. */
export function recognizedFields(r:Recognition,check?:Check):Partial<Work>|null{
  const title=cut(r.title||r.original_title,160);
  if(!title)return null;
  const english=cut(r.original_title,200);
  const source=check?.url&&/^https:\/\/(www\.metmuseum\.org|www\.wikidata\.org)\/[\w/.%?=&-]*$/.test(check.url)?check.url:undefined;
  const fields:Partial<Work>={title,
    ...(english&&english!==title?{english}:{}),
    ...(cut(r.artist||r.artist_original,120)?{artist:cut(r.artist||r.artist_original,120)}:{}),
    ...(cut(r.date,60)?{date:cut(r.date,60)}:{}),
    ...(cut(r.medium,120)?{medium:cut(r.medium,120)}:{}),
    ...(cut(r.movement,60)?{movement:cut(r.movement,60)}:{}),
    ...(cut(r.museum,120)?{museum:cut(r.museum,120)}:{}),
    ...(source?{source}:{})};
  return fields;
}
