// Photos from an iPhone are often HEIC. Most desktop browsers cannot show
// one and the server cannot read one, so a HEIC photo is turned into a JPEG in
// the browser as soon as it is picked: the preview, the sharpness check,
// recognition and the upload then all see an ordinary JPEG. The converter
// (heic-to, LGPL-3.0, unmodified) is loaded only when a HEIC file arrives.

/** File inputs that take photos: the usual three formats, plus HEIC/HEIF. */
export const photoAccept='image/jpeg,image/png,image/webp,.heic,.heif,image/heic,image/heif';

export const isHeicFile=(file:File)=>/\.(heic|heif)$/i.test(file.name)||/^image\/hei[cf](-sequence)?$/i.test(file.type);

/** The same photo as a JPEG File when it is HEIC; any other file unchanged. */
export async function asJpeg(file:File):Promise<File>{
  if(!isHeicFile(file))return file;
  const {heicTo}=await import('heic-to/next');
  const jpeg=await heicTo({blob:file,type:'image/jpeg',quality:.92});
  return new File([jpeg],file.name.replace(/\.(heic|heif)$/i,'')+'.jpg',{type:'image/jpeg',lastModified:file.lastModified});
}

/** Every file of a picked set, HEIC ones converted; those that fail are reported by name. */
export async function asPhotos(files:File[]):Promise<{photos:File[];failed:string[]}>{
  const photos:File[]=[],failed:string[]=[];
  for(const file of files){
    try{photos.push(await asJpeg(file));}catch{failed.push(file.name);}
  }
  return {photos,failed};
}
