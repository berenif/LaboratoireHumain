// Construit les livrables à partir des registres locaux vérifiés. Zéro simulation.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const dest=process.argv[2]||'..',root=dest+'/preuves/';
const read=f=>fs.readFileSync(f),json=f=>JSON.parse(read(f));
const sha=b=>createHash('sha256').update(b).digest('hex');
const series=['B','C','D','E','F','GL','GR','H','V','X'];
const all=[],counts={};
const labels={standard:'R26',station:'Station',transfert:'Transfert',auto:'Décision R28',hold:'Station',transfer:'Transfert',step:'Pas demandé'};
const nf=(x,n=2)=>Number.isFinite(x)?x.toFixed(n).replace('.',','):'—';
const sec=i=>Number.isFinite(i)?i/800:null;
const fields=['Réf.','Main','Entrée','Angle °','Rampe s','Lâcher s','Stratégie','Geste','Verdict','Pic N','Saturation ms','Calme s','Chute s','Dérive porteur mm','Autre pied mm','Marge °','Tronc °','Transfert monde mm','Relatif mm','Freinage monde mm/s','Relatif mm/s','Charge initiale N','Charge finale N','Décharge ms','Garde ms','Avance mm','Réception ms','Travail J','Impulsion X N.s','Impulsion Y N.s','Impulsion Z N.s','Moment max O N.m','Intégrale Mx O N.m.s','Intégrale My O N.m.s','Intégrale Mz O N.m.s','Intégrale Mx CDM N.m.s','Intégrale My CDM N.m.s','Intégrale Mz CDM N.m.s','Pic avant arrêt N','Arrêt s','Audit refusé (intervalles)','Frottement max','Couple max N.m','Motifs','SHA force','SHA état','Porteur évalué','Supplément N','Début s','Durée rampe suppl. s','Début décroissance s'];
const refs=new Map();
for(const name of series){
 const file=root+name+'/registre.json',s=json(file),check=json(root+'relecture/'+name+'.json');
 assert(check.consistent&&check.ledgerSHA===sha(read(file)));
 counts[name]={live:s.physical,runs:s.results.length,predicted:s.predictions,accepted:0,falls:0,numeric:0};
 for(const a of s.results){
   const key=name+'/'+a.id,{report:r,spec:t,metrics:m}=a,{transfer:z,step:g,extrema:e}=r;
   assert(a.complete&&a.physical===4800);
   refs.set(key,a);
   counts[name].accepted+=Number(a.pass);counts[name].falls+=Number(r.fall.observed);counts[name].numeric+=r.numeric.failed;
   const source=t.cm?t.cm+' cm':t.history?'Profil E/H16':t.force+' N'+(t.pulse?' + '+t.pulse[0]+' N':'');
   const label=(t.inverse?'QP · ':'')+labels[t.options?.action??(t.policy==='adaptive'?'auto':t.policy)]+
     (t.retreat?' · '+Math.round(1000*t.retreat)+' mm':'')+(t.lessBack?' · −'+1000*t.lessBack+' mm':'')+
     (t.options?.heel?' · '+nf(t.options.heel):'');
   const problems=[...r.reasons,...r.issues,...Object.keys(r.violations)];
   if(!r.numeric.passed)problems.unshift('audit numérique');
   const row=[key,t.hand==='R'?'D':'G',source,t.deg??0,t.ramp??.5,t.release??3.8,label,r.kind,
     a.pass?'Accepté':r.verdict==='INCONCLUSIVE'?'Indéterminé':'Rejeté',e.peakForce,e.maxSaturationMs,
     r.final.stableMs/1000,sec(r.fall.fallenAt),e.maxDrift,e.maxFreeDrift,e.minROMdeg,e.maxTilt,z.mm,z.relMM,
     z.world?.drop*1000,z.relative?.drop*1000,z.N0,z.N,g.unloadMs,g.clearMs,g.advanceMM,g.receptionMs,
     m.work,...m.impulse,m.moment,...m.angular,...m.aboutCOM,m.peakBeforeStop,sec(a.firstStop?.i),
     r.numeric.failed,e.maxFrictionRatio,e.maxTorqueNm,problems.join(' / '),m.forceSHA,a.finalSHA,r.support===7?'D':'G',...(t.pulse??[null,null,null,null])];
   assert.equal(row.length,fields.length);all.push(row);
 }
}
for(const a of json(root+'D-neuf.json').results){
 const b=refs.get('B/'+a.id);
 if(b)assert.equal(a.finalSHA,b.finalSHA);
}
const write=(name,body)=>fs.writeFileSync(dest+'/'+name,body);
const csv=a=>a.map(v=>'"'+(typeof v==='number'?(Number.isFinite(v)?String(v).replace('.',','):''):String(v??'')).replaceAll('"','""')+'"').join(';');
write('Mesures.csv','\ufeff'+[fields,...all].map(csv).join('\r\n')+'\r\n');
const liveB=Object.values(counts).reduce((s,c)=>s+c.live,0),reset=json(root+'reset/registre.json');
assert(reset.results.every(x=>x.complete));
const browser=['B1','B2','B3'].map(id=>json(dest+'/navigateur/'+id+'/browser.json'));
assert(browser.every(x=>x.errors.length===0));
const a=json(root+'D-neuf.json').physical+json(root+'C-neuf.json').physical;
const nav=browser.reduce((total,x)=>total+x.live,0);
const ledger={series:counts,reproduction:a,suffixes:liveB,reset:reset.physical,browser:nav,
 physical:a+liveB+reset.physical+nav,predictedSubsteps:0};
console.log(ledger);
write('preuves/compteurs.json',JSON.stringify(ledger,null,2));
const readTrace=k=>Array.from({length:6},(_,n)=>JSON.parse(gunzipSync(read(root+k+'/trace-'+800*(n+1)+'.json.gz')))).flat();
const highlights=[];
for(const [prefix,title,ids] of [
 ['H/P10','Force identique · 30 puis 40 N'],['F/HL','Ressort · 33 cm'],['B/','R26 · 25 cm',['D02','D03','D01']],
 ['GL/IL','Réservé · 32,7 cm'],['GL/KL','Contre-exemple · 33,1 cm à −1°'],['V/V10','Miroir décalé · 40 N']
]){
 const keys=(ids??['hold','transfer','auto']).map(s=>prefix+s);
 const runs=keys.map(k=>refs.get(k));
 if(runs[0].spec.force)assert.equal(new Set(runs.map(r=>r.metrics.forceSHA)).size,1);
 const curves=keys.map(k=>{
   const support=refs.get(k).report.support;
   return readTrace(k).filter((_,i)=>i%8===0).map(r=>[Math.hypot(...r.force),
     r.loads[17-support]??0,Math.hypot(...r.v)*1000,r.tilt*180/Math.PI,
     1000*r.side[17-support].clear].map(v=>+v.toFixed(3)));
 });
 highlights.push({title,keys,curves});
}
const plotOptions=['Force à la main (N)','Charge de l’autre pied (N)','Vitesse du centre de masse (mm/s)','Inclinaison du tronc (°)','Garde de l’autre pied (mm)'];
const cols=[0,1,2,3,6,7,8,9,10,11,12,25,27,15,40];
const tableRow=r=>cols.map(j=>j===25&&!refs.get(r[0]).report.step.passed?'—':typeof r[j]==='number'?nf(r[j],j===40?0:j===3?1:[11,12].includes(j)?3:2):r[j]??'—');
const html=`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Laboratoire Humain · Décider de faire un pas</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#163d38;background:#f7f6f1;font:16px/1.5 system-ui,sans-serif}
main{width:min(1360px,94%);margin:0 auto 64px}header{border-bottom:1px solid #becac3;padding:22px 0;letter-spacing:.13em;font-weight:650;font-size:13px}
h1,h2{font:500 clamp(31px,4.2vw,60px)/1.07 Georgia,serif;letter-spacing:-.03em;margin:28px 0 16px}
h2{font-size:32px}p{max-width:85ch}a{color:#10665c}nav,.filters{display:flex;flex-wrap:wrap;gap:12px 23px;align-items:center;margin:15px 0}
.grid{display:grid;grid-template-columns:1.6fr 1fr;gap:24px;align-items:center}
img{width:100%;display:block;border-radius:10px;border:1px solid #d5dad3}
figure{margin:0}figcaption,small{font-size:14px;color:#516b62}figcaption{margin-top:7px}
label{font-weight:550;font-size:14px}select,input{font:inherit;padding:9px;color:inherit;background:white;border:1px solid #b2c5bd;border-radius:7px;max-width:100%}
section{padding:18px 22px;background:#fff;border:1px solid #d5dad3;border-radius:12px;margin:18px 0}
svg{width:100%;display:block}svg text{font:14px system-ui;fill:#516b62}#legend{display:flex;gap:20px;flex-wrap:wrap;font-weight:650;font-size:14px}
table{width:100%;white-space:nowrap;font-variant-numeric:tabular-nums;font-size:14px;border-collapse:collapse}
th,td{text-align:right;border-bottom:1px solid #e4e6e2;padding:10px 12px}th{background:#e8efeb;position:sticky;top:0;z-index:1}
td:first-child,th:first-child{text-align:left;position:sticky;left:0;background:#f3f6f4;font-weight:650}th:first-child{z-index:2}
tbody tr:hover{background:#f9f4e9}.ok{color:#00725e}.no{color:#a0391a}.na{color:#946112}
.wrap{overflow:auto;max-height:520px}#mini{margin-top:13px}#mini th,#mini td{padding:8px}#mini table{font-size:13px}
@media(max-width:900px){.grid{grid-template-columns:1fr}section{padding:13px}figure{max-width:580px}.filters{display:grid;grid-template-columns:1fr}svg text{font-size:20px}}
</style><main><header>LH. &nbsp; LABORATOIRE HUMAIN &nbsp; / &nbsp; R28 &nbsp; · &nbsp; 13 DÉCEMBRE 2026</header>
<h1>Quand le pas aide-t-il à récupérer ?</h1>
<p>À 33 cm droit devant, seul le pas respecte toutes les limites. Les deux témoins restent debout. Sous une traction de 30 N renforcée à 40 N, le transfert seul mène à la chute et la station dépasse la limite de saturation.</p>
<nav><a href="Bilan.md">Lire le bilan</a><a href="Mesures.csv">Toutes les mesures · CSV</a><a href="navigateur/Comparaison.html">Voir les captures</a><a href="preuves/contraintes/D08.svg">Examiner D08</a></nav>
<section><div class="grid"><div>
<div class="filters"><label>Geste<br><select id="case">${highlights.map((x,j)=>'<option value="'+j+'">'+x.title+'</option>').join('')}</select></label>
<label>Mesure<br><select id="metric">${plotOptions.map((x,j)=>'<option value="'+j+'">'+x+'</option>').join('')}</select></label></div>
<div id="legend"></div><svg viewBox="0 0 740 255" id="chart" role="img" aria-label="Courbes en fonction du temps après la saisie"></svg>
<small>Temps depuis la saisie, en secondes. Le trait pointillé indique le lâcher. Le tracé retient une mesure sur huit. Les verdicts utilisent les 800 mesures par seconde.</small></div>
<figure><a href="navigateur/B3/ample-traction.png"><img alt="Vol du pied gauche pendant le glisser à 33 cm" src="navigateur/B3/ample-traction.png"></a><figcaption>Capture indépendante du glisser à la souris en R28 à 33 cm. Pied droit à 399 N, pied gauche déchargé.</figcaption></figure></div>
<div class="wrap" id="mini"></div><p id="note"></p></section>
<h2>Examiner les ${all.length} trajectoires</h2>
<p>Chaque ligne représente six secondes simulées après une station commune de dix secondes. Les essais de développement, les répétitions et les cas réservés sont distingués par série. Un résultat indéterminé garde son défaut d’audit.</p>
<div class="filters"><label>Série <select id="series"><option value="">Toutes</option>${series.map(k=>'<option>'+k+'</option>').join('')}</select></label>
<label>Verdict <select id="status"><option value="">Tous</option><option>Accepté</option><option>Rejeté</option><option>Indéterminé</option></select></label>
<label>Rechercher <input id="search" type="search" placeholder="33 cm, transfert…"></label><strong id="count"></strong></div>
<div class="wrap" id="table"></div>
<p><small>La référence ouvre le journal du cas. Les pics comprennent la période après coupure. La durée de saturation est le maximum continu tous moteurs confondus. La colonne Audit compte les intervalles refusés. L’avance est affichée uniquement si les jalons du pas sont franchis. Les angles positifs vont de +X vers +Y. Les mouvements indiqués comme incomplets ne satisfont pas tous les jalons physiques.</small></p>
</main><script>
const by=id=>document.getElementById(id);
const data=${JSON.stringify(all.map(tableRow))},sets=${JSON.stringify(highlights)};
const head=${JSON.stringify(cols.map(j=>fields[j]))};
function table(el,list){
 by(el).innerHTML='<table><thead><tr>'+head.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+list.map(row=>'<tr>'+row.map((v,j)=>'<td class="'+(j!==6?'':v==='Accepté'?'ok':v==='Rejeté'?'no':'na')+'">'+(j===0?'<a href="preuves/'+v+'/result.json">'+v+'</a>':v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
function filter(){
 const q=by('search').value.toLowerCase(),s=by('series').value,t=by('status').value;
 const list=data.filter(r=>(!s||r[0].split('/')[0]===s)&&(!t||r[6]===t)&&r.join(' ').toLowerCase().includes(q));
 table('table',list);by('count').textContent=list.length+' / '+data.length;
}
function render(){
 const {keys,curves}=sets[+by('case').value],j=+by('metric').value,list=keys.map(k=>data.find(r=>r[0]===k));
 const colors=['#495a91','#c56727','#007965'];
 const points=curves.map(z=>z.map(v=>v[j])),max=Math.max(1,...points.flat()),min=Math.min(0,...points.flat());
 const x=t=>62+109*t,y=v=>210-175*(v-min)/(max-min);
 const labels=colors.map((c,i)=>'<span style="color:'+c+'">━ '+list[i][4]+'</span>');
 by('legend').innerHTML=labels.join('');
 let svg='';
 for(let k=0;k<=4;k++){
   let v=min+k*(max-min)/4;
   svg+='<path d="M62 '+y(v)+'H716" stroke="#d3dcd4"/><text x="54" y="'+(y(v)+4)+'" text-anchor="end">'+v.toLocaleString('fr-FR',{maximumFractionDigits:1})+'</text>';
 }
 for(let k=0;k<=6;k++)svg+='<text x="'+x(k)+'" y="235" text-anchor="middle">'+k+'</text>';
 const release=Number(${JSON.stringify(Object.fromEntries(all.map(r=>[r[0],r[5]])))}[keys[0]]);
 svg+='<path d="M'+x(release)+' 25V210" stroke="#806d5d" stroke-dasharray="4 4"/><text x="'+x(release)+'" y="18" text-anchor="middle">lâcher</text>';
 points.forEach((s,i)=>svg+='<polyline points="'+s.map((v,k)=>x(k/100)+','+y(v)).join(' ')+'" stroke="'+colors[i]+'" fill="none" stroke-width="2.6"/>');
 by('chart').innerHTML=svg;table('mini',list);
 by('note').textContent=keys[0].startsWith('H/')||keys[0].startsWith('V/')?'Même force imposée sur les trois parcours. Les courbes de force se superposent. Le travail change parce que la main se déplace différemment.':'Même déplacement de cible du ressort. Les forces réelles dépendent du mouvement de chaque main.';
}
by('metric').value='1';by('case').onchange=by('metric').onchange=render;
by('search').oninput=by('series').onchange=by('status').onchange=filter;filter();render();
</script></html>`;
write('Comparatif.html',html);
