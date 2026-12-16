// Un fichier pour le navigateur. Garder les modules ES séparés, y compris
// le chargement différé de GetUp. Seules les lectures de ressources changent.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,posix} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const bytes=path=>readFileSync(resolve('web/dist',path));
const text=path=>bytes(path).toString('utf8');
const url=(type,b)=>'data:'+type+';base64,'+Buffer.from(b).toString('base64');
const js=code=>url('text/javascript',code);
const archive=['vendor/mujoco.wasm','humanoid.xml','courbe.geste.json','quart-de-tour.geste.json','virage-45.geste.json',
 ...['student.bin','reference.json','getup-v1.json','weak-final.json'].map(n=>'getup-assets/'+n)];
const packed=archive.map(name=>{
 const content=gzipSync(bytes(name),{level:9}).toString('base64');
 return '<script id="lh-'+name+'" type="application/octet-stream">'+content+'</script>';
});
const imports={'lh/assets':js(`
export async function resource(url){
 const id='lh-'+new URL(url,'lh:///').pathname.slice(1);
 const el=document.getElementById(id);
 if(!el)throw Error('Ressource absente du fichier · '+id);
 const compressed=Uint8Array.from(atob(el.textContent),ch=>ch.charCodeAt(0));
 // WebKit peut refuser la lecture d’un Blob quand le réseau est coupé.
 const stream=new Response(compressed).body.pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream);
}
export async function mujoco(){
 const wasm=await resource('vendor/mujoco.wasm');
 return {wasmBinary:new Uint8Array(await wasm.arrayBuffer()),locateFile:name=>name};
}
`)};
function modulePath(file){
 const key='lh/'+file;
 if(Object.hasOwn(imports,key))return key;
 assert(!file.startsWith('..')&&file.endsWith('.js'));
 imports[key]='';
 let source=text(file);
 if(file==='engine.js'){
  assert(source.includes('await loadMujoco()'));
  source="import {mujoco} from 'lh/assets';\n"+source.replace('await loadMujoco()','await loadMujoco(await mujoco())');
 }
 if(file==='app.js'){
  const target="new URL('./getup-assets/',import.meta.url)";
  assert(source.includes(target));
  source=source.replace(target,"new URL('lh:///getup-assets/')");
 }
 if(file==='inspector.js'){
  assert(source.includes('icons.svg#'));
  source=source.replaceAll('icons.svg#','#lh-');
 }
 if(!file.startsWith('vendor/')&&source.includes('fetch('))
  source="import {resource as fetch} from 'lh/assets';\n"+source;
 // Seuls les imports JS relatifs du paquet vérifié sont embarqués.
 source=source.replace(/(\bfrom\s*|\bimport\s*(?:\(\s*)?)(['"])(\.{1,2}\/[^'"]+\.js)\2/g,
  (_,keyword,q,path)=>keyword+q+modulePath(posix.join(posix.dirname(file),path))+q);
 imports[key]=js(source);
 return key;
}
const entry=modulePath('app.js');
const notices=['credits.txt','LICENSE-MuJoCo.txt','vendor/inter-LICENSE.txt','vendor/lucide-LICENSE.txt','vendor/three-LICENSE.txt']
 .map(name=>name+'\n\n'+text(name)).join('\n\n');
const mark=url('image/svg+xml',bytes('mark.svg'));
const icons=text('icons.svg').replace('<svg ','<svg width="0" height="0" aria-hidden="true" style="position:absolute" ')
 .replaceAll('<symbol id="','<symbol id="lh-');
const css=text('mvp.css').replace('vendor/inter.woff2',url('font/woff2',bytes('vendor/inter.woff2')));
const html=text('index.html')
 .replace('<meta charset="utf-8">',`<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="connect-src 'none'">`)
 .replaceAll('"mark.svg"','"'+mark+'"')
 .replace(/<link rel="preload"[^>]+>/,'')
 .replace('<link rel="stylesheet" href="mvp.css">',()=>'<style>'+css+'</style>')
 .replace('<body>',()=>'<body>'+icons)
 .replace('href="credits.txt" target="_blank"','href="'+url('text/plain;charset=utf-8',notices)+'" download="Laboratoire-Humain-licences.txt"')
 .replace('<script type="module" src="app.js"></script>',()=>packed.join('\n')+'\n<script type="importmap">'+JSON.stringify({imports})+
  '</script>\n<script type="module">import "'+entry+'";</script>');
assert(html.includes('<script type="importmap">')&&html.includes('id="lh-vendor/mujoco.wasm"'));
assert(!html.includes('src="app.js"')&&!html.includes('href="mvp.css"'));
const hash=createHash('sha256').update(html).digest('hex');
mkdirSync('outputs',{recursive:true});
export const offlinePath=resolve('outputs','LaboratoireHumain-'+hash.slice(0,12)+'.html');
try{writeFileSync(offlinePath,html,{flag:'wx'})}
catch(e){if(e.code!=='EEXIST'||readFileSync(offlinePath,'utf8')!==html)throw e}
console.log(offlinePath);
