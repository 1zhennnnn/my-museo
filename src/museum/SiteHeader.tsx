'use client';
// ONE HEADER, on every page: the same mark, the same name, the same four places
// in the same order. Only which one is lit changes.
//
// Built on Quill's `navbar` block (src/components/quill/navbar.tsx): wordmark,
// a list of real <a> links in muted ink with the pale `accent` highlight, and
// the page's own actions at the far end as ghost buttons. The wordmark keeps the
// Brand face — the owner chose it for the logo.
//
// `tone="overlay"` is for the hall, where the bar floats over the 3D scene and
// takes its ink from the scene (see .museo-nav in pages.css), not from paper.
import Logo from './Logo';
import {Icon} from '@/components/ui/icon';
import {cn} from '@/lib/utils';

export type Place='hall'|'catalog'|'add'|'curate';

const places:{key:Place;label:string;href:string;icon:string}[]=[
  {key:'hall',label:'展廳漫遊',href:'/',icon:'home'},
  {key:'catalog',label:'展品目錄',href:'/?view=catalog',icon:'menu_book'},
  {key:'add',label:'新增作品',href:'/add',icon:'upload'},
  {key:'curate',label:'布展工作室',href:'/curate',icon:'palette'},
];

export default function SiteHeader({current,onPlace,extra,tone='page'}:{
  current:Place;
  /**
   * For places that are panels on the current page rather than pages of their
   * own — the catalog, on the hall page. Return true to say it was handled
   * here; otherwise the link is followed.
   */
  onPlace?:(place:Place)=>boolean;
  /** The page's own actions, at the right-hand end. Ghost buttons. */
  extra?:React.ReactNode;
  tone?:'page'|'overlay';
}){
  return <header className={cn('quill museo-nav relative z-raised w-full',
      tone==='page'?'border-b border-border bg-card/70 text-foreground backdrop-blur':'border-0 text-current')}
    data-tone={tone}>
    <nav aria-label="網站導覽" className="mx-auto flex h-bar w-full max-w-[min(1570px,94%)] items-center gap-6">
      <a href="/" aria-label="My Museo 首頁"
        className="flex shrink-0 items-center gap-2.5 whitespace-nowrap font-brand text-2xl leading-none text-current no-underline">
        {/* The mark stands exactly as tall as the capitals beside it, top and
            bottom on theirs. The mask's drawing fills 444 of its 512 px, so a
            box of .83em gives ink of .72em — Brand's cap height — and the box,
            centred on the line, is lifted .11em to sit on the caps' centre
            rather than the line's. In em, so it holds at any text size. */}
        <Logo style={{width:'.83em',height:'.83em',transform:'translateY(-.11em)'}}/><span>My Museo</span>
      </a>
      <ul className="m-0 flex min-w-0 flex-1 list-none items-center gap-1 overflow-x-auto p-0">
        {places.map(p=>{
          const lit=p.key===current;
          return <li key={p.key}>
            <a href={p.href} aria-current={lit?'page':undefined}
              onClick={e=>{if(onPlace?.(p.key))e.preventDefault();}}
              className={cn('museo-nav-link flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm no-underline transition-colors outline-hidden focus-visible:ring-3 focus-visible:ring-ring/50',
                tone==='page'
                  ?(lit?'bg-accent text-accent-foreground font-medium':'text-muted-foreground hover:bg-accent hover:text-accent-foreground')
                  :(lit?'bg-current/10 font-medium':'opacity-muted hover:opacity-100 hover:bg-current/10'))}>
              <Icon name={p.icon} className="size-icon-md max-sm:hidden"/>{p.label}
            </a>
          </li>;
        })}
      </ul>
      {extra&&<div className="ml-auto flex shrink-0 items-center gap-2">{extra}</div>}
    </nav>
  </header>;
}
