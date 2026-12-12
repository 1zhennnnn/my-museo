import type { CSSProperties } from 'react';
const shapes={
  bench:<><path d="M3 12.5h18v3H3zM5 15.5V20m14-4.5V20M5 12.5V8h14v4.5M4 8h16"/></>,
  plinth:<><path d="m4 7 8-3 8 3-8 3-8-3Zm1 1v11l7 2.5 7-2.5V8m-7 2v11"/></>,
  museum:<><path d="m2 9 10-6 10 6H2Zm2 11h16M3 22h18M6 11v7m4-7v7m4-7v7m4-7v7"/></>,
  cube:<><path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm-9 5 9 5 9-5m-9 5v10M7.5 4.5l9 5"/></>,
  book:<><path d="M3 4c4-1 6.5 0 9 2 2.5-2 5-3 9-2v14c-4-1-6.5 0-9 2-2.5-2-5-3-9-2V4Zm9 2v14"/></>,
  help:<><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 4.5 1.8c-1.4 1-2 1.4-2 3m0 2.7v.1"/></>,
  guide:<><path d="m4 19 4-14 12 6-9 2-7 6Z"/></>,
  map:<><path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16"/></>,
  expand:<><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></>,
  exit:<><path d="M9 4H4v16h5m4-13 5 5-5 5m-5-5h10"/></>,
  mouse:<><rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 3v6"/></>,
  close:<path d="m6 6 12 12M18 6 6 18"/>,
  back:<path d="m14.5 5-7 7 7 7"/>,next:<path d="m9.5 5 7 7-7 7"/>,
  art:<><rect x="3" y="4" width="18" height="16" rx="1"/><path d="m4 17 5-6 4 4 3-4 4 5"/><circle cx="15.5" cy="8.5" r="1"/></>,
  walk:<><circle cx="14" cy="4" r="2"/><path d="m8 21 3-6 3 2 1 4m-9-9 3-4 4-1 2 4 4 2m-8 2 2-8"/></>,
  pin:<><path d="M18.5 10c0 4-6.5 10-6.5 10s-6.5-6-6.5-10a6.5 6.5 0 1 1 13 0Z"/><circle cx="12" cy="10" r="2"/></>,
  spark:<><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/><path d="m18.5 15 .7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/></>,
  upload:<><path d="M12 15V4m-4.5 4.5L12 4l4.5 4.5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></>,
  check:<path d="m5 12.5 4.5 4.5L19 7"/>,
  key:<><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M5 9h1m3 0h1m3 0h1m3 0h1M6 13h1m3 2h6"/></>,
  // The kinds of object a room is furnished with.
  lamp:<><path d="M12 3v4m-6 6a6 6 0 0 1 12 0H6Z"/><path d="M10 16.5a2 2 0 0 0 4 0"/></>,
  wall:<><path d="M3 5h18v14H3z"/><path d="M3 9.5h18M3 14h18M8 5v4.5m8-4.5v4.5M12 9.5V14m-4 0v5m8-5v5"/></>,
  door:<><path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M4 21h16"/><path d="M14.5 12.5v.1"/></>,
  floor:<><path d="m2 15 10-5 10 5-10 5-10-5Z"/><path d="m7 12.5 10 5m0-5-10 5"/></>,
  ceiling:<><path d="M2 5h20M5 5l2 4h10l2-4M9 9v3m6-3v3"/><path d="M8 15h8"/></>,
  ornament:<><path d="M4 12c2.5-4 5.5-4 8 0s5.5 4 8 0"/><path d="M4 7h16M4 17h16"/></>,
  projector:<><rect x="3" y="8" width="12" height="9" rx="1.5"/><circle cx="9" cy="12.5" r="2"/><path d="m15 10.5 6-3v10l-6-3"/></>,
};
export default function Icon({name,size=20,style}:{name:keyof typeof shapes;size?:number;style?:CSSProperties}){
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" style={style}>{shapes[name]}</svg>;
}
