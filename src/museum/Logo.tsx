// THE MARK. A classical front — pediment, columns, a stepped base — drawn as
// artwork rather than as a line glyph, and served as an alpha mask so the
// page decides its colour.
//
// That is the whole reason it is a mask and not a picture: the mark appears
// on a dark accent tile in the studio, inside a transparent hairline box in
// the hall's header, and on its own in a browser tab. One painted PNG would
// have to be three, and the three would drift.
import type {CSSProperties} from 'react';

export default function Logo({size=24,style}:{size?:number;style?:CSSProperties}){
  const mask='url(/brand/logo-mask.png) center/contain no-repeat';
  return <span aria-hidden="true" style={{
    display:'inline-block',width:size,height:size,
    background:'currentColor',
    WebkitMask:mask,mask,
    ...style,
  }}/>;
}
