'use client';
// ADDING TO THE MUSEUM, from the studio. Photos have one way in, the same from
// every page: the upload page, with batch upload and AI recognition. A new
// gallery is added here, in a Quill dialog (a focused, reversible task: the
// room only joins the draft until the layout is saved).
import {useState} from 'react';
import {categories,UNFILED,type Catalog} from './collection';
import {hasFreeBay} from './petalHall';
import {galleryDesign,isGalleryTemplate,referenceIds,type GalleryTemplate} from './galleryDesign';
import type {GalleryRoom} from './building';
import {Button} from '@/components/ui/button';
import {Icon} from '@/components/ui/icon';
import {Input} from '@/components/ui/input';
import {Field,FieldDescription,FieldError,FieldGroup,FieldLabel} from '@/components/ui/field';
import {Dialog,DialogClose,DialogContent,DialogDescription,DialogFooter,DialogHeader,DialogTitle,DialogTrigger} from '@/components/ui/dialog';

export function AddToMuseum({rooms,collection,onRoom}:{
  rooms:GalleryRoom[];collection:Catalog;onRoom:(room:GalleryRoom)=>void;
}){
  // Offer the museums and exhibitions already in the collection so the same
  // visit is not spelled three different ways.
  const groups=categories(collection);
  const museums=[...new Set(groups.map(g=>g.museum).filter(m=>m!==UNFILED))];
  const exhibitions=[...new Set(groups.map(g=>g.exhibition).filter((e):e is string=>!!e))];
  const lowerAvailable=hasFreeBay(rooms,1),upperAvailable=hasFreeBay(rooms,2);
  const [open,setOpen]=useState(false);
  const [template,setTemplate]=useState<GalleryTemplate>('paintings');
  const [error,setError]=useState('');
  function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const museum=String(form.get('museum')??'').trim();
    const exhibition=String(form.get('exhibition')??'').trim();
    const name=exhibition||museum;
    if(!name){setError('請填寫博物館或展覽名稱。');return;}
    if(rooms.some(r=>r.name===name)){setError('已經有同名的展間了。');return;}
    const selected=form.get('template');
    if(!isGalleryTemplate(selected)){setError('請選擇空間模板。');return;}
    onRoom({id:crypto.randomUUID(),name,template:selected,floor:form.get('floor')==='2'?2:1,
      museum:museum||undefined,exhibition:exhibition||undefined});
    setOpen(false);
  }
  return <div className="flex flex-wrap gap-2">
    <Button variant="outline" render={<a href="/add"/>} nativeButton={false}><Icon name="upload"/>新增作品</Button>
    <Dialog open={open} onOpenChange={next=>{setOpen(next);if(next){setError('');setTemplate('paintings');}}}>
      <DialogTrigger render={<Button variant="outline"/>}><Icon name="add"/>增設展廳</DialogTrigger>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-3xl">
        <form onSubmit={submit} className="flex flex-col gap-6">
          <DialogHeader>
            <DialogTitle>增設展廳</DialogTitle>
            <DialogDescription>
              選擇空間模板並為展間命名。儲存配置後，觀眾就能從大廳進入。
            </DialogDescription>
          </DialogHeader>
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-2 font-medium">空間模板</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {referenceIds.map(id=>{
                const d=galleryDesign(id);
                return <label key={id} className={'relative cursor-pointer overflow-hidden rounded-md border bg-background focus-within:outline-2 focus-within:outline-ring '+(id===template?'border-primary ring-1 ring-primary':'border-border')}>
                  <input className="sr-only" type="radio" name="template" value={id} checked={id===template} onChange={()=>setTemplate(id)}/>
                  <img className="aspect-[1.85] w-full object-cover" src={'/galleries/templates/'+d.model+'.webp'} alt=""/>
                  <span className="flex items-center justify-between gap-1 px-2 py-1.5 text-sm">{d.name}{template===id&&<span aria-hidden="true">✓</span>}</span>
                </label>;
              })}
            </div>
            <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">{galleryDesign(template).description}</p>
          </fieldset>
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="room-museum">博物館</FieldLabel>
              <Input id="room-museum" name="museum" list="museum-list" maxLength={60} placeholder="例：芝加哥藝術博物館"/>
            </Field>
            <Field data-invalid={error?true:undefined}>
              <FieldLabel htmlFor="room-exhibition">展覽名稱</FieldLabel>
              <Input id="room-exhibition" name="exhibition" list="exhibition-list" maxLength={60} placeholder="整館收藏可留空"/>
              <FieldDescription>沒有特展時留空，展間會以博物館命名。</FieldDescription>
              {error&&<FieldError>{error}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="room-floor">入口樓層</FieldLabel>
              <select className="rounded-md border border-input bg-background px-2 py-1.5" id="room-floor" name="floor" defaultValue={lowerAvailable?'1':upperAvailable?'2':'map'}>
                {lowerAvailable&&<option value="1">一樓大廳</option>}{upperAvailable&&<option value="2">二樓拱廊</option>}
                {!lowerAvailable&&!upperAvailable&&<option value="map">全館平面圖（拱龕已滿）</option>}
              </select>
            </Field>
          </FieldGroup>
          <datalist id="museum-list">{museums.map(m=><option key={m} value={m}/>)}</datalist>
          <datalist id="exhibition-list">{exhibitions.map(e=><option key={e} value={e}/>)}</datalist>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" type="button"/>}>取消</DialogClose>
            <Button type="submit">建立展廳</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </div>;
}
