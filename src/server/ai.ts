// THE AI. Three things a visitor needs from it, all server-side so the key
// never reaches a browser:
//
//   recognize  — a photo taken in a museum, turned into a draft record
//   introduce  — an introduction written for a work that has none
//   ask        — a short answer to a question about one work
//
// Two backends, chosen by which key is configured: Groq (GROQ_API_KEY,
// a vision-capable open model) or Claude (ANTHROPIC_API_KEY / an `ant` login).
// Groq wins when both are set, since that is the one this deployment was
// given; MUSEO_AI_PROVIDER forces either.
//
// Nothing here pretends. With no key the routes say so and the pages fall back
// to what they can honestly do; when the model cannot identify a work it says
// that, and the fields stay empty for the visitor to fill rather than being
// filled with a confident guess.
import Anthropic from '@anthropic-ai/sdk';
import {betaZodOutputFormat} from '@anthropic-ai/sdk/helpers/beta/zod';
import {z} from 'zod';
import sharp from 'sharp';
import {appendFile,mkdir} from 'node:fs/promises';
import {existsSync,readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import type {Work} from '@/museum/collection';
import {readAsset} from './exhibition';

type Provider='gemini'|'openrouter'|'groq'|'anthropic';
const groqModel=process.env.GROQ_MODEL||'qwen/qwen3.8-27b';
// Gemini's free tier allows 20 requests a day PER MODEL (and none at all for
// the Pro models). So it is a ladder: the best Flash model first, and when its
// day is spent, the next — each answer says which one gave it. GEMINI_MODELS
// overrides the ladder (comma-separated), GEMINI_MODEL pins a single model.
const geminiModels=(process.env.GEMINI_MODEL||process.env.GEMINI_MODELS||
  'gemini-3.8-flash,gemini-3.7-flash,gemini-3.6-flash,gemini-3-flash-preview,gemini-3.5-flash-lite')
  .split(',').map(m=>m.trim()).filter(Boolean);
const geminiModel=geminiModels[0];
// Models to try first for light calls (the yes/no picture comparison), e.g.
// GEMINI_LIGHT_MODELS=gemini-3.5-flash-lite. Off by default: measured
// 2026-12-08, Flash-Lite saved US$0.0002 a comparison (the two pictures,
// billed as input, are most of it) while thinking 400 tokens, and it judged
// a correctly named photo ("William", read off the label) not the same work.
const geminiLight=(process.env.GEMINI_LIGHT_MODELS||'').split(',').map(m=>m.trim()).filter(Boolean);
// Thinking is billed as output, and naming a work or picking an exhibition's
// pieces needs little of it: "low" is accepted by every model on the ladder
// ("minimal" is not). On 3.8 Flash it cut a recognition's thinking to 0
// tokens: about US$0.0027 a photo, 2,150 tokens in and 290 out.
const geminiThinking=process.env.MUSEO_GEMINI_THINKING||'low';
// US$ per million tokens, input and output (thinking counts as output), from
// ai.google.dev/gemini-api/docs/pricing on 2026-12-08. 3.8 and 3.6 Flash are
// at an introductory rate that doubles on 2027-01-01; 3.7 Flash is not listed
// and is counted as 3.8.
const geminiPrice:[RegExp,number,number][]=[
  [/3\.[678]-flash(?!-lite)/,0.75,3.75],[/3-flash/,0.5,3],[/flash-lite/,0.3,2.5],[/pro/,2,12],[/./,0.75,3.75]];
// OpenRouter's free vision models (ids ending ":free"). The free tier is 50
// requests a day across all of them — 1,000 once the account has bought $10 of
// credit — so like Gemini it is a ladder, each model closed when it says no.
// Measured 2026-12-05 on six known works: Gemma 4 31B named the right artist
// most often; Nemotron 3.5 Super VL declined five of six, so it is left out.
const openrouterModels=(process.env.OPENROUTER_MODELS||
  'google/gemma-4-31b-it:free,google/gemma-4-26b-a4b-it:free')
  .split(',').map(m=>m.trim()).filter(Boolean);
const openrouterClosed=new Map<string,number>();
/** When each Gemini model may be asked again, after it said its day was spent. */
const geminiClosed=new Map<string,number>();
const claudeModel=process.env.MUSEO_AI_MODEL||'claude-opus-5-5';

function hasClaude(){
  return Boolean(process.env.ANTHROPIC_API_KEY||process.env.ANTHROPIC_AUTH_TOKEN||
    process.env.ANTHROPIC_PROFILE||existsSync(join(homedir(),'.config','anthropic')));
}
/** Which backend to use, or null when there is no key for either. */
function provider():Provider|null{
  if(process.env.MUSEO_AI==='off')return null;
  const forced=process.env.MUSEO_AI_PROVIDER;
  if(forced==='gemini')return process.env.GEMINI_API_KEY?'gemini':null;
  if(forced==='openrouter')return process.env.OPENROUTER_API_KEY?'openrouter':null;
  if(forced==='groq')return process.env.GROQ_API_KEY?'groq':null;
  if(forced==='anthropic')return hasClaude()?'anthropic':null;
  // Gemini first: a far larger model than the open one on Groq, and it knows
  // many more individual works.
  if(process.env.GEMINI_API_KEY)return 'gemini';
  if(process.env.OPENROUTER_API_KEY)return 'openrouter';
  if(process.env.GROQ_API_KEY)return 'groq';
  return hasClaude()?'anthropic':null;
}
export function aiConfigured(){return provider()!==null;}
export function aiModel(){
  const open=backends();
  if(open.length>1)return open.map(b=>b==='gemini'?`Gemini · ${geminiModel}`:b==='openrouter'?`OpenRouter · ${openrouterModels[0]}`:`Groq · ${groqModel}`).join(' + ');
  const p=provider();
  return p==='gemini'?`Gemini · ${geminiModel}`:p==='openrouter'?`OpenRouter · ${openrouterModels[0]}`:p==='groq'?`Groq · ${groqModel}`:p==='anthropic'?`Claude · ${claudeModel}`:null;
}

export type AiFailure='unconfigured'|'auth'|'busy'|'refused'|'unreadable'|'failed';
export class AiError extends Error{
  constructor(public code:AiFailure,message:string){super(message);}
  get status(){return ({unconfigured:503,auth:503,busy:429,refused:422,unreadable:400,failed:502} as const)[this.code];}
}
const unconfigured=()=>new AiError('unconfigured','尚未設定 AI 服務金鑰，AI 辨識與介紹目前無法使用。');

// ------------------------------------------------------------------ pictures

interface Picture{base64:string;mime:'image/jpeg'}
/**
 * A picture the model can read: upright, at most 1568 px on its long side
 * (larger buys nothing and costs tokens), re-encoded as JPEG whatever it
 * arrived as.
 */
async function prepare(bytes:Buffer,longest?:number):Promise<Picture>{
  // Groq's free tier allows 8,000 tokens a minute and an open vision model
  // pays per pixel, so it gets a smaller picture: 1024 px still shows a
  // painting and its wall label, at well under half the tokens.
  // The picture is made before the dispatcher picks a backend, so when Groq
  // may take it, it is Groq-sized; Gemini reads a painting and its label as
  // well at 1024 px.
  const side=longest??(provider()!=='anthropic'&&backends().includes('groq')?1024:1568);
  try{
    const jpeg=await sharp(bytes,{limitInputPixels:64000000}).rotate()
      .resize({width:side,height:side,fit:'inside',withoutEnlargement:true})
      .jpeg({quality:85}).toBuffer();
    return {base64:jpeg.toString('base64'),mime:'image/jpeg'};
  }catch{throw new AiError('unreadable','無法讀取這張照片，請確認是 JPEG、PNG 或 WebP。');}
}

/** The picture of a work already in `owner`'s collection, wherever it is kept. */
export function pictureOf(owner:string,work:Work):Buffer|null{
  if(!work.image)return null;
  // A version mark (?v=…) follows a picture swapped for the museum's own.
  const stored=work.image.match(/^\/api\/works\/([\w-]+)(?:\?v=\d+)?$/);
  if(stored){
    const row=readAsset(owner,stored[1],false);
    return row?Buffer.from(row.bytes as Uint8Array):null;
  }
  if(work.image.startsWith('/')&&!work.image.includes('..')){
    const file=join(process.cwd(),'public',work.image);
    return existsSync(file)?readFileSync(file):null;
  }
  return null;
}

// ------------------------------------------------------------------- prompts

const VOICE=`You write for My Museo, a personal digital museum: visitors photograph artworks they saw in real museums, and the site turns those photos into their own collection.

Always write in Traditional Chinese as used in Taiwan (zh-TW). For titles and artists use the names commonly used in Taiwan (e.g. 文森．梵谷《星夜》). Never use Simplified Chinese, and do not mix English words into Chinese sentences.

Write introductions in the voice of a good museum wall label: two to four sentences, roughly 120 to 200 characters, about what the work shows, how it was made or its context, and why it is worth a second look. No markdown, no headings, no bullet points, no emoji, no exclamation marks.

Never present a guess as a fact. If you are not sure who made something or when, say less rather than inventing it.`;

const RecognitionSchema=z.object({
  recognized:z.boolean().describe('True only when you can name the specific artwork with reasonable confidence.'),
  confidence:z.enum(['high','medium','low']),
  title:z.string().describe('Title as commonly used in Taiwan; empty string if not recognized.'),
  original_title:z.string().describe('Title in its original language or English; empty string if not recognized.'),
  artist:z.string().describe('Artist name as commonly used in Taiwan; empty string if unknown.'),
  artist_original:z.string().describe('The same artist in the Latin-script form museums catalogue them under (e.g. "Paul Cézanne", "Katsushika Hokusai"); empty string if unknown.'),
  date:z.string().describe('Date as commonly cited, e.g. "1889" or "約 1665"; empty string if unknown.'),
  medium:z.string().describe('e.g. 油彩、畫布; empty string if you cannot tell.'),
  movement:z.string().describe('The art movement or school in zh-TW as commonly used in Taiwan, e.g. 印象派、後印象派、浮世繪、文藝復興; only when the work itself or a label makes it clear; empty string otherwise.'),
  signature:z.string().describe('What a signature, monogram, seal or inscription visible in this photo reads, transcribed as written (e.g. "Claude Monet 1906"); empty string if none is visible.'),
  museum:z.string().describe('The institution that holds this specific work, only if known or shown on a label; empty string otherwise.'),
  kind:z.enum(['flat','sculpture']).describe('flat for paintings, prints, drawings and photographs; sculpture for three-dimensional objects.'),
  // The paid recognition only names the work; a free model writes the
  // introduction afterwards (introduce), so this stays empty and costs nothing.
  introduction:z.string().describe('Always an empty string: the introduction is written separately.'),
  evidence:z.string().describe('One short sentence in zh-TW on what your answer actually rests on. Mention a wall label only if one is visible in this photo.'),
});
/** `by` names the model that answered, so the page can say which one it was. */
export type Recognition=z.infer<typeof RecognitionSchema>&{by?:string};

/** A work a picture search found to look like the photo: a lead, not an answer. */
export interface Candidate{title:string;artist:string;date:string;medium:string;culture:string;museum:string}
export interface RecognitionHint{place?:string;museum?:string;candidates?:Candidate[]}

function recognitionTask(hint:RecognitionHint){
  const context=[hint.museum&&`The visitor says they were at: ${hint.museum}.`,
    hint.place&&`The visitor says the place was: ${hint.place}.`].filter(Boolean).join(' ');
  // A visitor's photo is often a corner, an angle or a reflection the model
  // cannot place on its own, while a picture search of a museum's collection
  // usually has the right work somewhere in its first few hits. Named here, the
  // model only has to recognise one of them rather than recall it from nothing;
  // whatever it picks is compared with the catalogue picture afterwards.
  const leads=hint.candidates?.length?`

A picture search of ${hint.candidates[0].museum}'s collection found these works that look like the photo. The photo may show one of them, or none of them — a search always finds something:
${hint.candidates.map((c,i)=>`${i+1}. ${[c.title,c.artist||c.culture,c.date,c.medium].filter(Boolean).join(' — ')}`).join('\n')}
Answer with one of them only if what you see in the photo matches that work's description in its particulars; then copy its title and artist exactly as written above into original_title and artist_original. If a legible label in the photo names a different work, follow the label. Otherwise ignore the list and identify the work as you would without it.`:'';
  return `This photo was taken by a visitor in a museum or gallery. It may be at an angle, cropped, behind glass or partly in shadow.

First look for a museum label anywhere in the photo: a small plaque or card beside, below or in front of the work, or on the glass of a case, often only partly in frame. If one is legible, read it: a title, artist, date or accession number on it identifies the work better than anything else, and it overrides your own impression and any search results below. If the photo shows several objects, identify the one the photo is centred on.

Then identify the artwork. Identify a work only when you are reasonably confident it is that specific work; a similar style is not enough. Check the artist carefully: works in a shared style are often confused with one another. If you cannot identify the specific work, set recognized to false and leave title, original_title and museum as empty strings — but if a signature or label in the photo names the artist or date, still give those.
${context?`\n${context} Use this only as supporting context; it does not by itself identify the work.\n`:''}${leads}`;
}

/** The record as the model should see it: only what is actually filled in. */
function recordOf(work:Partial<Work>){
  return ([['作品名稱',work.title],['原文名稱',work.english],['作者',work.artist],['年代',work.date],
    ['流派',work.movement],['媒材',work.medium],['收藏單位',work.museum],['展覽',work.exhibition]] as const)
    .filter(([,v])=>v&&String(v).trim()).map(([k,v])=>`${k}：${v}`).join('\n')||'（尚未填寫任何資料）';
}
function introductionTask(work:Partial<Work>,withPhoto:boolean){
  return `Write the introduction for this work in the visitor's collection.

The record below is what the visitor confirmed; treat it as correct and do not contradict it.${withPhoto?' The photo is the visitor\'s own picture of the work.':''}

${recordOf(work)}

Reply with the introduction only.`;
}
function askContext(work:Work){
  return `The visitor is looking at this work in their collection and has questions about it.

${recordOf(work)}${work.description?`\n介紹：${work.description}`:''}

Answer each question in two to five sentences of plain zh-TW prose. Use the record, the picture and general art-historical knowledge. If something is not known or you are unsure, say so plainly rather than guessing. Stay on this work and art in general; politely decline unrelated requests.`;
}

export interface Exchange{q:string;a:string}

// ---------------------------------------------------------------------- Groq

type GroqPart={type:'text';text:string}|{type:'image_url';image_url:{url:string}};
type GroqMessage={role:'system'|'user'|'assistant';content:string|GroqPart[]};
const groqImage=(p:Picture):GroqPart=>({type:'image_url',image_url:{url:`data:${p.mime};base64,${p.base64}`}});

/**
 * One chat completion. Retries what is worth retrying — a rate limit or a
 * hiccup on their side — honouring Retry-After, and turns the rest into
 * something a visitor can act on.
 */
let line:Promise<unknown>=Promise.resolve();
/**
 * Groq calls go one at a time. The page sends three photos at once so the
 * visitor is never waiting on an idle connection, but the free tier's token
 * budget is per minute: three images together overrun it and all three fail.
 * In single file they simply queue.
 */
function groq(messages:GroqMessage[],json=false,reroutable=false):Promise<string>{
  const turn=line.then(()=>groqOnce(messages,json,reroutable));
  line=turn.catch(()=>{});
  return turn;
}
/** How long Groq asks us to wait, from Retry-After or the token-reset header ("21.78s", "1m3s"). */
function waitFor(response:Response,attempt:number){
  const after=Number(response.headers.get('retry-after'));
  if(Number.isFinite(after)&&after>0)return after*1000;
  const reset=response.headers.get('x-ratelimit-reset-tokens')??'';
  const m=reset.match(/(?:(\d+)m)?([\d.]+)s/);
  if(m)return (Number(m[1]??0)*60+Number(m[2]))*1000+250;
  return 2000*(attempt+1);
}
async function groqOnce(messages:GroqMessage[],json:boolean,reroutable=false):Promise<string>{
  const key=process.env.GROQ_API_KEY;
  if(!key)throw unconfigured();
  let last:AiError=new AiError('failed','AI 服務暫時無法回應，請稍後再試。');
  for(let attempt=0;attempt<6;attempt++){
    let response:Response;
    try{
      response=await fetch('https://api.groq.com/openai/v1/chat/completions',{
        method:'POST',signal:AbortSignal.timeout(90_000),
        headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
        body:JSON.stringify({model:groqModel,messages,temperature:.3,max_completion_tokens:4096,
          ...(json?{response_format:{type:'json_object'}}:{})}),
      });
    }catch{
      last=new AiError('failed','無法連上 AI 服務，請檢查網路後再試。');
      await new Promise(r=>setTimeout(r,800*(attempt+1)));continue;
    }
    if(response.ok){
      const data=await response.json().catch(()=>null);
      const raw=data?.choices?.[0]?.message?.content;
      // Some open models think out loud in <think> tags; that is not the answer.
      const text=typeof raw==='string'?raw.replace(/<think>[\s\S]*?<\/think>/g,'').trim():'';
      if(!text)throw new AiError('failed','AI 沒有產生內容，請再試一次。');
      return text;
    }
    const status=response.status;
    if(status===401||status===403)throw new AiError('auth','AI 服務金鑰無效或沒有權限，請檢查設定。');
    if(status===413)throw new AiError('unreadable','這張照片太大，AI 無法讀取。');
    if(status===400){
      const body=await response.json().catch(()=>null);
      // JSON mode rejects output that is not valid JSON; that is worth another try.
      if(body?.error?.code==='json_validate_failed'){last=new AiError('failed','AI 回覆的格式不完整，請再試一次。');continue;}
      throw new AiError('unreadable','這張照片無法交給 AI 判讀，請換一張再試。');
    }
    if(status===429||status>=500){
      last=status===429?new AiError('busy','AI 服務的每分鐘額度已用完，請稍後再試。'):new AiError('failed','AI 服務暫時無法回應，請稍後再試。');
      const wait=waitFor(response,attempt);
      if(status===429){
        // Groq's free tier also caps tokens per DAY (200,000 for this model —
        // about seventy photos). Its 429 then asks for minutes, not seconds:
        // the lane is closed for that long, and the photo goes elsewhere or
        // fails with the truth, instead of retrying into the same wall.
        lanes.groq.until=Date.now()+wait;
        if(reroutable)throw last;
        if(wait>60_000)throw new AiError('busy',`Groq 今天的免費額度已用完，約 ${Math.ceil(wait/60_000)} 分鐘後恢復。`);
      }else if(reroutable&&attempt>=1)throw last;
      await new Promise(r=>setTimeout(r,Math.min(30_000,wait)));
      continue;
    }
    throw last;
  }
  throw last;
}

// -------------------------------------------------------------------- Gemini

/**
 * What one Gemini call cost, appended to .data/ai-usage.jsonl and the server
 * log: the credit is small, so every call should be countable afterwards.
 */
function recordUsage(model:string,task:string,usage?:{promptTokenCount?:number;candidatesTokenCount?:number;thoughtsTokenCount?:number}){
  if(!usage)return;
  const input=usage.promptTokenCount??0, output=usage.candidatesTokenCount??0, thinking=usage.thoughtsTokenCount??0;
  const [,inRate,outRate]=geminiPrice.find(([re])=>re.test(model))!;
  const usd=(input*inRate+(output+thinking)*outRate)/1e6;
  const line={at:new Date().toISOString(),model,task,input,output,thinking,usd:Number(usd.toFixed(6))};
  console.log(`[ai] ${model} ${task||'-'} in ${input} out ${output} think ${thinking} ≈ US$${usd.toFixed(4)}`);
  const dir=join(process.cwd(),'.data');
  mkdir(dir,{recursive:true}).then(()=>appendFile(join(dir,'ai-usage.jsonl'),JSON.stringify(line)+'\n')).catch(()=>{});
}

/**
 * The same conversation as Groq's, sent to Gemini: the system message becomes
 * its system instruction, an image part becomes inline data, the assistant is
 * "model". JSON mode asks for application/json; the reply is still read
 * leniently by asRecognition, as Groq's is.
 */
async function gemini(messages:GroqMessage[],json=false,reroutable=false,task='',light=false):Promise<{text:string;model:string}>{
  const key=process.env.GEMINI_API_KEY;
  if(!key)throw unconfigured();
  const system=messages.filter(m=>m.role==='system').map(m=>typeof m.content==='string'?m.content:'').join('\n\n');
  const contents=messages.filter(m=>m.role!=='system').map(m=>({
    role:m.role==='assistant'?'model':'user',
    parts:(typeof m.content==='string'?[{type:'text' as const,text:m.content}]:m.content).map(part=>{
      if(part.type==='text')return {text:part.text};
      const [,mime,data]=/^data:([^;]+);base64,(.*)$/.exec(part.image_url.url)??[];
      return {inlineData:{mimeType:mime,data}};
    }),
  }));
  const body=JSON.stringify({
    ...(system?{systemInstruction:{parts:[{text:system}]}}:{}),
    contents,
    generationConfig:{temperature:.3,...(json?{responseMimeType:'application/json'}:{}),
      ...(geminiThinking!=='default'?{thinkingConfig:{thinkingLevel:geminiThinking}}:{})},
  });
  const ladder=light?[...geminiLight,...geminiModels.filter(m=>!geminiLight.includes(m))]:geminiModels;
  let last:AiError=new AiError('failed','AI 服務暫時無法回應，請稍後再試。');
  let attempt=0;
  for(let tries=0;tries<12;tries++){
    const now=Date.now();
    const model=ladder.find(m=>(geminiClosed.get(m)??0)<=now);
    if(!model){
      // Every model on the ladder has spent its day.
      const back=Math.min(...ladder.map(m=>geminiClosed.get(m)??now));
      lanes.gemini.until=back;
      throw new AiError('busy',`Gemini 今天的免費額度已用完，約 ${Math.max(1,Math.ceil((back-now)/60_000))} 分鐘後恢復。`);
    }
    let response:Response;
    try{
      response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{
        method:'POST',signal:AbortSignal.timeout(120_000),
        headers:{'x-goog-api-key':key,'Content-Type':'application/json'},body});
    }catch{
      last=new AiError('failed','無法連上 AI 服務，請檢查網路後再試。');
      if(reroutable&&++attempt>=2)throw last;
      await new Promise(r=>setTimeout(r,800*(attempt+1)));continue;
    }
    const data=await response.json().catch(()=>null);
    if(response.ok){
      if(data?.promptFeedback?.blockReason)throw new AiError('refused','AI 無法處理這張照片，請自行填寫資料。');
      const candidate=data?.candidates?.[0];
      if(['SAFETY','PROHIBITED_CONTENT','RECITATION','BLOCKLIST'].includes(candidate?.finishReason))
        throw new AiError('refused','AI 無法處理這張照片，請自行填寫資料。');
      // Thinking models return their reasoning as parts marked `thought`; that is not the answer.
      const text=(candidate?.content?.parts??[]).filter((x:{text?:string;thought?:boolean})=>x.text&&!x.thought)
        .map((x:{text:string})=>x.text).join('').trim();
      if(!text)throw new AiError('failed','AI 沒有產生內容，請再試一次。');
      recordUsage(model,task,data?.usageMetadata);
      return {text,model:data?.modelVersion||model};
    }
    const status=response.status;
    if(status===401||status===403)throw new AiError('auth','AI 服務金鑰無效或沒有權限，請檢查設定。');
    if(status===400)throw new AiError('unreadable','這張照片無法交給 AI 判讀，請換一張再試。');
    // A model this key cannot use (retired, or no free quota at all): off the ladder for the day.
    if(status===404){geminiClosed.set(model,now+86_400_000);continue;}
    if(status===429||status>=500){
      last=status===429?new AiError('busy','AI 服務的額度暫時用完，請稍後再試。'):new AiError('failed','AI 服務暫時無法回應，請稍後再試。');
      const details:{retryDelay?:string;violations?:{quotaId?:string}[]}[]=data?.error?.details??[];
      const delay=details.find(d=>d.retryDelay)?.retryDelay;
      const seconds=delay?Number.parseFloat(delay):NaN;
      const asked=Number.isFinite(seconds)?seconds*1000+250:2000*(attempt+1);
      const daily=details.some(d=>d.violations?.some(v=>/PerDay/i.test(v.quotaId??'')));
      if(status===429&&(daily||asked>60_000)){
        // This model's day is spent: close it and go straight to the next one.
        geminiClosed.set(model,now+Math.max(asked,60_000));
        continue;
      }
      // A per-minute limit or a hiccup: tell the dispatcher, and when another
      // backend could take this photo, give it back now rather than wait.
      if(status===429)lanes.gemini.until=now+asked;
      if(reroutable&&(status===429||attempt>=1))throw last;
      attempt++;
      await new Promise(r=>setTimeout(r,Math.min(30_000,asked)));
      continue;
    }
    throw last;
  }
  throw last;
}

// ---------------------------------------------------------------- OpenRouter

/**
 * The same OpenAI-style conversation, to OpenRouter's free vision models.
 * Nothing but the conversation is sent: no referrer, no app name.
 */
async function openrouter(messages:GroqMessage[],json=false,reroutable=false):Promise<{text:string;model:string}>{
  const key=process.env.OPENROUTER_API_KEY;
  if(!key)throw unconfigured();
  let last:AiError=new AiError('failed','AI 服務暫時無法回應，請稍後再試。');
  let attempt=0;
  for(let tries=0;tries<10;tries++){
    const now=Date.now();
    const model=openrouterModels.find(m=>(openrouterClosed.get(m)??0)<=now);
    if(!model){
      const back=Math.min(...openrouterModels.map(m=>openrouterClosed.get(m)??now));
      lanes.openrouter.until=back;
      throw new AiError('busy',`OpenRouter 今天的免費額度已用完，約 ${Math.max(1,Math.ceil((back-now)/60_000))} 分鐘後恢復。`);
    }
    let response:Response;
    try{
      response=await fetch('https://openrouter.ai/api/v1/chat/completions',{
        method:'POST',signal:AbortSignal.timeout(120_000),
        headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
        body:JSON.stringify({model,messages,temperature:.3,...(json?{response_format:{type:'json_object'}}:{})}),
      });
    }catch{
      last=new AiError('failed','無法連上 AI 服務，請檢查網路後再試。');
      if(reroutable&&++attempt>=2)throw last;
      await new Promise(r=>setTimeout(r,800*(attempt+1)));continue;
    }
    const data=await response.json().catch(()=>null);
    // OpenRouter can answer 200 with an error inside, when the model's own provider failed.
    const inner=data?.error?.code??null;
    if(response.ok&&!inner){
      const raw=data?.choices?.[0]?.message?.content;
      const text=typeof raw==='string'?raw.replace(/<think>[\s\S]*?<\/think>/g,'').trim():'';
      if(!text){openrouterClosed.set(model,now+10*60_000);continue;}   // this model returned nothing: try the next
      return {text,model:data?.model||model};
    }
    const status=inner&&typeof inner==='number'?inner:response.status;
    if(status===401)throw new AiError('auth','OpenRouter 金鑰無效，請檢查設定。');
    if(status===402){lanes.openrouter.until=now+3_600_000;throw new AiError('busy','OpenRouter 帳戶餘額不足，免費模型暫時無法使用。');}
    // No longer free, retired, or this model refuses images: off the ladder for the day.
    if(status===400||status===404){openrouterClosed.set(model,now+86_400_000);continue;}
    if(status===429||status>=500){
      last=status===429?new AiError('busy','AI 服務的額度暫時用完，請稍後再試。'):new AiError('failed','AI 服務暫時無法回應，請稍後再試。');
      // The daily cap answers 429 with a reset time far off; a per-minute one, soon.
      const reset=Number(response.headers.get('x-ratelimit-reset'));
      const asked=Number.isFinite(reset)&&reset>now?reset-now:2000*(attempt+1);
      const daily=/per.?day|free-models-per-day/i.test(JSON.stringify(data?.error??''));
      if(status===429&&(daily||asked>60_000)){
        for(const m of openrouterModels)openrouterClosed.set(m,now+Math.max(asked,60_000));   // the cap is per account
        continue;
      }
      if(status===429)lanes.openrouter.until=now+asked;
      if(reroutable&&(status===429||attempt>=1))throw last;
      // A busy upstream for this one model: let the next model try.
      if(status>=500)openrouterClosed.set(model,now+5*60_000);
      attempt++;
      await new Promise(r=>setTimeout(r,Math.min(30_000,asked)));
      continue;
    }
    throw last;
  }
  throw last;
}

// ---------------------------------------------------------------- dispatch

/**
 * TWO KEYS, ONE QUEUE. With both a Gemini and a Groq key, a batch is shared
 * between them: Gemini is preferred (the stronger model), and when it already
 * has its photos in hand or has just been rate-limited, the next one goes to
 * Groq instead of waiting. Each answer says which model gave it.
 *
 * `slots` is how many requests a backend takes at once before the next is
 * better sent elsewhere: Gemini answers several in parallel; Groq's free tier
 * is a per-minute token budget, so it works through one at a time.
 */
type Backend='gemini'|'openrouter'|'groq';
const keyOf:Record<Backend,string>={gemini:'GEMINI_API_KEY',openrouter:'OPENROUTER_API_KEY',groq:'GROQ_API_KEY'};
const lanes:Record<Backend,{busy:number;until:number;slots:number}>={
  gemini:{busy:0,until:0,slots:Number(process.env.GEMINI_PARALLEL)||3},
  openrouter:{busy:0,until:0,slots:2},
  groq:{busy:0,until:0,slots:1},
};
/** The open-model backends with a key, in order of preference. */
function backends():Backend[]{
  if(process.env.MUSEO_AI==='off')return [];
  const forced=process.env.MUSEO_AI_PROVIDER;
  if(forced==='gemini'||forced==='openrouter'||forced==='groq')return process.env[keyOf[forced]]?[forced]:[];
  if(forced==='anthropic')return [];
  // Preference: the strongest model first.
  return (['gemini','openrouter','groq'] as const).filter(b=>process.env[keyOf[b]]);
}
/** "Gemini 3.8 Flash", from the model id that answered. */
const geminiName=(model:string)=>'Gemini '+model.replace(/^gemini-/,'').replace(/-/g,' ')
  .replace(/\b(flash|lite|preview|pro)\b/g,w=>w[0].toUpperCase()+w.slice(1));
/** Said when a writing task finds no free model to run on. */
export const FREE_ONLY='免費 AI 今天的額度已用完或暫時無法使用，請稍後再試。';
async function chat(messages:GroqMessage[],json=false,{task='',light=false,free:freeOnly=false}:{task?:string;light?:boolean;free?:boolean}={}):Promise<{text:string;by:string}>{
  // Writing (introductions, answers) runs on the free models only: the paid
  // credit is kept for recognising works, where its accuracy matters.
  const open=backends().filter(b=>!freeOnly||b!=='gemini');
  if(!open.length)throw freeOnly&&backends().length?new AiError('busy',FREE_ONLY):unconfigured();
  const now=Date.now();
  // A lane closed for more than a minute (a daily quota spent) is left out
  // altogether while another one is open.
  const usable=open.filter(b=>lanes[b].until-now<60_000);
  const pool=usable.length?usable:open;
  const free=(b:Backend)=>lanes[b].until<=now&&lanes[b].busy<lanes[b].slots;
  // Free lanes first, in preference order; then the rest, so a full house
  // still queues on the preferred one.
  const order=[...pool.filter(free),...pool.filter(b=>!free(b))];
  for(let i=0;i<order.length;i++){
    const b=order[i], last=i===order.length-1;
    lanes[b].busy++;
    try{
      if(b==='gemini'){const {text,model}=await gemini(messages,json,!last,task,light);return {text,by:geminiName(model)};}
      if(b==='openrouter'){const {text,model}=await openrouter(messages,json,!last);
        return {text,by:model.replace(/^[^/]+\//,'').replace(/:free$/,'').replace(/-it$/,'')+'（OpenRouter）'};}
      return {text:await groq(messages,json,!last),by:'Groq'};
    }catch(error){
      // Busy, down or refusing the key: the other backend may well manage.
      if(!last&&error instanceof AiError&&['busy','failed','auth'].includes(error.code))continue;
      throw error;
    }finally{lanes[b].busy--;}
  }
  throw new AiError('failed','AI 服務暫時無法回應，請稍後再試。');
}

/** What a JSON reply looks like, made safe: every field present, every type right. */
function asRecognition(text:string):Recognition{
  let raw:Record<string,unknown>;
  try{raw=JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g,''));}
  catch{throw new AiError('failed','AI 回覆的格式不完整，請再試一次。');}
  const s=(k:string)=>typeof raw[k]==='string'?String(raw[k]).trim():'';
  const confidence=['high','medium','low'].includes(String(raw.confidence))?raw.confidence as Recognition['confidence']:'low';
  const recognized=raw.recognized===true&&Boolean(s('title'));
  // An unidentified work keeps its artist and date: a signature the model
  // read is evidence even when it cannot say which painting this is.
  const result={recognized,confidence:recognized?confidence:'low',
    title:recognized?s('title'):'',original_title:recognized?s('original_title'):'',
    artist:s('artist'),artist_original:s('artist_original'),date:s('date'),medium:s('medium'),movement:s('movement'),signature:s('signature'),
    museum:recognized?s('museum'):'',kind:raw.kind==='sculpture'?'sculpture' as const:'flat' as const,
    introduction:s('introduction'),evidence:s('evidence')};
  return RecognitionSchema.parse(result);
}

const JSON_SHAPE=`Reply with one JSON object and nothing else. Keys:
${Object.entries(RecognitionSchema.shape).map(([k,v])=>`- ${k} (${v instanceof z.ZodBoolean?'boolean':v instanceof z.ZodEnum?v.options.join('|'):'string'}): ${v.description??''}`).join('\n')}`;

// -------------------------------------------------------------------- Claude

let anthropic:Anthropic|null=null;
function claude(){
  try{anthropic??=new Anthropic();}
  catch{throw new AiError('unconfigured','AI 服務金鑰無法讀取，請檢查設定。');}
  return anthropic;
}
const claudeImage=(p:Picture)=>({type:'image' as const,source:{type:'base64' as const,media_type:p.mime,data:p.base64}});
/** Translate what the Anthropic SDK raised into something a visitor can act on. */
function explain(error:unknown):AiError{
  if(error instanceof AiError)return error;
  if(error instanceof Anthropic.AuthenticationError||error instanceof Anthropic.PermissionDeniedError)
    return new AiError('auth','AI 服務金鑰無效或沒有權限，請檢查設定。');
  if(error instanceof Anthropic.RateLimitError)return new AiError('busy','AI 服務暫時忙碌，請稍後再試。');
  if(error instanceof Anthropic.BadRequestError)return new AiError('unreadable','這張照片無法交給 AI 判讀，請換一張再試。');
  if(error instanceof Anthropic.APIConnectionError)return new AiError('failed','無法連上 AI 服務，請檢查網路後再試。');
  if(error instanceof Anthropic.APIError)return new AiError('failed','AI 服務暫時無法回應，請稍後再試。');
  return new AiError('failed','AI 處理失敗，請再試一次。');
}
function claudeText(response:Anthropic.Beta.BetaMessage){
  if(response.stop_reason==='refusal')throw new AiError('refused','AI 無法回答這個請求。');
  const text=response.content.flatMap(b=>b.type==='text'?[b.text]:[]).join('').trim();
  if(!text)throw new AiError('failed','AI 沒有產生內容，請再試一次。');
  return text;
}
const claudeBase={model:claudeModel,max_tokens:16000,
  betas:['server-side-fallback-2026-07-01'],fallbacks:'default' as const,system:VOICE};

// ------------------------------------------------------------------- the API

/** A photo, read as a draft record. Every field is a draft the visitor confirms. */
export async function recognize(photo:Buffer,hint:RecognitionHint={}):Promise<Recognition>{
  const p=provider();if(!p)throw unconfigured();
  const picture=await prepare(photo);
  if(p!=='anthropic'){
    const {text,by}=await chat([
      {role:'system',content:VOICE},
      {role:'user',content:[{type:'text',text:`${recognitionTask(hint)}\n${JSON_SHAPE}`},groqImage(picture)]},
    ],true,{task:'recognize'});
    return {...asRecognition(text),by};
  }
  try{
    const response=await claude().beta.messages.parse({...claudeBase,
      output_config:{effort:'medium',format:betaZodOutputFormat(RecognitionSchema)},
      messages:[{role:'user',content:[claudeImage(picture),{type:'text',text:recognitionTask(hint)}]}]});
    if(response.stop_reason==='refusal')throw new AiError('refused','AI 無法處理這張照片，請自行填寫資料。');
    if(!response.parsed_output)throw new AiError('failed','AI 回覆的格式不完整，請再試一次。');
    return {...response.parsed_output,by:'Claude'};
  }catch(error){throw explain(error);}
}

const SameSchema=z.object({
  same:z.boolean().describe('True only if both pictures show the very same physical object.'),
});
/**
 * Whether the visitor's photo shows the work in a catalogue picture. A title
 * that exists in a catalogue proves only that the work exists; a model that
 * guessed wrong usually guessed something real. Shown both pictures, a model
 * answers a much easier question than naming the work from nothing, and
 * the picture search cannot answer it at all: by its measure every armour
 * looks like every other armour. Null when no model could be asked.
 */
export async function sameWork(photo:Buffer,reference:Buffer,label:string):Promise<boolean|null>{
  const p=provider();if(!p)return null;
  try{
    // Two pictures in one request: smaller ones keep it inside Groq's
    // per-minute token budget, and 768 px still shows a work's particulars.
    const [a,b]=await Promise.all([prepare(photo,768),prepare(reference,768)]);
    const task=`The first picture is a visitor's photo taken in a museum; it may be at an angle, cropped, behind glass or partly in shadow. The second is the museum's catalogue picture of ${label}.
Do they show the very same physical object? Compare particulars — composition, figures, pose, decoration, damage, proportions — not just subject or style. Another version, a copy, a cast in another collection, or a different work of the same type counts as not the same. If the photo is too unclear to tell, answer false.`;
    if(p!=='anthropic'){
      const {text}=await chat([
        {role:'user',content:[{type:'text',text:`${task}\nReply with one JSON object and nothing else: {"same": true|false}`},groqImage(a),groqImage(b)]},
      ],true,{task:'same',light:true});
      const raw=JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g,''));
      return typeof raw.same==='boolean'?raw.same:null;
    }
    const response=await claude().beta.messages.parse({...claudeBase,max_tokens:2000,
      output_config:{effort:'low',format:betaZodOutputFormat(SameSchema)},
      messages:[{role:'user',content:[claudeImage(a),claudeImage(b),{type:'text',text:task}]}]});
    return response.parsed_output?.same??null;
  }catch{return null;}
}

/**
 * An introduction for one work. The record is authoritative — it is what the
 * visitor confirmed — so the model writes from it and from the picture, and
 * does not contradict either.
 */
export async function introduce(work:Partial<Work>,photo?:Buffer|null):Promise<string>{
  const p=provider();if(!p)throw unconfigured();
  const picture=photo?await prepare(photo):null;
  const task=introductionTask(work,Boolean(picture));
  if(p!=='anthropic')return (await chat([{role:'system',content:VOICE},
    {role:'user',content:picture?[{type:'text',text:task},groqImage(picture)]:task}],false,{task:'introduce',free:true})).text;
  try{
    const response=await claude().beta.messages.create({...claudeBase,output_config:{effort:'low'},
      messages:[{role:'user',content:[...(picture?[claudeImage(picture)]:[]),{type:'text' as const,text:task}]}]});
    return claudeText(response);
  }catch(error){throw explain(error);}
}

/** A visitor's question about one work, answered from the record and the picture. */
/**
 * A short note on the artist, for the detail panel's 「關於作者」. Text only: the
 * record names the artist; the picture adds nothing to who they were. When the
 * record has no artist, there is nothing to write about, and it says so rather
 * than guessing one from the style.
 */
export async function aboutArtist(work:Partial<Work>):Promise<string>{
  const p=provider();if(!p)throw unconfigured();
  if(!work.artist?.trim())throw new AiError('unreadable','這件作品還沒有填寫作者，無法介紹作者。');
  const task=`Write a short note about the artist of this work, for a visitor reading about it in their own museum.

${recordOf(work)}

80–140 characters of zh-TW, plain prose, no heading: who the artist was, when and where they worked, and what they are known for — and, if the record's movement is filled in, how they relate to it. Only what is well established about this artist; if the name is ambiguous or you do not know them, say in one sentence that there is not enough reliable information, and nothing more. Reply with the note only.`;
  if(p!=='anthropic')return (await chat([{role:'system',content:VOICE},{role:'user',content:task}],false,{task:'artist',free:true})).text;
  try{
    const response=await claude().beta.messages.create({...claudeBase,output_config:{effort:'low'},
      messages:[{role:'user',content:[{type:'text' as const,text:task}]}]});
    return claudeText(response);
  }catch(error){throw explain(error);}
}

const ProposalSchema=z.object({
  title:z.string().describe('The exhibition title in zh-TW, at most 16 characters.'),
  blurb:z.string().describe('One line for the entrance in zh-TW, at most 60 characters.'),
  room:z.string().describe('The id of the room whose character suits the theme best.'),
  works:z.array(z.object({
    id:z.string().describe('A work id exactly as listed.'),
    reason:z.string().describe('Why it belongs in this exhibition: one zh-TW sentence, at most 40 characters.'),
  })).describe('The chosen works in the order a visitor should meet them.'),
});
export type Proposal=z.infer<typeof ProposalSchema>;
/**
 * An exhibition proposal from the visitor's own collection: which works fit
 * the theme they described, in what order, in which room. Only works in the
 * list can be chosen, and the route drops any id that is not.
 */
export async function proposeExhibition(theme:string,works:string,rooms:string,limit:{walls:number;stands:number}):Promise<Proposal>{
  const p=provider();if(!p)throw unconfigured();
  const task=`A visitor wants to put on an exhibition in their own digital museum, using only works already in their collection. Their brief:
"""${theme}"""

Their collection, one work per line (id | flat or object | title | artist | date | movement | medium | museum | note):
${works}

Rooms to choose from (id | name | character | what it holds):
${rooms}

Choose the works that genuinely fit the brief and order them as a visitor should meet them, so the sequence tells something (a development, a contrast, a journey). At most ${limit.walls} flat works and at most ${limit.stands} objects; fewer is fine. Never pad the exhibition with works that do not fit — if only two fit, choose two, and if none fit, return an empty list. Then give it a title and an entrance line in the voice of a museum, and pick the room whose character suits it and can hold what you chose.`;
  if(p!=='anthropic'){
    const shape=`Reply with one JSON object and nothing else. Keys:
- title (string): ${ProposalSchema.shape.title.description}
- blurb (string): ${ProposalSchema.shape.blurb.description}
- room (string): ${ProposalSchema.shape.room.description}
- works (array of {id, reason}): ${ProposalSchema.shape.works.description}`;
    const {text}=await chat([{role:'system',content:VOICE},{role:'user',content:`${task}\n\n${shape}`}],true,{task:'curate'});
    try{return ProposalSchema.parse(JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g,'')));}
    catch{throw new AiError('failed','AI 回覆的格式不完整，請再試一次。');}
  }
  try{
    const response=await claude().beta.messages.parse({...claudeBase,
      output_config:{effort:'medium',format:betaZodOutputFormat(ProposalSchema)},
      messages:[{role:'user',content:[{type:'text',text:task}]}]});
    if(response.stop_reason==='refusal')throw new AiError('refused','AI 無法處理這個主題，請換個說法。');
    if(!response.parsed_output)throw new AiError('failed','AI 回覆的格式不完整，請再試一次。');
    return response.parsed_output;
  }catch(error){throw explain(error);}
}

export async function ask(owner:string,work:Work,question:string,history:Exchange[]=[]):Promise<string>{
  const p=provider();if(!p)throw unconfigured();
  const photo=pictureOf(owner,work);
  const picture=photo?await prepare(photo):null;
  const context=askContext(work);
  const turns=history.slice(-6);
  if(p!=='anthropic'){
    // The record and picture go with the first question, so later turns build on them.
    const first=(q:string):GroqPart[]=>[{type:'text',text:`${context}\n\n${q}`},...(picture?[groqImage(picture)]:[])];
    const messages:GroqMessage[]=[{role:'system',content:VOICE}];
    turns.forEach((t,i)=>{messages.push({role:'user',content:i===0?first(t.q):t.q},{role:'assistant',content:t.a});});
    messages.push({role:'user',content:turns.length?question:first(question)});
    return (await chat(messages,false,{task:'ask',free:true})).text;
  }
  const opening=[...(picture?[claudeImage(picture)]:[]),{type:'text' as const,text:context}];
  const messages:Anthropic.Beta.BetaMessageParam[]=[];
  turns.forEach((t,i)=>{
    messages.push({role:'user',content:i===0?[...opening,{type:'text',text:t.q}]:t.q},{role:'assistant',content:t.a});
  });
  messages.push({role:'user',content:turns.length?question:[...opening,{type:'text',text:question}]});
  try{
    return claudeText(await claude().beta.messages.create({...claudeBase,output_config:{effort:'low'},messages}));
  }catch(error){throw explain(error);}
}
