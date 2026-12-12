// VIVERSE serves an upload from wherever it likes (and iframes it), so every
// path in the static build must be relative to index.html. Next writes them
// from the site root ("/_next/…", "/atrium/…"); this rewrites them in place.
import {readdirSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {join,relative,sep} from 'node:path';
const out=process.argv[2]??'out-viverse';
const dirs='_next|atrium|models|galleries|materials|fonts|audio|journal|postcard|art|decoders|brand|licenses|works|media';
const walk=d=>readdirSync(d).flatMap(f=>{const p=join(d,f);return statSync(p).isDirectory()?walk(p):[p];});
let changed=0;
for(const file of walk(out)){
  if(!/\.(html|js|css|txt|json)$/.test(file))continue;
  const before=readFileSync(file,'utf8');
  let after;
  if(file.endsWith('.css')){
    // A stylesheet's url() is relative to the stylesheet itself.
    const up=relative(join(file,'..'),out).split(sep).join('/')||'.';
    after=before.replace(new RegExp(`url\\((['"]?)/(${dirs})/`,'g'),`url($1${up}/$2/`);
  }else{
    after=before
      .replace(new RegExp(`(["'\`(=])/(${dirs}|icon\\.png)(?=[/"'\`?])`,'g'),'$1./$2')
      .replace(/\\u002F_next\//g,'.\\u002F_next/');
  }
  if(after!==before){writeFileSync(file,after);changed++;}
}
console.log('relative paths in',changed,'files');
