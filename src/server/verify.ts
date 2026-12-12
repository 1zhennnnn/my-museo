// CHECKING WHAT THE AI SAID. A vision model will name a painting it does not
// know with the same confidence as one it does: it invented a coffin's name,
// gave a Kyōsai to Eisen, called a Velázquez a van Dyck. Asking another model
// would only trade one guess for another. So the answer is checked against a
// record that exists: Wikidata, the open catalogue that museums themselves
// feed. Free, no key, no quota worth the name.
//
// The check looks for the artist first, then for a work of theirs with that
// title. It reports one of:
//   confirmed         — the work exists; its catalogue title, date and museum come back
//   ambiguous         — the artist has several works of that title (a series)
//   title-unverified  — the artist exists, but no work of theirs has that title
//   unverified        — neither the work nor the artist could be found
//   skipped           — nothing to check (no title), or Wikidata did not answer
// It never fails a recognition: a check that cannot run says so and steps aside.
import type {Recognition} from './ai';

export interface Check{
  status:'confirmed'|'ambiguous'|'title-unverified'|'unverified'|'skipped';
  /** One line for the visitor, in zh-TW. */
  note:string;
  qid?:string; url?:string;
  /** The holding museum's own picture of the work, to set beside the photo. */
  image?:string;
  /**
   * The same picture at a size worth hanging, when the visitor may show it in
   * place of their photo: only on a confirmed check, and only from the Met's
   * open access (CC0) or Wikimedia Commons (free licences). /api/works fetches
   * it and works out the credit line itself.
   */
  full?:string;
  /** From the catalogue, when confirmed. */
  title?:string; english?:string; date?:string; museum?:string;
  artist?:string;
  /** How many works of the artist carry that title, when ambiguous. */
  matches?:number;
}

// Wikimedia asks automated clients for a descriptive User-Agent. Generic on
// purpose: nothing here names the person or the project.
const headers={'User-Agent':'artwork-record-checker/1.0 (non-commercial study project)','Accept':'application/json'};
const SPARQL='https://query.wikidata.org/sparql';
const LANGS=['en','fr','de','it','es','nl','ja','zh','zh-tw','zh-hant','zh-hk'];

/**
 * Wikidata asks clients to go gently: anonymous search on its action API now
 * answers 429 within a handful of calls, so every lookup here goes through the
 * query service, one request at a time across all photos being checked, and a
 * 429 is waited out as it asks (Retry-After) rather than treated as failure.
 */
let wikiLine:Promise<unknown>=Promise.resolve();
function json<T>(url:string,timeout=20_000):Promise<T>{
  const turn=wikiLine.then(async()=>{
    for(let attempt=0;attempt<3;attempt++){
      const r=await fetch(url,{headers:{...headers,Accept:'application/sparql-results+json'},signal:AbortSignal.timeout(timeout)});
      if(r.ok)return r.json() as Promise<T>;
      if(r.status!==429&&r.status<500)throw new Error('wikidata '+r.status);
      const wait=Math.min(20,Number(r.headers.get('retry-after'))||2*(attempt+1));
      await new Promise(done=>setTimeout(done,wait*1000));
    }
    throw new Error('wikidata busy');
  });
  wikiLine=turn.catch(()=>{});
  return turn;
}
async function sparql(query:string){
  type Row=Record<string,{value:string}>;
  const d=await json<{results:{bindings:Row[]}}>(`${SPARQL}?${new URLSearchParams({query,format:'json'})}`);
  return d.results.bindings;
}
const qid=(uri:string)=>uri.split('/').pop()!;

// ------------------------------------------------------------------ matching

/** Lower case, no accents, no punctuation or spaces, no leading article. */
export function normal(s:string){
  return s.normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase()
    .replace(/^(the|a|an|la|le|les|l'|il|lo|el|los|las|der|die|das|de|het)\s+/,'')
    .replace(/[\s\p{P}\p{S}]/gu,'');
}
function bigrams(s:string){const out=new Map<string,number>();for(let i=0;i<s.length-1;i++){const b=s.slice(i,i+2);out.set(b,(out.get(b)??0)+1);}return out;}
/** How alike two titles are, 0–1. Equal is 1; one inside the other, .9; else shared letter pairs. */
export function likeness(a:string,b:string){
  const x=normal(a), y=normal(b);
  if(!x||!y)return 0;
  if(x===y)return 1;
  if(Math.min(x.length,y.length)>=4&&(x.includes(y)||y.includes(x)))return .9;
  const p=bigrams(x), q=bigrams(y);let both=0;
  for(const [k,n] of p)both+=Math.min(n,q.get(k)??0);
  const total=Math.max(1,x.length-1+y.length-1);
  return 2*both/total;
}
const MATCH=.78;

/** Words that say what kind of picture it is, not which one. */
const GENERIC=new Set(['portrait','painting','landscape','untitled','study','studies','figure','figures','woman','women','young',
  'number','composition','scene','still','after','before','with','from','three','girl','boy','lady','head','bust','statue',
  'statuette','vase','bowl','plate','panel','fragment','retrato','portrait','tableau','peinture','bildnis','ritratto','paysage']);
/** The words of a title that could only belong to a few works: names, places, rare nouns. */
function telling(title:string){
  return title.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[^\p{L}\p{N}]+/u)
    .filter(w=>w.length>=6&&!GENERIC.has(w));
}
/**
 * The same work under another spelling: "The Jester Calabacillas" is the
 * catalogue's "Portrait of the Jester Calabazas" and Spanish "El bufón
 * Calabacillas". When a telling word of ours appears in a label, that label
 * is a candidate — as strong as a near match, not as an exact one.
 */
export function shares(title:string,label:string,rare?:Set<string>){
  const words=new Set(telling(label));
  return telling(title).some(w=>words.has(w)&&(!rare||rare.has(w)))?MATCH+.02:0;
}

/**
 * Which of a list of catalogue records the AI's answer names, if any: the
 * title alike, and where both sides name an artist, the same family name.
 * Returns the index, or -1. Picking from a list is still a claim, so the
 * caller compares the pictures before believing it.
 */
export function findListed(r:{title?:string;original_title?:string;artist?:string;artist_original?:string},
  records:{title:string;artist:string}[]):number{
  const titles=[r.original_title,r.title].map(t=>t?.trim()).filter((t):t is string=>!!t);
  const said=normal([r.artist_original,r.artist].filter(Boolean).join(' '));
  let best=-1, score=0;
  records.forEach((rec,i)=>{
    const s=Math.max(0,...titles.map(t=>likeness(rec.title,t)));
    if(s<MATCH||s<=score)return;
    const family=normal(rec.artist.split(/[,(]/)[0].trim().split(/\s+/).pop()??'');
    if(rec.artist&&said&&family&&!said.includes(family))return;
    best=i;score=s;
  });
  return best;
}

// ------------------------------------------------------------------- lookups

interface Found{id:string;label:string;score:number}

/** A name that only says nobody knows who made it. */
const NOBODY=/^(未知|不詳|佚名|無名|匿名|不明)|未知名|unknown|anonymous|unidentified|workshop of|工匠$|作坊/i;

/** Entity search, run inside the query service; `filter` narrows the hits. */
async function search(text:string,language:string,filter:string,limit=10,extra='',tail='ORDER BY ?num'){
  const esc=text.replace(/["\\]/g,' ');
  const counting=tail.startsWith('GROUP BY');
  return sparql(`SELECT ?item ?itemLabel ${counting?'(COUNT(DISTINCT ?w) AS ?n)':'?num'} WHERE {
    SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch";
      mwapi:search "${esc}"; mwapi:language "${language}"; mwapi:limit "${limit}".
      ?item wikibase:apiOutputItem mwapi:item. ?num wikibase:apiOrdinal true. }
    ${filter} ${extra}
    SERVICE wikibase:label { bd:serviceParam wikibase:language "zh-tw,zh-hant,zh-hk,${language},en". } } ${tail}`);
}

/**
 * The artist as a person on Wikidata, searched by each name we have. A name
 * is shared by many people (there are six Diego Velázquezes), so of the people
 * found, the one with the most works to their name is taken.
 */
async function findArtist(names:string[]):Promise<Found|null>{
  for(const name of names.filter(n=>!NOBODY.test(n))){
    // Translations write the dot in a name three ways; Wikidata uses "·".
    const text=name.replace(/[．・‧•]/g,'·');
    for(const language of /[\u3400-\u9fff]/.test(text)?['zh','ja']:['en']){
      const rows=await search(text,language,'?item wdt:P31 wd:Q5 .',8,
        'OPTIONAL { ?w wdt:P170 ?item }','GROUP BY ?item ?itemLabel ORDER BY DESC(?n)');
      const best=rows.find(r=>Number(r.n?.value)>0);
      if(best)return {id:qid(best.item.value),label:best.itemLabel?.value??text,score:1};
    }
  }
  return null;
}

/** Works by the artist whose title, in any of several languages, is like ours. */
async function worksTitled(artist:string,titles:string[]):Promise<Found[]>{
  const rows=await sparql(`SELECT ?w (GROUP_CONCAT(DISTINCT ?l;separator="|") AS ?labels) WHERE {
    ?w wdt:P170 wd:${artist} . ?w rdfs:label|skos:altLabel ?l .
    FILTER(LANG(?l) IN (${LANGS.map(l=>`"${l}"`).join(',')})) } GROUP BY ?w LIMIT 8000`);
  // A word tells only if it is rare among this artist's own titles: "Calabacillas"
  // names one painting, "jester" five of Velázquez's.
  const works=rows.map(row=>row.labels.value.split('|'));
  const rare=new Set<string>();
  for(const w of new Set(titles.flatMap(telling))){
    const n=works.filter(labels=>labels.some(l=>telling(l).includes(w))).length;
    if(n>=1&&n<=2)rare.add(w);
  }
  const found:Found[]=[];
  for(const row of rows){
    const labels=row.labels.value.split('|');
    let score=0, best='';
    for(const l of labels)for(const t of titles){const s=Math.max(likeness(l,t),shares(t,l,rare));if(s>score){score=s;best=l;}}
    if(score>=MATCH)found.push({id:qid(row.w.value),label:best,score});
  }
  return found.sort((a,b)=>b.score-a.score);
}

/** No artist to go by (an anonymous coffin, a dynasty's vase): search the title itself. */
async function worksByTitle(titles:string[]):Promise<Found[]>{
  const found=new Map<string,Found>();
  for(const t of titles){
    const language=/[\u3400-\u9fff]/.test(t)?'zh':'en';
    // Only things museums hold count: an item with a collection (P195) or a maker (P170).
    const rows=await search(t,language,'FILTER EXISTS { { ?item wdt:P195 ?c } UNION { ?item wdt:P170 ?m } }',10);
    for(const r of rows){
      const id=qid(r.item.value), label=r.itemLabel?.value??'';
      const score=Math.max(...titles.map(x=>likeness(label,x)));
      if(score>=.85&&!(found.get(id)?.score??0>=score))found.set(id,{id,label,score});
    }
  }
  return [...found.values()].sort((a,b)=>b.score-a.score);
}

interface Detail{id:string;title?:string;english?:string;date?:string;museum?:string;museumEn?:string;image?:string;full?:string}
/** Catalogue title, year and holding museum for a few works. */
async function details(ids:string[]):Promise<Detail[]>{
  const rows=await sparql(`SELECT ?w ?tw ?en ?inception ?collLabel ?collEn ?img WHERE {
    VALUES ?w { ${ids.slice(0,30).map(i=>'wd:'+i).join(' ')} }
    OPTIONAL { ?w rdfs:label ?tw FILTER(LANG(?tw) IN ("zh-tw","zh-hant","zh-hk")) }
    OPTIONAL { ?w rdfs:label ?en FILTER(LANG(?en)="en") }
    OPTIONAL { ?w wdt:P571 ?inception }
    OPTIONAL { ?w wdt:P18 ?img }
    OPTIONAL { ?w wdt:P195 ?coll . OPTIONAL { ?coll rdfs:label ?collEn FILTER(LANG(?collEn)="en") } }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "zh-tw,zh-hant,zh-hk,en". ?coll rdfs:label ?collLabel. } }`);
  const out=new Map<string,Detail>();
  for(const r of rows){
    const id=qid(r.w.value);
    const d=out.get(id)??{id};
    d.title??=r.tw?.value; d.english??=r.en?.value;
    d.date??=r.inception?.value.match(/^[+-]?(\d{1,4})/)?.[1];
    // A collection label that is still a bare Q-number has no name in these languages.
    if(r.collLabel&&!/^Q\d+$/.test(r.collLabel.value))d.museum??=r.collLabel.value;
    d.museumEn??=r.collEn?.value;
    // Commons serves any size of the picture; the comparison needs no more than this.
    d.image??=r.img&&r.img.value.replace(/^http:/,'https:')+'?width=1024';
    d.full??=r.img&&r.img.value.replace(/^http:/,'https:')+'?width=2048';
    out.set(id,d);
  }
  return ids.map(id=>out.get(id)).filter((d):d is Detail=>!!d);
}

// ---------------------------------------------------------------------- check

export async function verify(r:Recognition,hint:{museum?:string}={}):Promise<Check>{
  const titles=[r.original_title,r.title].map(t=>t?.trim()).filter((t):t is string=>!!t);
  if(!titles.length)return {status:'skipped',note:''};
  try{
    const names=[r.artist_original,r.artist].map(n=>n?.trim()).filter((n):n is string=>!!n);
    const artist=names.length?await findArtist(names):null;
    const found=artist?await worksTitled(artist.id,titles):await worksByTitle(titles);
    if(!found.length){
      return artist
        ?{status:'title-unverified',artist:artist.label,
          note:`Wikidata 找得到作者「${r.artist?.trim()||artist.label}」，但他名下查無這個作品名稱，名稱可能是 AI 猜的。`}
        :{status:'unverified',note:'Wikidata 查無這件作品，作品名稱可能是 AI 猜的，請確認。'};
    }
    // The close matches: the near-exact ones if there are any, else all that
    // passed. More than one of them is a series until a museum says which.
    // More than one candidate is a series until the visitor's museum says which:
    // Velázquez painted Calabazas twice (Prado, Cleveland), Monet the lily pond
    // a hundred times, and a title with no artist to pin it ("Nataraja")
    // belongs to many museums. An exact title match does not settle it — the
    // AI may simply have used the other one's name.
    const top=found.slice(0,30);
    const info=await details(top.map(f=>f.id));
    // Several works with the title (Cézanne painted the mountain dozens of
    // times): the museum, if anyone said one, picks between them.
    // Only the visitor's own word counts here: the museum the AI named is part
    // of the claim being checked, not evidence for it.
    const museumSaid=[hint.museum].map(m=>m?.trim()).filter((m):m is string=>!!m);
    const byMuseum=info.find(d=>museumSaid.some(m=>[d.museum,d.museumEn].some(x=>x&&likeness(x,m)>=.7)));
    const pick=byMuseum??(info.length===1&&top.length===1&&artist?info[0]:undefined);
    const who=r.artist?.trim()||artist?.label;
    if(!pick){
      const n=Math.max(info.length,top.length);
      // One work of that title and no artist to compare: still ambiguous, but its
      // picture is worth showing beside the photo, for the visitor to judge.
      const only=n===1&&info[0]?{qid:info[0].id,url:`https://www.wikidata.org/wiki/${info[0].id}`,
        ...(info[0].image?{image:info[0].image}:{}),...(info[0].full?{full:info[0].full}:{})}:{};
      return {status:'ambiguous',matches:n,artist:artist?.label,...only,
        note:artist?`Wikidata 裡「${who}」有 ${n} 件同名或相近的作品（系列作），請確認是收藏在哪裡的那一件。`
          :n===1?`Wikidata 有一件同名作品${info[0]?.museum??info[0]?.museumEn?`（收藏於 ${info[0].museum??info[0].museumEn}）`:''}，但沒有作者可比對，無法確定就是這件，請確認。`
          :`Wikidata 裡有 ${n} 件同名作品，無法確定是哪一件，請確認收藏館。`};
    }
    return {status:'confirmed',qid:pick.id,url:`https://www.wikidata.org/wiki/${pick.id}`,artist:artist?.label,
      title:pick.title,english:pick.english,date:pick.date,museum:pick.museum??pick.museumEn,
      ...(pick.image?{image:pick.image}:{}),...(pick.full?{full:pick.full}:{}),
      note:`已在 Wikidata 核對（${pick.id}）${pick.museum??pick.museumEn?`，收藏於 ${pick.museum??pick.museumEn}`:''}。`};
  }catch(error){
    if(process.env.MUSEO_DEBUG)console.error('verify',error);
    return {status:'skipped',note:'目前無法連上 Wikidata 核對，請自行確認。'};
  }
}

// ------------------------------------------------------------ met object ids

/**
 * Taiwanese names for a Met object, from the Wikidata item that carries its
 * Met object ID (P3634). The Met's own record is English only.
 */
export async function metNames(metId:number):Promise<{qid?:string;title?:string;artist?:string}>{
  const rows=await sparql(`SELECT ?w ?title ?artist WHERE {
    ?w wdt:P3634 "${Math.trunc(metId)}" .
    OPTIONAL { ?w rdfs:label ?title FILTER(LANG(?title) IN ("zh-tw","zh-hant","zh-hk")) }
    OPTIONAL { ?w wdt:P170 ?a . ?a rdfs:label ?artist FILTER(LANG(?artist) IN ("zh-tw","zh-hant","zh-hk")) }
  } LIMIT 8`);
  const r=rows[0];
  if(!r)return {};
  return {qid:qid(r.w.value),title:rows.find(x=>x.title)?.title.value,artist:rows.find(x=>x.artist)?.artist.value};
}
