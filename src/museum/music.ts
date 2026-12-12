export const builtInMusic={
  bach:{name:'巴哈｜C 大調前奏曲 BWV 846',file:'bach-prelude.ogg',seconds:163},
  satie:{name:'薩提｜第一號吉諾佩第',file:'satie-gymnopedie.mp3',seconds:187},
  chopin:{name:'蕭邦｜降 E 大調夜曲 Op. 9 No. 2',file:'chopin-nocturne.mp3',seconds:277},
  keys:{name:'晨光琴音',file:'keys.wav',seconds:23},
  bells:{name:'玻璃迴響',file:'bells.wav',seconds:23},
  drift:{name:'靜夜弦波',file:'drift.wav',seconds:23}
} as const;
export type UploadId=`audio-${string}`;
export type TrackId=keyof typeof builtInMusic|UploadId;
export interface UploadedTrack {id:UploadId;name:string}
export interface RoomMusic {track:TrackId;volume:number;loop:boolean}
export const maxAudioBytes=32*1024*1024;
export function isUploadId(value:unknown):value is UploadId{
  return typeof value==='string'&&/^audio-[a-f0-9]{64}$/.test(value);
}
export function validTrack(value:unknown):value is TrackId{
  return typeof value==='string'&&(Object.hasOwn(builtInMusic,value)||isUploadId(value));
}
export function audioFile(id:TrackId){
  return isUploadId(id)?'/api/music/'+id:'/audio/'+builtInMusic[id].file;
}
