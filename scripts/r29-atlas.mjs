// Génère l'atlas local. Aucun réseau ni moteur. Toutes les valeurs viennent des traces.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {margin} from '../web/mujoco/r29.js';
import assert from 'node:assert/strict';
const [base='..',dest='../Atlas.html']=process.argv.slice(2);
const metrics=JSON.parse(fs.readFileSync(base+'/Metriques.json'));
const extra=['Metriques','Mesures-J'].flatMap(f=>JSON.parse(fs.readFileSync(base+'/frontiere/'+f+'.json')).results);
const result=Object.fromEntries([...metrics.results,...extra].map(r=>[r.key,r]));
const chart={};
const read=k=>JSON.parse(gunzipSync(fs.readFileSync(base+(/^[IJ]\//.test(k)?'/frontiere/':'/essais/')+k+'.json.gz')));
const pairs=[
 ['Pic de 40 N · même force','A2/P-r28','H/P','R28 · pas','R29 · automatique','Même effort de 30 puis 40 N à chaque intervalle. Le renforcement commence à 1,80 s, après le décollage de R28.'],
 ['Cible de 33 cm · même ressort','H/S-step','H/S','R29 · pas demandé','R29 · automatique','Le mouvement de la main modifie la force du ressort. Une cible identique ne garantit donc pas un effort identique.'],
 ['Cible de 25 cm · référence','A/F04','M/F04','R26','R29','Les deux partent de la même posture. La stratégie R29 garde les deux pieds chargés.'],
 ['Avancée ou pose sur place','A2/P-place','A2/P-r28','R28 · pose sur place','R28 · avancée','Même préparation et même force. La pose sur place retrouve le calme, mais elle échoue au critère de transport du pas.'],
 ['Lâcher à 1,60 s · F07','A/S16-r26','M/F07','R26','R29','R26 annule la flexion. Le pied gauche se sépare pourtant pendant 1 028,75 ms, dont 503,75 ms annoncées en double appui.'],
 ['Lâcher à 2,20 s · F08','A/S22-r26','M/F08','R26','R29','Après le vol principal de R26, le pied quitte le sol à nouveau pendant 330 ms.'],
 ['Geste réservé · oblique à +10°','V/L23p205-r26','V/L23p205-r29','R26','R29','Même rampe de 0,35 s vers 23 cm. Lâcher à 2,05 s. Les mouvements consécutifs à une chute ne sont jamais comptés comme des pas réussis.'],
 ['Faux départ · 36 cm','E/W-auto','H/W','Prototype E','R29 gelé','Le prototype engage un transfert puis tombe. La correction de la demande dynamique conserve les deux appuis.'],
 ['Annuler le transfert · 40,5 cm','I/5-auto','J/5-cancel','H · retour progressif','J · reprise bilatérale','Le transfert dure 1,25 ms. La variante J reprend directement la station tant que les deux pieds sont chargés et le corps centré. Elle évite la chute, mais dépasse les limites de saturation et de dérive.'],
 ['Annuler le transfert · 41 cm','I/6-auto','J/6-both','H · retour progressif','J · confirmation et reprise','La confirmation conjointe retarde le départ. La reprise bilatérale évite la chute observée avec H. Les deux essais restent rejetés.']
];
for(const [,a,b] of pairs){
 assert.equal(result[a].initialSHA,result[b].initialSHA);
 for(const key of [a,b]){
  if(chart[key])continue;
  const r=result[key];
  const rows=Array.from({length:6},(_,i)=>read(key+'/trace-'+800*(i+1))).flat();
  const series=[];
  for(const x of rows){
   if(x.i%8)continue;
   const points=x.points.filter(p=>[7,10].includes(p.body)&&p.load>.1).map(p=>p.position);
   const xi=x.c.slice(0,2).map((v,i)=>v+x.v[i]*Math.sqrt(Math.max(0,x.c[2])/9.81));
   const m=margin(points,xi);
   series.push([Math.hypot(...x.force),x.loads[10]??0,x.side[10].clear*1000,
     1000*(x.c[0]-rows[0].c[0]),m===-1?null:1000*m,x.tilt*180/Math.PI].map(v=>v==null?null:+v.toFixed(3)));
  }
  chart[key]={series,release:r.spec.release??3.8,verdict:r.report.verdict,fall:r.report.fall.fallenAt,
   sat:r.summary['Saturation continue max ms'],calm:r.report.final.stableMs};
 }
}
const map=[];
for(const cm of [15,25,33]){
 const cells=[];
 for(const a of [-135,-90,-45,0,45,90,135,180]){
  const key='M/'+(!a&&cm<33?(cm===15?'F03':'F04'):'carte'+cm+'_'+a);
  const x=result[key],r=x.report;
  const category=!r.numeric.passed?'?':r.fall.observed?'C':r.passed?r.kind==='pas'?'1':'D':'R';
  const reasons=[...Object.keys(r.violations),...r.reasons].join(', ');
  cells.push({key,cm,a,category,reasons,sat:r.extrema.maxSaturationMs,
   peak:r.extrema.peakForce,calm:r.final.stableMs,fall:r.fall.fallenAt});
 }
 map.push(cells);
}
const validation=metrics.results.filter(r=>r.key.startsWith('V/')).map(r=>[r.key,r.report.verdict,r.report.fall.observed,r.report.kind]);
assert.equal(validation.length,48);
const template=fs.readFileSync(new URL('./r29-atlas.html',import.meta.url),'utf8');
fs.writeFileSync(dest,template.replace('/*DATA*/',()=>JSON.stringify({pairs,chart,map,validation})),{flag:'wx'});
console.log(dest,Object.keys(chart).length,validation.length);
