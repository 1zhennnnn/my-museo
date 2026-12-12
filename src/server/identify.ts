// ONE PHOTO IN, ONE FINISHED RECORD OUT. Everything between happens here, on
// the server, and the visitor sees only the result and how sure it is:
//
//  1. Picture search of the Met's collection. A sure match is the answer.
//  2. Otherwise the AI reads the photo, with the search's best hits named as
//     leads: a corner or an angle it cannot place from memory, it can often
//     recognise among five.
//  3. A record that exists is not yet the work in the photo — a wrong guess is
//     usually a real work. So before anything is called checked, the photo is
//     set beside the catalogue's own picture and the AI is asked whether they
//     are the same object (a picture search cannot tell: to it every armour
//     looks like every other armour).
//
// Measured before this (30 photos, 2026-12-07): 2 of 4 wrong answers were
// still marked checked — the armour, and a "Buddha Triad" matched to another
// museum's. "Checked" now needs both a catalogue record and a picture that
// agrees with the photo; anything less asks the visitor to confirm.
import {recognize,sameWork,type Recognition,type Candidate} from './ai';
import {matchMet,metFinding,metLeads,type MetRecord} from './metMatch.ts';
import {verify,findListed,type Check} from './verify.ts';

const headers={'User-Agent':'artwork-record-checker/1.0 (non-commercial study project)'};
async function picture(url:string):Promise<Buffer|null>{
  try{
    const r=await fetch(url,{headers,signal:AbortSignal.timeout(20_000)});
    return r.ok?Buffer.from(await r.arrayBuffer()):null;
  }catch{return null;}
}
/** Whether the photo shows the work in the catalogue picture at `url`; null when that cannot be told. */
async function shows(photo:Buffer,url:string|undefined,label:string){
  const reference=url?await picture(url):null;
  return reference?sameWork(photo,reference,label):null;
}
const lead=(m:MetRecord):Candidate=>({title:m.title,artist:m.artist,date:m.date,medium:m.medium,culture:m.culture,museum:'the Metropolitan Museum of Art'});
const named=(title:string,artist?:string)=>`"${title}"${artist?` by ${artist}`:''}`;

const doubtful=(artist?:string):Check=>({status:'title-unverified',...(artist?{artist}:{}),note:'這個作品名稱無法證實，可能是 AI 猜的，請確認。'});
const unchecked:Check={status:'skipped',note:'目前無法核對這件作品，請自行確認。'};

/** What an account without paid AI gets when the free picture search is not sure: an honest blank to fill in. */
const unaided:Recognition={recognized:false,confidence:'low',title:'',original_title:'',artist:'',artist_original:'',date:'',
  medium:'',movement:'',signature:'',museum:'',kind:'flat',introduction:'',
  evidence:'本機比對沒有在大都會館藏裡找到這件作品；這個帳號不使用付費 AI 辨識，請自行填寫名稱。'};

export async function identify(photo:Buffer,hint:{place?:string;museum?:string}={},{paid=true}:{paid?:boolean}={}):Promise<{result:Recognition;check?:Check}>{
  const match=await matchMet(photo,5).catch(error=>{if(process.env.MUSEO_DEBUG)console.error('met',error);return null;});
  if(match?.sure){
    const found=await metFinding(match.sure);
    if(found)return found;
  }
  if(!paid)return {result:unaided};
  // MUSEO_MET_LEADS=off asks the AI without the search's leads (for measuring what they add).
  const leads=match&&process.env.MUSEO_MET_LEADS!=='off'?await metLeads(match.hits):[];
  const r=await recognize(photo,{...hint,candidates:leads.map(lead)});
  if(!r.title&&!r.original_title)return {result:r};

  // The AI chose one of the search's leads: the Met's record, if the pictures agree.
  const listed=leads[findListed(r,leads)];
  if(listed){
    const same=await shows(photo,listed.image,named(listed.title,listed.artist));
    if(same){
      const found=await metFinding(listed.id,r);
      if(found)return found;
    }
    return {result:r,check:same===false?doubtful(listed.artist||undefined):unchecked};
  }

  const check=await verify(r,{museum:hint.museum});
  if(check.status!=='confirmed')return {result:r,check};
  const same=await shows(photo,check.image,named(check.english||check.title||r.original_title||r.title,check.artist||r.artist_original));
  if(same===false)return {result:r,check:doubtful(check.artist)};
  if(same===null)return {result:r,check:unchecked};
  // Checked: the catalogue's names and museum fill the draft, as the page did
  // when it ran the check itself. The AI's own date stays unless it had none.
  return {check,result:{...r,
    ...(check.title?{title:check.title}:{}),...(check.english?{original_title:check.english}:{}),
    ...(check.museum?{museum:check.museum}:{}),date:r.date||check.date||''}};
}
