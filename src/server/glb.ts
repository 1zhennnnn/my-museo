// What a GLB must be before it is stored as a work's model: one binary glTF 2.0
// file with its buffers and pictures inside, at least one mesh and scene, and
// only extensions supported by the exhibit viewer.
const supported=new Set(['KHR_draco_mesh_compression','KHR_materials_emissive_strength','KHR_texture_transform','KHR_materials_unlit','KHR_mesh_quantization']);
export function isPlainGlb(bytes:Buffer){
  if(bytes.length<28||bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length||bytes.toString('ascii',16,20)!=='JSON')return false;
  try{
    const json=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
    return Boolean(json.meshes?.length&&json.scenes?.length)&&
      (json.extensionsRequired??[]).every((e:string)=>supported.has(e))&&
      [...(json.buffers??[]),...(json.images??[])].every((r:{uri?:string})=>!r.uri);
  }catch{return false;}
}
