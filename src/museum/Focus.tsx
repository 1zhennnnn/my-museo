'use client';
// A work, opened. After the reference: the piece stays on a gallery wall on
// the left and the writing about it arrives as a panel on the right. It is
// deliberately not a dark void with a floating caption any more — the point
// of the page is that the thing is still hanging in a room the visitor was
// just standing in.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {Button} from '@/components/ui/button';
import {Icon} from '@/components/ui/icon';
import {Textarea} from '@/components/ui/textarea';
import {Separator} from '@/components/ui/separator';
import {Alert,AlertDescription} from '@/components/ui/alert';
import {AiBadge} from '@/components/ui/ai-badge';
import {AiButton} from '@/components/ui/ai-button';
import {AiMark} from '@/components/ui/ai-mark';
import {AiMessage,UserMessage} from '@/components/ui/ai-message';
import {AiNotice} from '@/components/ui/ai-notice';
import {AiThinking} from '@/components/ui/ai-thinking';
import {PromptComposer} from '@/components/ui/prompt-composer';
import {SuggestedPrompts} from '@/components/ui/suggested-prompts';
import {Item,ItemActions,ItemContent,ItemDescription,ItemGroup,ItemMedia,ItemTitle} from '@/components/ui/item';
import { ribbon } from './ribbon';
import type { Catalog, Work, WorkId } from './collection';

const LONGEST_SIDE = 2.5;

/** A breath of movement, so the wall is not a photograph. */
function Drift({children}:{children:React.ReactNode}){
  const group=useRef<T.Group>(null);
  const still=useRef(false);
  useEffect(()=>{
    still.current=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },[]);
  useFrame(({clock})=>{
    const g=group.current; if(!g||still.current) return;
    const t=clock.elapsedTime;
    g.position.y=Math.sin(t*.5)*.014;
    g.rotation.y=Math.sin(t*.29)*.006;
  });
  return <group ref={group}>{children}</group>;
}

/** The wall it hangs on: cream plaster, a skirting, and the room falling away. */
function Wall(){
  return <group position={[0,0,-.9]}>
    <mesh receiveShadow><planeGeometry args={[26,14]}/>
      <meshStandardMaterial color="#f3e7da" roughness={.96}/></mesh>
    <mesh position={[0,-2.45,.06]} receiveShadow><boxGeometry args={[26,.5,.12]}/>
      <meshStandardMaterial color="#efe0cf" roughness={.9}/></mesh>
    {/* A doorway off to the left, as the reference has, to say the room goes on. */}
    <mesh position={[-4.6,-.75,.04]}><planeGeometry args={[1.5,3.4]}/>
      <meshBasicMaterial color="#e8d8e4"/></mesh>
  </group>;
}

function Painting({work}:{work:Work}){
  const texture=useLoader(T.TextureLoader, work.image!);
  texture.colorSpace=T.SRGBColorSpace; texture.anisotropy=8;
  const aspect=work.aspect??1;
  const [w,h]=aspect>=1?[LONGEST_SIDE,LONGEST_SIDE/aspect]:[LONGEST_SIDE*aspect,LONGEST_SIDE];
  return <Drift>
    {/* The same gilt frame as in the gallery, so this reads as the piece the
        visitor was just looking at rather than a reproduction of it. */}
    <mesh position={[0,0,-.03]} castShadow><boxGeometry args={[w+.3,h+.3,.12]}/>
      <meshStandardMaterial color="#b08b45" roughness={.34} metalness={.72} envMapIntensity={1.6}/></mesh>
    <mesh position={[0,0,.028]}><boxGeometry args={[w+.12,h+.12,.03]}/>
      <meshStandardMaterial color="#e2c589" roughness={.26} metalness={.8} envMapIntensity={2}/></mesh>
    <mesh position={[0,0,.06]}><planeGeometry args={[w,h]}/>
      <meshBasicMaterial map={texture} toneMapped={false}/></mesh>
  </Drift>;
}

/**
 * Something for the gilding to reflect. Without an environment a metallic
 * material has no light source at all and renders near black, which is what
 * turned every frame on this page into dark brown wood.
 */
function Studio(){
  const gl=useThree(s=>s.gl), scene=useThree(s=>s.scene);
  const env=useMemo(()=>{
    const studio=new RoomEnvironment(), gen=new T.PMREMGenerator(gl);
    const target=gen.fromScene(studio,.04);studio.dispose();gen.dispose();return target;
  },[gl]);
  useEffect(()=>{
    scene.environment=env.texture;scene.environmentIntensity=1.05;
    return ()=>{scene.environment=null;env.dispose();};
  },[scene,env]);
  return null;
}

function Sculpture(){
  const geometry=useMemo(ribbon,[]);
  const mesh=useRef<T.Mesh>(null);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  useFrame((_,delta)=>{if(mesh.current)mesh.current.rotation.y+=delta*.18;});
  return <Drift>
    <mesh ref={mesh} geometry={geometry} scale={1.1} castShadow>
      <meshStandardMaterial color="#c08a4c" metalness={.56} roughness={.32}
        envMapIntensity={2.2} side={T.DoubleSide}/>
    </mesh>
  </Drift>;
}

/**
 * Asking about a work. The question goes to the AI with this work's record and
 * picture; the answer comes back in a few sentences. When the AI is not set
 * up, the panel says so and answers only from what the record already holds,
 * labelled as exactly that.
 *
 * Quill: suggested-prompts for a first question (they fill the box, never
 * send), user-message / ai-message for the thread, ai-thinking while it works,
 * prompt-composer (sm, for a panel) to type, ai-notice under it.
 */
function Ask({work,onClose}:{work:Work;onClose:()=>void}){
  const [log,setLog]=useState<{q:string;a:string;local?:boolean}[]>([]);
  const [text,setText]=useState('');
  const [waiting,setWaiting]=useState(false);
  const [offline,setOffline]=useState(false);
  const facts=[work.artist&&`作者是${work.artist}`,work.date&&`年代為 ${work.date}`,
    work.medium,work.museum&&`收藏於${work.museum}`].filter(Boolean).join('、');
  const fromRecord=()=>`目前能告訴你的是：${facts||'這筆記錄還沒有填寫作品資料。'}${work.description?`　${work.description}`:''}`;
  async function send(q:string){
    setWaiting(true);
    try{
      const response=await fetch('/api/ai/ask',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({workId:work.id,question:q,history:log.filter(t=>!t.local).map(({q,a})=>({q,a}))})});
      const data=await response.json().catch(()=>({ok:false}));
      if(data.ok)setLog(l=>[...l,{q,a:data.answer}]);
      else{
        if(data.code==='unconfigured'||data.code==='auth')setOffline(true);
        setLog(l=>[...l,{q,a:data.code==='unconfigured'?fromRecord():(data.error||'AI 暫時無法回答，請再試一次。'),local:true}]);
      }
    }catch{setLog(l=>[...l,{q,a:'連線中斷，請再試一次。',local:true}]);}
    finally{setWaiting(false);}
  }
  const starters=[{label:'這件作品的看點是什麼？'},{label:'用了什麼技法或材料？'},
    ...(work.artist?[{label:`${work.artist}還有哪些代表作？`}]:[])];
  return <section aria-label="詢問這件作品" className="flex max-h-[45%] flex-col gap-3 border-t border-border bg-muted/40 px-6 py-4">
    <div className="flex items-center justify-between">
      <span className="flex items-center gap-2 text-sm font-medium"><AiMark size="icon-md"/>詢問這件作品</span>
      <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="關閉問答"><Icon name="close"/></Button>
    </div>
    {offline&&<p className="m-0 text-xs text-muted-foreground">AI 服務尚未設定。以下回覆只整理這筆資料已有的內容，不會產生新的說明。</p>}
    <div className="flex min-h-0 flex-col gap-4 overflow-y-auto" aria-live="polite">
      {log.length===0&&!offline&&<SuggestedPrompts label="可以這樣問" suggestions={starters} onPick={q=>setText(q)}/>}
      {log.map((turn,i)=><div key={i} className="flex flex-col gap-3">
        <UserMessage>{turn.q}</UserMessage>
        {turn.local
          ? <p className="m-0 text-sm leading-reading text-muted-foreground">{turn.a}</p>
          : <AiMessage name="AI 導覽" copyText={turn.a}><p className="m-0">{turn.a}</p></AiMessage>}
      </div>)}
      {waiting&&<AiThinking status="working" label="AI 正在思考" activity="參考作品資料與畫面"/>}
    </div>
    <PromptComposer size="sm" label="輸入問題" placeholder="想問什麼？例如：這幅畫用了什麼技法？"
      value={text} onValueChange={setText} status={waiting?'working':'idle'}
      onSubmit={v=>{const q=v.trim();if(!q||waiting)return;setText('');void send(q);}}/>
    <AiNotice>AI 依據作品資料與畫面回答，可能出錯，僅供參考。</AiNotice>
  </section>;
}

/**
 * A text the AI may draft and the visitor may keep — the introduction, and
 * 「關於作者」. Nothing is kept until the visitor presses save, and what is kept
 * is marked as AI-assisted from then on.
 */
// The hall holds the collection it loaded with, so a text saved here would
// vanish the moment the panel closed and reopened. Remember what was saved
// for as long as the page is open.
const kept=new Map<string,{text:string;ai:boolean}>();
function Drafted({work,field,endpoint,reply,initial,initialAi,empty,ask,again,save}:{
  work:Work;field:'description'|'artistBio';endpoint:string;reply:'introduction'|'note';
  initial:string;initialAi:boolean;empty:string;ask:string;again:string;save:string;
}){
  const memo=work.id+':'+field;
  const [text,setText]=useState(kept.get(memo)?.text??initial);
  const [ai,setAi]=useState(kept.get(memo)?.ai??initialAi);
  const [draft,setDraft]=useState<string|null>(null);
  const [state,setState]=useState<'idle'|'writing'|'saving'>('idle');
  const [error,setError]=useState('');
  async function write(){
    setState('writing');setError('');
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({workId:work.id})});
      const data=await response.json().catch(()=>({ok:false}));
      if(data.ok)setDraft(data[reply]);else setError(data.error||'AI 暫時無法撰寫，請再試一次。');
    }catch{setError('連線中斷，請再試一次。');}
    finally{setState('idle');}
  }
  async function keep(){
    if(draft===null)return;
    setState('saving');setError('');
    try{
      const response=await fetch(`/api/works/${encodeURIComponent(work.id)}`,{method:'PATCH',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(field==='description'?{description:draft,aiIntro:true}:{artistBio:draft})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'儲存失敗。');
      setText(draft);setAi(true);setDraft(null);kept.set(memo,{text:draft,ai:true});
    }catch(e){setError(e instanceof Error?e.message:'儲存失敗。');}
    finally{setState('idle');}
  }
  return <div className="flex flex-col gap-3">
    {draft!==null
      ? <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3">
          <div><AiBadge>AI 草稿，確認後才會保存</AiBadge></div>
          <Textarea value={draft} rows={6} maxLength={field==='description'?2000:1000} aria-label="AI 草稿" onChange={e=>setDraft(e.target.value)}/>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={()=>setDraft(null)} disabled={state!=='idle'}>捨棄</Button>
            <Button size="sm" onClick={keep} disabled={state!=='idle'||!draft.trim()}><Icon name="save"/>{state==='saving'?'儲存中…':save}</Button>
          </div>
        </div>
      : text
      ? <>{ai&&<div><AiBadge>AI 輔助</AiBadge></div>}<p className="m-0 text-base leading-reading text-foreground">{text}</p></>
      : <p className="m-0 text-sm text-muted-foreground">{empty}</p>}
    {state==='writing'&&<AiThinking status="working" label="AI 正在撰寫"/>}
    {draft===null&&state!=='writing'&&<div><AiButton variant="outline" size="sm" onClick={write} disabled={state!=='idle'}>{text?again:ask}</AiButton></div>}
    {error&&<Alert variant="destructive"><Icon name="error"/><AlertDescription>{error}</AlertDescription></Alert>}
  </div>;
}

/** Reading the label aloud, with the browser's own voice. */
function useNarration(work:Work){
  const [state,setState]=useState<'idle'|'speaking'|'unsupported'>('idle');
  useEffect(()=>{
    if(typeof window==='undefined'||!('speechSynthesis' in window))setState('unsupported');
    return ()=>{if('speechSynthesis' in window)window.speechSynthesis.cancel();};
  },[]);
  const speak=()=>{
    if(state==='unsupported')return;
    const synth=window.speechSynthesis;
    if(state==='speaking'){synth.cancel();setState('idle');return;}
    const lines=[work.title,work.artist,work.date,work.medium,work.description,
      work.note&&'個人筆記：'+work.note].filter(Boolean).join('。');
    const said=new SpeechSynthesisUtterance(lines);
    said.lang='zh-TW';said.rate=.95;
    said.onend=()=>setState('idle');said.onerror=()=>setState('idle');
    synth.cancel();synth.speak(said);setState('speaking');
  };
  return {state,speak};
}

/**
 * Works in the visitor's own collection that belong with this one: the same
 * artist first, then the same movement. Nothing from outside the collection —
 * the point is to send them to something they saw.
 */
function relatedTo(work:Work,collection:Catalog){
  const artist=work.artist?.trim(), movement=work.movement?.trim();
  const others=Object.values(collection).filter(w=>w.id!==work.id);
  const byArtist=artist?others.filter(w=>w.artist?.trim()===artist).map(w=>({work:w,why:'同一位作者'})):[];
  const byMovement=movement?others.filter(w=>w.movement?.trim()===movement&&!byArtist.some(b=>b.work.id===w.id))
    .map(w=>({work:w,why:`同為${movement}`})):[];
  return [...byArtist,...byMovement].slice(0,4);
}

function Section({title,children}:{title:string;children:React.ReactNode}){
  return <section className="flex flex-col gap-3">
    <h3 className="m-0 font-heading text-lg">{title}</h3>
    {children}
  </section>;
}

export default function Focus({work,note,collection,onClose,onRelated,walkable}:{
  work:Work;note?:string;collection:Catalog;onClose:()=>void;
  /** Go to a related work: walk to it if it hangs in this room, otherwise open it. */
  onRelated:(id:WorkId)=>void;
  walkable:(id:WorkId)=>boolean;
}){
  const close=useRef(onClose); close.current=onClose;
  const [asking,setAsking]=useState(false);
  const narration=useNarration(work);
  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopPropagation();close.current();}};
    window.addEventListener('keydown',escape,true);
    return ()=>window.removeEventListener('keydown',escape,true);
  },[]);
  const flat=Boolean(work.image)&&work.kind!=='sculpture';
  const related=relatedTo(work,collection);
  return <div className="focus" role="dialog" aria-modal="true" aria-label={work.title}>
    <div className="focus-stage">
      <Canvas shadows dpr={[1,1.7]} camera={{position:[0,0,3.4],fov:46,near:.1,far:40}}
        gl={{antialias:true}} onCreated={({gl})=>{gl.toneMappingExposure=1;}}
        fallback={<div className="fallback">此瀏覽器無法開啟 3D 檢視。</div>}>
        <color attach="background" args={['#f1e5d8']}/>
        <hemisphereLight args={['#fff6ea','#efdccd',1.9]}/>
        <ambientLight intensity={.3} color="#fff2e6"/>
        <directionalLight position={[2.6,3.4,4]} intensity={2.3} color="#fff4e4" castShadow
          shadow-mapSize={[1024,1024]}/>
        <directionalLight position={[-3.4,-1,3]} intensity={.5} color="#f2e2f2"/>
        <Studio/>
        <Suspense fallback={null}>
          <Wall/>
          {flat?<Painting work={work}/>:<Sculpture/>}
        </Suspense>
      </Canvas>
      <Button variant="outline" className="quill absolute top-5 left-6 z-raised bg-background/80 text-foreground backdrop-blur" onClick={onClose}>
        <Icon name="arrow_back"/>返回展間
      </Button>
    </div>

    {/* Quill: one panel on paper — headings in the museum's serif, sections
        divided by separators, item rows for related works, the AI set for
        everything the AI drafts or answers. */}
    <aside className="quill flex shrink-0 grow-0 basis-[36%] min-w-card-sm max-w-card-xl flex-col border-l border-border bg-background text-foreground max-[900px]:max-w-none max-[900px]:min-w-0 max-[900px]:flex-1 max-[900px]:border-t max-[900px]:border-l-0">
      <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-[clamp(20px,3vw,40px)] pt-12 pb-6 max-[900px]:pt-6">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 font-heading text-[clamp(30px,3vw,44px)] leading-heading">{work.title}</h2>
          {work.english&&<p className="m-0 font-heading text-base italic text-muted-foreground">{work.english}</p>}
          <p className="m-0 mt-1 font-heading text-xl italic">{work.artist}</p>
          <p className="m-0 text-sm text-muted-foreground">{[work.date,work.movement,work.medium].filter(Boolean).join('　·　')}</p>
        </div>

        <Drafted key={work.id+'intro'} work={work} field="description" endpoint="/api/ai/introduce" reply="introduction"
          initial={work.description} initialAi={Boolean(work.aiIntro)} empty="這件作品還沒有介紹。"
          ask="請 AI 補齊介紹" again="請 AI 重新撰寫介紹" save="保存這段介紹"/>

        {work.artist&&<><Separator/><Section title="關於作者">
          <Drafted key={work.id+'artist'} work={work} field="artistBio" endpoint="/api/ai/artist" reply="note"
            initial={work.artistBio??''} initialAi={Boolean(work.artistBio)} empty={`還沒有關於${work.artist}的介紹。`}
            ask="請 AI 介紹作者" again="請 AI 重新介紹" save="保存作者介紹"/>
        </Section></>}

        <Separator/>
        <Section title="我的參觀">
          <div className="flex items-start justify-between gap-4">
            <dl className="m-0 flex flex-1 flex-col gap-2 text-sm">
              <div className="flex items-center gap-2"><dt aria-label="參觀日期" className="text-muted-foreground"><Icon name="calendar_today"/></dt>
                <dd className="m-0">{work.visited||<span className="text-muted-foreground">尚未填寫參觀日期</span>}</dd></div>
              <div className="flex items-center gap-2"><dt aria-label="地點" className="text-muted-foreground"><Icon name="account_balance"/></dt>
                <dd className="m-0">{work.place||work.museum||<span className="text-muted-foreground">尚未填寫地點</span>}</dd></div>
            </dl>
            {/* The untouched upload is the photograph they took; there is no
                second copy of it to keep in step. */}
            {work.original
              ? <img src={work.original} alt="參觀時拍攝的照片" className="aspect-[4/3] w-2/5 max-w-menu shrink-0 rounded-lg object-cover"/>
              : <div className="grid aspect-[4/3] w-2/5 max-w-menu shrink-0 place-content-center rounded-lg border border-dashed border-border text-center text-xs text-muted-foreground">尚未附上<br/>拍攝照片</div>}
          </div>
        </Section>

        <Separator/>
        <Section title="我的記憶">
          {work.note
            ? <p className="m-0 border-l-2 border-ring pl-3 text-base leading-reading">{work.note}</p>
            : <p className="m-0 text-sm text-muted-foreground">還沒有寫下這件作品的記憶。</p>}
        </Section>
        {note&&<Section title="本展說明"><p className="m-0 text-base leading-reading">{note}</p></Section>}

        {related.length>0&&<><Separator/><Section title="相關作品">
          <ItemGroup>{related.map(({work:w,why})=>
            <Item key={w.id} size="sm" variant="outline" className="cursor-pointer text-left hover:bg-muted"
              render={<button type="button"/>} onClick={()=>onRelated(w.id)}>
              <ItemMedia variant="image">{w.image?<img src={w.image} alt=""/>:<span className="grid size-full place-items-center bg-muted"><Icon name="photo_library"/></span>}</ItemMedia>
              <ItemContent>
                <ItemTitle className="line-clamp-1">{w.title}</ItemTitle>
                <ItemDescription className="line-clamp-1">{why}{w.date?' · '+w.date:''}</ItemDescription>
              </ItemContent>
              <ItemActions className="text-xs text-muted-foreground">{walkable(w.id)?'走過去':'查看'}<Icon name="chevron_right"/></ItemActions>
            </Item>)}
          </ItemGroup>
        </Section></>}

        {work.source&&<div><Button variant="link" className="px-0" render={<a href={work.source} target="_blank" rel="noreferrer"/>} nativeButton={false}>
          查看館藏資料<Icon name="open_in_new"/></Button></div>}
      </div>

      {asking&&<Ask work={work} onClose={()=>setAsking(false)}/>}
      <div className="flex gap-3 border-t border-border px-[clamp(20px,3vw,40px)] py-4">
        <AiButton className="flex-1" variant={asking?'secondary':'default'} onClick={()=>setAsking(a=>!a)}>詢問這件作品</AiButton>
        <Button variant="outline" className="flex-1" onClick={narration.speak}
          disabled={narration.state==='unsupported'}
          title={narration.state==='unsupported'?'此瀏覽器不支援語音合成':undefined}>
          <Icon name={narration.state==='speaking'?'stop':'mic'}/>
          {narration.state==='speaking'?'停止語音':narration.state==='unsupported'?'語音導覽（不支援）':'語音導覽'}
        </Button>
      </div>
    </aside>
  </div>;
}
