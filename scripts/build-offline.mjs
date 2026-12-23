// Un fichier pour le navigateur. Garder les modules ES séparés, y compris
// le chargement différé de GetUp. Seules les lectures de ressources changent.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {dataModule,includeModule} from './embedded-modules.mjs';

const bytes=path=>readFileSync(resolve('web/dist',path));
const text=path=>bytes(path).toString('utf8');
const url=(type,b)=>'data:'+type+';base64,'+Buffer.from(b).toString('base64');
const archive=['vendor/mujoco.wasm','humanoid.xml','courbe.geste.json','quart-de-tour.geste.json','virage-45.geste.json',
 'cmu-validation.json.gz',
 ...['student.bin','reference.json','getup-v1.json','weak-final.json'].map(n=>'getup-assets/'+n)];
const packed=archive.map(name=>{
 const content=gzipSync(bytes(name),{level:9}).toString('base64');
 return '<script id="lh-'+name+'" type="application/octet-stream">'+content+'</script>';
});
const imports={'lh/assets':dataModule(`
function decode(text){
 // Éviter la création d’un tableau de plusieurs millions de caractères
 // lors du premier mouvement. Garder le repli pour les anciens mobiles.
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(text);
 const raw=atob(text),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return bytes;
}
export async function resource(url){
 const id='lh-'+new URL(url,'lh:///').pathname.slice(1);
 const el=document.getElementById(id)??(window.frameElement?.id==='adjacent-room'&&parent.document.getElementById(id));
 if(!el)throw Error('Ressource absente du fichier · '+id);
 const compressed=decode(el.textContent);
 // WebKit peut refuser la lecture d’un Blob quand le réseau est coupé.
 const stream=new Response(compressed).body.pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream);
}
export async function mujoco(){
 const wasm=await resource('vendor/mujoco.wasm');
 return {wasmBinary:new Uint8Array(await wasm.arrayBuffer()),locateFile:name=>name};
}
`)};
function transform(file,source){
 if(file==='engine.js'||file==='live-session.js'){
  assert(source.includes('await loadMujoco()'));
  source="import {mujoco} from 'lh/assets';\n"+source.replace('await loadMujoco()','await loadMujoco(await mujoco())');
 }
 if(file==='app.js'||file==='presence.js'){
  const target="new URL('./getup-assets/',import.meta.url)";
  assert(source.includes(target));
  source=source.replace(target,"new URL('lh:///getup-assets/')");
 }
 if(['inspector.js','presence.js','presence-journal.js','presence-guide.js'].includes(file)){
  assert(source.includes('icons.svg#'));
  source=source.replaceAll('icons.svg#','#lh-');
 }
 if(!file.startsWith('vendor/')&&source.includes('fetch('))
  source="import {resource as fetch} from 'lh/assets';\n"+source;
 return source;
}
const entries=[includeModule(imports,'app.js',transform),includeModule(imports,'presence.js',transform)];
const notices=['credits.txt','LICENSE-MuJoCo.txt','vendor/inter-LICENSE.txt','nunito-LICENSE.txt','vendor/lucide-LICENSE.txt','vendor/three-LICENSE.txt']
 .map(name=>name+'\n\n'+text(name)).join('\n\n');
const mark=url('image/svg+xml',bytes('mark.svg'));
const icons=text('icons.svg').replace('<svg ','<svg width="0" height="0" aria-hidden="true" style="position:absolute" ')
 .replaceAll('<symbol id="','<symbol id="lh-');
// Un seul exemplaire du moteur, des données et de la carte d'importation.
// Le document voisin est inerte jusqu'à l'ouverture de la seconde pièce.
const first=process.argv.includes('--presence')?1:0;
function build(room,assets){
 const style=room?'presence.css':'mvp.css';
 const css=text(style).replace(/(?:vendor\/inter|nunito)\.woff2/g,name=>url('font/woff2',bytes(name)));
 return text(room?'presence.html':'index.html')
 .replace('<meta charset="utf-8">',`<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="connect-src 'none'">`)
 .replace(/src="(playroom|mitten)\.webp"/g,(_,name)=>'src="'+url('image/webp',bytes(name+'.webp'))+'"')
 .replaceAll('"mark.svg"','"'+mark+'"')
 .replaceAll('icons.svg#','#lh-')
 .replace('href="presence.html"','href="#presence"')
 .replace('href="index.html"','href="#atelier"')
 .replace(/<link rel="(?:module)?preload"[^>]+>/g,'')
 .replace('<link rel="stylesheet" href="'+style+'">',()=>'<style>'+css+'</style>')
 .replace('<body>',()=>'<body>'+icons)
 .replace('href="credits.txt" target="_blank"','href="'+url('text/plain;charset=utf-8',notices)+'" download="Laboratoire-Humain-licences.txt"')
 .replace(/<script type="module" src="(?:app|presence)\.js"><\/script>/,()=>assets+
  '\n<script type="module">import "'+entries[room]+'";</script>');
}
const room=JSON.stringify(build(1-first,'<!-- lh-imports -->')).replaceAll('<','\\u003c');
const html=build(first,packed.join('\n')+'\n<script type="importmap">'+JSON.stringify({imports})+
 '</script>\n<script type="application/json" id="lh-room">'+room+'</script>');
assert(html.includes('<script type="importmap">')&&html.includes('id="lh-vendor/mujoco.wasm"'));
assert(!html.includes('src="app.js"')&&!html.includes('href="mvp.css"'));
const hash=createHash('sha256').update(html).digest('hex');
mkdirSync('outputs',{recursive:true});
export const offlinePath=resolve('outputs',(first?'Presence-':'LaboratoireHumain-')+hash.slice(0,12)+'.html');
try{writeFileSync(offlinePath,html,{flag:'wx'})}
catch(e){if(e.code!=='EEXIST'||readFileSync(offlinePath,'utf8')!==html)throw e}
console.log(offlinePath);
