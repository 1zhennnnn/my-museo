export type WorkId = string;
export type Vec3 = [number, number, number];
export interface Work {
  media?:import('./exhibitMedia.ts').ExhibitMedia[];
  id: WorkId; title: string; english: string; artist: string; date: string;
  kind?:'flat'|'sculpture'; original?:string; medium: string; description: string; image?: string; aspect?: number; source?: string;
  /**
   * Set when `image` is the museum's own open picture rather than the
   * visitor's photo (which `original` still holds): where it came from and
   * under what licence, shown wherever the picture is.
   */
  credit?: string;
  /** Where the visitor saw it. A work may have a museum with no exhibition. */
  museum?: string; exhibition?: string;
  /** The visitor's own note, never written by anything but them. */
  note?: string;
  /** When and where they saw it, as they entered it. Free text, not a date. */
  visited?: string;
  place?: string;
  /**
   * The introduction was drafted by the AI, even if the visitor has edited it
   * since. This is what the "AI 輔助" mark on the detail panel reports — it
   * used to be shown on every work whether or not anything had helped.
   */
  aiIntro?: boolean;
  /** The art movement or school (印象派、浮世繪…), so the catalog can group by it. */
  movement?: string;
  /** 「關於作者」: drafted by the AI, kept only when the visitor saved it. */
  artistBio?: string;
}

/** Works with no museum sit here rather than being hidden. */
export const UNFILED = '尚未分類';
export interface Category { key: string; museum: string; exhibition: string|null; works: Work[] }

/** The image an entrance shows: the first work in the category that has one. */
export function coverOf(category: Category) {
  return category.works.find(w => w.image)?.image;
}

/**
 * The works belonging to one division of the collection — a museum, or one
 * exhibition within it. A gallery and its entrance are described from this, so
 * the count on a doorway is the count of what is actually behind it rather
 * than a number kept in step by hand.
 */
export function worksIn(catalog: Catalog, division: {museum?: string; exhibition?: string}) {
  const {museum, exhibition} = division;
  if (!museum && !exhibition) return [];
  return Object.values(catalog).filter(w =>
    (!museum || (w.museum?.trim() || UNFILED) === museum) &&
    (!exhibition || w.exhibition?.trim() === exhibition));
}

// The collection is divided by the museums and exhibitions the visitor went to,
// which is a different thing from the 3D rooms it may later be hung in.
export function categories(catalog: Catalog): Category[] {
  const groups = new Map<string, Category>();
  for (const work of Object.values(catalog)) {
    const museum = work.museum?.trim() || UNFILED;
    const exhibition = work.exhibition?.trim() || null;
    const key = museum + '\u0000' + (exhibition ?? '');
    let group = groups.get(key);
    if (!group) { group = {key, museum, exhibition, works: []}; groups.set(key, group); }
    group.works.push(work);
  }
  const unfiledLast = (c: Category) => c.museum === UNFILED ? 1 : 0;
  return [...groups.values()].sort((a, b) =>
    unfiledLast(a) - unfiledLast(b) ||
    a.museum.localeCompare(b.museum, 'zh-Hant') ||
    Number(a.exhibition !== null) - Number(b.exhibition !== null) ||
    (a.exhibition ?? '').localeCompare(b.exhibition ?? '', 'zh-Hant'));
}

export const collection: Record<WorkId, Work> = {
  seurat: {
    id: 'seurat', title: '大碗島的星期日下午', english: 'A Sunday on La Grande Jatte — 1884',
    artist: '喬治・秀拉', date: '1884–1886', medium: '油彩、畫布', museum: '芝加哥藝術博物館',
    description: '沿著河岸看過去，散步的人、樹影與水面由細小色點交織而成。可以先從展廳中央看整體構圖，再走近觀察色彩。',
    image: '/art/seurat.jpg', aspect: 1200 / 804, source: 'https://www.artic.edu/artworks/27992',
  },
  fold: {
    id: 'fold', title: '迴環', english: 'Continuum', artist: 'My Museo', date: '2026', medium: '數位雕塑・擬青銅材質',
    description: '一條帶狀曲面扭轉、交疊，留下大小不同的空隙。繞著展示台走一圈，看輪廓如何隨視角改變。此件為展廳自製示範作品，展示尺寸為示意。',
  },
  renoir: {
    id: 'renoir', title: '露臺上的兩姊妹', english: 'Two Sisters (On the Terrace)',
    artist: '皮耶－奧古斯特・雷諾瓦', date: '1881', medium: '油彩、畫布', museum: '芝加哥藝術博物館',
    description: '前景人物的紅帽、花籃與身後的春日景色形成呼應。這件直幅作品保留原圖比例，從正面與側面都能走近觀看。',
    image: '/art/renoir.jpg', aspect: 1200 / 1489, source: 'https://www.artic.edu/artworks/14655',
  },
};

Object.assign(collection, {
  bath:{id:'bath',museum:'芝加哥藝術博物館',title:'沐浴',english:"The Child’s Bath",artist:'瑪麗・卡薩特',date:'1893',medium:'油彩、畫布',description:'從俯視的角度觀察人物、陶盆與布料紋樣。',image:'/art/bath.jpg',aspect:1200/1821,source:'https://www.artic.edu/artworks/111442'},
  wave:{id:'wave',museum:'芝加哥藝術博物館',title:'神奈川沖浪裏',english:'Under the Wave off Kanagawa',artist:'葛飾北齋',date:'約 1830–1833',medium:'彩色木版畫',description:'《富嶽三十六景》中的一幅。',image:'/art/wave.jpg',aspect:1200/823,source:'https://www.artic.edu/artworks/24645'},
  lilies:{id:'lilies',museum:'芝加哥藝術博物館',title:'睡蓮',english:'Water Lilies',artist:'克勞德・莫內',date:'1906',medium:'油彩、畫布',description:'池水、倒影與花朵構成了畫面的層次。',image:'/art/lilies.jpg',aspect:1200/1153,source:'https://www.artic.edu/artworks/16568'},
  paris:{id:'paris',museum:'芝加哥藝術博物館',title:'巴黎街道，雨天',english:'Paris Street; Rainy Day',artist:'古斯塔夫・卡耶博特',date:'1877',medium:'油彩、畫布',description:'從街角看見雨中的巴黎。',image:'/art/paris.jpg',aspect:1200/932,source:'https://www.artic.edu/artworks/20684'},
  bedroom:{id:'bedroom',museum:'芝加哥藝術博物館',title:'臥室',english:'The Bedroom',artist:'文森・梵谷',date:'1889',medium:'油彩、畫布',description:'以家具與牆面的色彩描繪亞爾的房間。',image:'/art/bedroom.jpg',aspect:1200/940,source:'https://www.artic.edu/artworks/28560'}
});
export type Catalog=Record<string,Work>;
export function isFlat(w:Work){return w.kind ? w.kind==='flat' : Boolean(w.image);}
