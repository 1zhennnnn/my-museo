import designs from './galleryDesigns.json' with {type:'json'};

export type GalleryTemplate=keyof typeof designs;
export const referenceIds=Object.keys(designs) as GalleryTemplate[];
export function isGalleryTemplate(value:unknown):value is GalleryTemplate {
  return typeof value==='string' && Object.hasOwn(designs,value);
}
export function galleryDesign(template?:string) {
  return designs[isGalleryTemplate(template)?template:'paintings'];
}
