import {createHash} from 'node:crypto';
import {database} from './exhibition.ts';
import type {UploadedTrack,UploadId} from '../museum/music.ts';

export function uploadedTracks(owner:string):UploadedTrack[]{
  return database().prepare('SELECT id,name FROM music WHERE owner=? ORDER BY name,id').all(owner)
    .map(r=>({id:r.id as UploadId,name:String(r.name)}));
}
export function audioMetadata(owner:string,id:string){
  return database().prepare('SELECT mime,length(data) AS size FROM music WHERE owner=? AND id=?').get(owner,id);
}
export function audioSlice(owner:string,id:string,start:number,end:number){
  return database().prepare('SELECT substr(data,?,?) AS bytes FROM music WHERE owner=? AND id=?')
    .get(start+1,end-start+1,owner,id)?.bytes as Uint8Array|undefined;
}
export function storeMusic(owner:string,name:string,mime:string,data:Buffer):UploadedTrack{
  const id:UploadId=`audio-${createHash('sha256').update(data).digest('hex')}`;
  const row=database().prepare('INSERT INTO music(owner,id,name,mime,data) VALUES(?,?,?,?,?) ON CONFLICT(owner,id) DO NOTHING')
    .run(owner,id,name,mime,data);
  if(row.changes)return {id,name};
  return {id,name:String(database().prepare('SELECT name FROM music WHERE owner=? AND id=?').get(owner,id)!.name)};
}

// Read atom boundaries so cover art or compressed samples containing the word
// "vide" do not make a valid M4A appear to contain a video track.
function mp4Children(data:Buffer,start:number,end:number,type:string){
  const matches:{start:number;end:number}[]=[];
  for(let i=start;i+8<=end;){
    let length=data.readUInt32BE(i),header=8;
    if(length===1){
      if(i+16>end)return [];
      length=Number(data.readBigUInt64BE(i+8));header=16;
    }else if(length===0)length=end-i;
    if(length<header||length>end-i)return [];
    if(data.toString('ascii',i+4,i+8)===type)matches.push({start:i+header,end:i+length});
    i+=length;
  }
  return matches;
}
function audioOnlyMp4(data:Buffer){
  const handlers=mp4Children(data,0,data.length,'moov')
    .flatMap(b=>mp4Children(data,b.start,b.end,'trak'))
    .flatMap(b=>mp4Children(data,b.start,b.end,'mdia'))
    .flatMap(b=>mp4Children(data,b.start,b.end,'hdlr'))
    .map(b=>data.toString('ascii',b.start+8,Math.min(b.start+12,b.end)));
  return handlers.includes('soun')&&!handlers.includes('vide')&&data.includes('mp4a');
}
export function soundType(data:Buffer){
  if(data.length<16)return null;
  const tag=(a:number,b:number)=>data.toString('latin1',a,b);
  if(tag(0,4)==='RIFF'&&tag(8,12)==='WAVE'&&data.indexOf('fmt ',12)>=12&&data.indexOf('data',12)>=12)return 'audio/wav';
  if(tag(0,4)==='OggS'&&(data.subarray(0,256).includes('OpusHead')||data.subarray(0,256).includes(Buffer.from('\x01vorbis','latin1'))))return 'audio/ogg';
  if(tag(4,8)==='ftyp'&&audioOnlyMp4(data))return 'audio/mp4';
  let i=0;
  if(tag(0,3)==='ID3'){
    for(let k=6;k<10;k++)if(data[k]>127)return null;
    i=10+data[6]*2097152+data[7]*16384+data[8]*128+data[9]+(data[3]===4&&(data[5]&16)?10:0);
  }
  if(i+4<data.length&&data[i]===255&&(data[i+1]&224)===224&&(data[i+1]&6)===2&&
    (data[i+1]&24)!==8&&(data[i+2]&12)!==12&&(data[i+2]>>4)!==15)return 'audio/mpeg';
  return null;
}
export function audioRange(header:string,size:number):[number,number]|null{
  const m=/^bytes=(\d*)-(\d*)$/.exec(header);
  if(!m||(!m[1]&&!m[2]))return null;
  const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
  const end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
  return start<=end&&start<size?[start,end]:null;
}
