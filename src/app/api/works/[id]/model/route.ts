// Older clients may still request the retired silhouette extrusion.
export function GET(){
  return new Response(null,{status:410,headers:{'Cache-Control':'no-store'}});
}
