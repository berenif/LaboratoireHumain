// Note de lecture en anglais de la campagne publiée. Les constats rédigés
// à la main sont liés aux journaux vérifiés. Voir docs/mujoco/mouvement.md.
import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {chromium} from 'playwright';
import {gestureJobs,readReport} from './movement-report.mjs';
import {evidenceDir,verifyEvidence} from './verify-movement-evidence.mjs';

const [out='outputs/Recovery.pdf',dir=evidenceDir]=process.argv.slice(2);
const get=name=>readReport(join(dir,name));
const json=name=>JSON.parse(read(join(dir,name+'.json')));
const before=get('avant'),after=get('apres'),guard=json('frontiere').comparison;
const historic=json('comparaison');
const validation=json('validation'),gaps=json('ecarts');
assert.equal(after.report.records.sha256,'9ada2a369f598011748b4d2ae6b8717b944f2e2f9b7dc5abc2a28586bac5e3b5');
assert.equal(validation.before.records.sha256,'3b0b5f9579f83fdd3834094e248cd4cc216e6f9fbc61877da7bc247100e24e1f');
assert.equal(validation.after.records.sha256,'d681cd94df8e011e1cf96e31ee8df082b215debc971b072bc5862e51426ebcc5');
const font=read(new URL('../web/dist/vendor/inter.woff2',import.meta.url)).toString('base64');
const num=(x,f=0)=>x==null?'—':x.toLocaleString('en-US',{minimumFractionDigits:f,maximumFractionDigits:f});
const ms=s=>s==null?'—':(1000*s).toLocaleString('en-US',{maximumFractionDigits:2});
const change=(a,b)=>`${a} <span class="arrow">→</span> ${b}`;
const style=`
 @page{size:A4 landscape;margin:0}
 @font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:100 900}
 *{margin:0;padding:0;box-sizing:border-box}
 :root{--ink:#142945;--sub:#425d76;--accent:#164bcc;--green:#006e61;--warn:#a3360d;--line:#cbdbe7;--wash:#eef5fb}
 body{color:var(--ink);font:450 16px/1.45 Inter,sans-serif;letter-spacing:-.017em;font-variant-numeric:tabular-nums;print-color-adjust:exact}
 section{position:relative;break-after:page;width:1122px;height:793px;padding:32px 50px 0}
 section:last-child{break-after:auto}
 header,footer,.flex{display:flex;align-items:center;justify-content:space-between}
 header{font-size:14px;margin-bottom:20px}
 header strong{display:flex;align-items:center;gap:10px;letter-spacing:-.04em;font-size:17px}
 header svg{color:var(--accent)}
 header small,h3,.label{text-transform:uppercase;font-size:12px;line-height:1.4;font-weight:740;letter-spacing:.105em;color:var(--accent)}
 footer{position:absolute;bottom:24px;left:50px;right:50px;padding-top:11px;border-top:1px solid var(--line);font-size:12px;color:var(--sub);font-weight:540}
 footer b{color:var(--ink)}
 h1{font-size:41px;line-height:1.16;font-weight:710;letter-spacing:-.047em;margin-bottom:9px}
 .lead{font-size:18px;color:var(--sub);line-height:1.43;margin-bottom:21px}
 .arrow{color:#668099;font-weight:490}
 b,strong{font-weight:690}
 p{color:var(--sub)}
 p b{color:var(--ink)}
 .green{color:var(--green)}
 .warn{color:var(--warn)}
 .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:18px;margin-bottom:20px}
 .stat{border-top:2px solid var(--line);padding-top:10px}
 .stat:first-child{border-color:var(--accent)}
 .stat .large{font-size:34px;font-weight:695;line-height:1.18;letter-spacing:-.05em;margin-bottom:4px}
 .stat span.green{font-weight:730}
 .stat p{font-size:14.2px;font-weight:530}
 .scenes{display:grid;grid-template-columns:1fr 1fr;gap:2px;background:var(--line);border:1px solid var(--line);border-radius:11px;overflow:hidden}
 figure{position:relative}
 figure img{width:100%;height:257px;display:block;object-fit:cover}
 figcaption{position:absolute;left:16px;right:16px;top:13px;display:flex;align-items:center;gap:9px;font-size:14.3px;color:var(--ink)}
 figcaption b{font-size:15.6px}
 figcaption span:last-child{margin-left:auto;font-weight:680;color:#a53a0d}
 .caption{margin-top:10px;font-size:14px;line-height:1.45}
 .decision{display:grid;grid-template-columns:170px 1fr;gap:16px;margin-top:20px;padding:16px 19px;background:var(--wash);border-left:4px solid var(--accent);align-items:start;font-size:15px}
 .decision b{font-size:16px}
 table{border-collapse:collapse;width:100%;font-size:15px}
 td,th{text-align:right;padding:6px 10px;white-space:nowrap}
 tr>*:first-child{text-align:left}
 thead{border-top:1.6px solid var(--ink);border-bottom:1.3px solid var(--line)}
 tbody tr{border-bottom:1px solid #dee7ee}
 th{font-size:13.6px;font-weight:640;color:var(--sub)}
 tr:nth-child(even){background:#f6f9fc}
 .notes{display:grid;grid-template-columns:1fr 1fr;gap:36px;margin-top:22px}
 .notes article{border-top:2px solid var(--line);padding-top:12px}
 article p{font-size:15.5px}
 h2{font-size:19.5px;line-height:1.3;letter-spacing:-.028em;font-weight:690;margin-bottom:6px}
 code{font:540 .94em 'DejaVu Sans Mono',monospace;color:var(--ink);letter-spacing:-.04em}
 .matrix{display:block;width:94%;height:auto;margin:2px auto 0}
 .dense td{padding:4px 9px}
 section:last-child .kpis{margin-bottom:14px}
 section:last-child .notes{margin-top:15px;gap:28px}
 section:last-child .notes p{font-size:15px}
 section:last-child .notes article{padding-top:9px}
 section:last-child .decision{margin-top:14px;padding:11px 15px}
 .losses{margin-bottom:16px}
 .losses img{height:234px;object-position:center 63%}
 .small{font-size:14px}
 .small td{padding:5.6px 9px}
 .risk{margin-top:15px;font-size:15px;line-height:1.43}
`;
function sheet(n,title,lead,tag,body,source){
 return `<section><header><strong><svg width="23" height="23" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 1h6L6 16h5l-2 6H0zM15 2h6l-2 6h-6zm-3 9h6l-4 11H8zM19 14h5l-2.5 8h-5z"/></svg>Laboratoire Humain</strong><small>${tag}</small></header>
  <main><h1>${title}</h1><p class="lead">${lead}</p>${body}</main>
  <footer><span>${source}</span><b>Movement &amp; recovery　 /　 0${n}</b></footer></section>`;
}
function table(labels,rows,cl=''){
 const tr=(a,t)=>'<tr>'+a.map(v=>'<'+t+'>'+v+'</'+t+'>').join('')+'</tr>';
 return `<table class="${cl}"><thead>${tr(labels,'th')}</thead><tbody>${rows.map(row=>tr(row,'td')).join('')}</tbody></table>`;
}
const stat=(number,label)=>`<div class="stat"><div class="large">${number}</div><p>${label}</p></div>`;
const note=(head,body)=>`<article><h2>${head}</h2><p>${body}</p></article>`;
const green=s=>`<b class="green">${s}</b>`;
const warn=s=>`<b class="warn">${s}</b>`;

async function scenes(browser,loss=false){
 const screen=await browser.newPage({offline:true,viewport:{width:1280,height:760},deviceScaleFactor:2});
 const errors=[];
 screen.on('pageerror',err=>errors.push(err.message.slice(0,150)));
 screen.on('request',r=>{if(!/^(data|blob):/.test(r.url()))errors.push(r.url().slice(0,90))});
 const filename=loss?'pertes.html':'rattrapages.html';
 await screen.setContent(read(join(dirname(out),filename),'utf8'),{timeout:90000});
 await screen.waitForSelector('#play:enabled',{timeout:90000});
 assert.equal(await screen.locator('#identity code').first().textContent(),loss?'validation/176':'turns/2');
 assert.equal(await screen.locator('#seek').inputValue(),loss?'937':'115');
 const force=loss?'35 N · +Y':'45 N · +Y';
 assert.deepEqual(await screen.locator('.force').allTextContents(),[force,force]);
 const [revision,inputs]=await screen.evaluate(()=>{
  const d=JSON.parse(document.querySelector('#data').textContent);
  return [d.revision,d.inputs];
 });
 assert.equal(revision,after.report.revision);
 assert.equal(inputs,loss?validation.inputsSHA256:after.report.inputsSHA256);
 const images=await screen.locator('canvas').evaluateAll(list=>list.map(c=>c.toDataURL()));
 await screen.close();
 assert.equal(images.length,2);
 assert(images.every(img=>img.length>20000));
 assert.deepEqual(errors,[]);
 return images;
}

function summary(images,verdict){
 const {direct:d,turnsAndMirrors:t}=historic;
 const figure=(i,caption)=>`<figure><img alt="Mannequin 900 ms after the turn" src="${images[i]}">
   <figcaption>${caption}<span>45 N · +Y</span></figcaption></figure>`;
 return sheet(1,'Recovery under continuous force',
  'On the historical set, V2 kept all 198 original unassisted passes and recovered 63 more. In 62 of those 63, the mannequin regained stable double support before the push ended.',
  'V1 + V2　 /　 Engineering assessment',
  `<div class="kpis">
   ${stat(change(d.before.passed,green(d.after.passed)),'Unassisted passes out of 280')}
   ${stat(change(d.before.falls,green(d.after.falls)),'Falls across all 280 gestures')}
   ${stat(change(t.before.falls,green(t.after.falls)),'Turn and mirror falls · goal ≤ 46')}
   ${stat('0 N','Largest direct force error')}
  </div>
  <div class="scenes">${figure(0,'<b>Original</b>'+warn('Fall'))}${figure(1,'<b>Adaptive</b>'+green('Pass'))}</div>
  <p class="caption"><b>900 ms after the turn.</b> The same 45 N push turns +90° after 250 ms and continues for another 3 s. The arrows show the applied force. With V2, the left foot took load at 149 ms and the right at 240 ms. This was the one new pass where stable support began at release.</p>
  <div class="decision"><b>V2 is on by default</b><p>${verdict}</p></div>`,
  'Historical gesture set　 /　 Direct mode　 /　 Replay frame from turns/2　 /　 MuJoCo WASM 3.17.0 at 800 Hz');
}

function highlights(){
 const rows=gestureJobs('highlights').map(({id,job})=>{
  const [a,b]=[before,after].map(g=>g.rows.find(t=>t.id===id&&!t.assist));
  const [event]=b.movement.turns;
  const place=e=>e.foot[0].toUpperCase()+'　'+ms(e.time-job.delay);
  const outcome=t=>t.ok?green('Pass'):t.measurement.fall?warn('Fall'):'Fail';
  return [ms(job.delay)+' ms',job.to>0?'+90°':'−90°',outcome(a),outcome(b),
   ...event.placements.map(place),ms(event.stableSupportS),
   change(...[a,b].map(t=>num(t.movement.physical.peakSlipMm,2)))];
 });
 const t=guard.initialTiming;
 return sheet(2,'Eight quarter turns at 45 N',
  'V2 passed all eight turns. The original controller fell in five. For both turns at 2,300 ms, the left foot landed after 23.75 ms. The direction then determined which foot stepped next.',
  'Historical set　 /　 Contact timing',
  table(['Turn delay','Angle','Original','Adaptive','Foot 1 · ms','Foot 2 · ms','Stable · ms','Peak slip · mm'],rows)+
  `<p class="caption"><b>Reading the table.</b> V2 times start at the turn. L and R mark left and right foot loading. One foot can take load twice. Stable support can return in place. Slip is the largest distance a loaded foot slides in 0.5 s, original → adaptive.</p>
  <div class="notes">
  ${note('How close was landing?',`Of ${t.planned} turns during a step, ${t.matched} had a measured landing. Contact came ${num(-1000*t.meanErrorS,2)} ms early on average. Mean absolute error was ${num(1000*t.meanAbsErrorS,2)} ms. Seven of 50 early swings landed within 65 ms.`)}
  ${note('Why keep the 65 ms boundary?',`Widening the guard to 85 ms cut passes from ${guard.standard.passed} to ${guard.buffered.passed} in eight historical cases near the boundary. One case drifted 51.19 mm and another fell. Validation used 65 ms.`)}
  </div>`,
  'Source　 /　 avant, apres and frontiere　 /　 65 ms sensitivity cases differ from the eight highlighted turns');
}


// Libellés anglais de la grille déjà vérifiée. Conserver les cases et
// totaux originaux, en traduisant uniquement les textes de la figure.
function englishMatrix(){
 let svg=read(join(dir,'delais.svg'),'utf8');
 for(const [fr,en] of [
  ['Résultat des 582 virages selon le délai','Results by turn delay for all 582 trials'],
  ['Six séries de 97 quarts de tour. Les huit points noirs signalent les répétitions. La colonne de droite donne les réussites initiales puis adaptatives.','Six series of 97 turns. Black dots mark repeated inputs. The last column shows passes for the original and adaptive controllers.'],
  ['Virages sous effort continu','Quarter turns under continuous force'],
  ['Résultat du geste complet à force égale, par délai avant le quart de tour. Une case représente 25 ms.','Columns give the turn delay in milliseconds. Each cell compares two full trials with the same force.'],
  ['Délai en ms. Les points noirs indiquent les huit gestes déjà connus. Réussites par ligne sur 97, du contrôle initial à l’adaptatif.','Black dots mark the eight repeated inputs. The last column shows passes out of 97 for the original and adaptive controllers.'],
  ['Réussites conservées','Both passed'],['Gains','Gained'],['Pertes','Lost'],['Deux échecs','Neither passed'],
  ['>Cap<','>Turn<'],['>Réussites<','>Passes<'],
 ]){
  assert(svg.includes(fr),'Libellé inattendu · '+fr);
  svg=svg.replaceAll(fr,en);
 }
 return svg.replace('<svg ','<svg class="matrix" ');
}

function sweep({direct:d,unseen:u}){
 return sheet(3,'A separate test at 25 ms intervals',
  `Across all 582 matched turns, passes rose from ${d.before.passed} to ${d.after.passed} and falls dropped from ${d.before.falls} to ${d.after.falls}. The controller was frozen before this sweep. Eight inputs exactly repeated the highlighted turns.`,
  'Validation　 /　 100 to 2,500 ms',
  englishMatrix()+`<div class="notes">
   ${note('The 574 new inputs',`Passes rose from <b>${u.before.passed} to ${u.after.passed}</b> and falls dropped from <b>${u.before.falls} to ${u.after.falls}</b>. V2 gained ${u.gained.length} passes and lost ${u.lost.length}. It prevented ${u.avoidedFalls.length} falls and introduced ${u.newFalls.length}. A failed stop can occur without a fall.`)}
   ${note('What this sweep covers',`The push turns from +X to +Y or −Y and lasts three more seconds. Each run ends four seconds after release. Nearby delays sample the same gait and are correlated.`)}
  </div>`,
  'Source　 /　 validation.csv and delais.svg　 /　 The eight repeats matched their historical trajectories and verdicts');
}

function failures(images){
 const rows=validation.lostCases.map(t=>{
  const x=gaps.repeatedFoot.find(r=>r.id===t.id);
  const seq=x.commands.map(d=>d.foot==='right'?'R':'L').join(' · ');
  return [t.id.split('/')[1],t.forceN+' N',t.angleDeg>0?'+90°':'−90°',ms(t.delayS),
   ms(t.estimatedLandingS),ms(t.afterLandingS),seq,warn(ms(x.fallAfterTurnS))];
 });
 const pose=(i,label)=>`<figure><img alt="Case 176 during the original 35 N push" src="${images[i]}">
  <figcaption>${label}<span>35 N · +Y</span></figcaption></figure>`;
 return sheet(4,'Three new falls after early redirection',
  'In each lost pass the push turned toward the supporting foot. V2 issued four consecutive corrections to the original swing foot. Only one other trial showed this pattern, and both controllers fell in it.',
  'Validation　 /　 Lost passes',
  `<div class="scenes losses">${pose(0,'<b>Original</b>'+green('Pass'))}${pose(1,'<b>Adaptive</b>'+warn('Fall'))}</div>`+
  table(['Case','Force','Turn','Delay','Predicted','Contact','Commands','Fall'],rows)+
  `<p class="caption"><b>Case 176 at +2,385 ms.</b> The arrow shows the applied force. All table times are in milliseconds. Delay starts at the push. Predicted landing, measured contact and fall times start at the turn. R and L denote commands, which can outnumber actual contacts.</p>
  <p class="risk"><b>Two contacts arrived 25 ms early.</b> Rounding put case 360 just above 65 ms and cases 200 and 201 just below. A difference smaller than one physics interval allowed redirection in case 360. The timing rule and repeated steps warrant a test on fresh inputs.</p>`,
  'Source　 /　 validation.json and ecarts.json　 /　 Open pertes.html to inspect the three replays at 200 Hz');
}

function quality(){
 const u=validation.unseen,m=u.changedBothPassed;
 const row=(name,key,mult=1,digits=2)=>{
  const v=m[key],val=x=>num(mult*x,digits);
  assert.equal(v.pairs,m.trials);
  return [name,val(v.meanBefore),val(v.meanAfter),val(v.medianDelta),v.increased,v.decreased];
 };
 const labels=['Measure','Original mean','V2 mean','Median change','Higher','Lower'];
 const measures=[
  row('Peak loaded slip · mm','peakSlipMm'),
  row('Total loaded slip · mm','loadedSlipMm'),
  row('Motor saturation · %','saturationFraction',100),
  row('Stable support · ms','stableSupportS',1000,1),
  row('Quiet after release · ms','quietAfterS',1000,1),
  row('Arm–leg correlation','armLegCorrelation',1,3),
  row('Minimum joint margin · °','minMarginRad',180/Math.PI,3),
  row('RMS joint jerk · rad/s³','rmsJerkRadS3',1,0),
 ];
 return sheet(5,'What changed when both trials passed',
  'On the 574 new inputs, mean peak slip dropped from 86.78 to 37.78 mm as fewer trials ended in falls. Of 176 passes shared by both versions, 151 trajectories were identical. This table isolates the other 25.',
  'Validation　 /　 Movement quality',
  table(labels,measures,'small')+
  `<p class="caption">Changes are V2 minus original. Higher and lower count trials. Saturation covers the whole trial including release. Its change is in percentage points. A negative margin means a soft joint limit was crossed. Contact impacts affect unfiltered jerk.</p>
  <div class="notes">
  ${note('Six faster transfers cost more slip','On six +90° turns under 45 N in double support, mean stable support time fell from 2,211 to 544 ms. Mean loaded slip rose from 93 to 179 mm and saturation rose from 21.86% to 24.51%. All six increased on both measures.')}
  ${note('Slower support in the other 19','Mean loaded slip fell slightly, from 102 to 100 mm. Stable support took 81 ms longer on average. Arm–leg correlation fell from 0.390 to 0.208. Correlation alone cannot establish how closely a movement resembles human gait.')}
  </div>`,
  'Source　 /　 validation.csv and ecarts.json　 /　 These two subgroups were identified after validation');
}

function phases(){
 const {report,rows}=get('periodes');
 const ids=new Set(gaps.changedBothPassed.doubleSupport45NPlus90.ids);
 const six=rows.filter(r=>ids.has(r.id));
 const lost=report.results.byOutcome.lost.windows;
 const all=report.results.byOutcome.unseen.windows;
 assert.equal(six.length,6);
 const labels=['0–250 ms','250–830 ms','830–3,000 ms','3,000–7,000 ms'];
 const styles=['#435e79','#007365'];
 const parts=[
  '<svg style="display:block;width:100%" viewBox="0 0 1022 303" role="img" aria-label="Mean slip and motor saturation in six successful transfers at 45 newtons">',
  '<rect x=".5" y=".5" width="1021" height="302" rx="13" fill="white" stroke="#cbdbe7"/>',
  '<rect x="1" y="237" width="1020" height="56" fill="#f1f6fa"/>',
  '<path d="M1 237H1021" stroke="#afc7d9" stroke-dasharray="5 3"/>',
 ];
 const label=(x,y,str,size=14,weight=520,color='#142945',align='start')=>{
  parts.push(`<text x="${x}" y="${y}" font-size="${size}" text-anchor="${align}" fill="${color}" font-weight="${weight}">${str}</text>`);
 };
 label(20,30,'Six successful +90° turns in double support at 45 N',18.5,690);
 for(const [idx,name] of ['Original','Adaptive'].entries()){
  const x=798+idx*105;
  parts.push(`<rect x="${x}" y="18" width="15" height="13" rx="2" fill="${styles[idx]}"/>`);
  label(x+22,30,name,14,630);
 }
 label(20,63,'Time since turn',14,630,'#425d76');
 label(182,63,'Loaded slip in the period · mm',14,630,'#425d76');
 label(613,63,'Time with a motor at its limit · %',14,630,'#425d76');
 let total=0,early=0;
 for(let i=0;i<4;i++){
  const y=76+i*55;
  label(20,y+22,labels[i],15,600);
  if(i===3)label(20,y+39,'After release',12,570,'#425d76');
  for(const [idx,side] of ['before','after'].entries()){
   const ws=six.map(row=>row[side].windows[i+1]);
   const mean=f=>ws.reduce((a,b)=>a+f(b),0)/ws.length;
   const slip=mean(w=>w.loadedSlipMm);
   const sat=100*mean(w=>w.saturationTicks/(w.toTick-w.fromTick));
   total+=idx?slip:-slip;
   if(i<2)early+=idx?slip:-slip;
   for(const [x,v,scale] of [[182,slip,5.35],[613,sat,3.05]]){
    const top=y+idx*19,w=v*scale;
    parts.push(`<rect x="${x}" y="${top}" width="${w}" height="13" rx="1" fill="${styles[idx]}"/>`);
    label(x+w+7,top+12,num(v,2),14,660,styles[idx]);
   }
  }
 }
 parts.push('</svg>');
 const impact=100*early/total;
 const post=lost[4].loadedSlipMm;
 const postFraction=100*post.delta/lost.reduce((a,b)=>a+b.loadedSlipMm.delta,0);
 const activeSaturation=side=>all.slice(1,4).reduce((s,w)=>s+(w.toTick-w.fromTick)*w.saturationFraction[side],0)/24;
 return sheet(6,'When motors reached their limits',
  `In the three seconds of force after each turn, average saturation rose from ${num(activeSaturation('before'),2)}% to ${num(activeSaturation('after'),2)}% across all 574 new inputs. The original controller spent more time waiting for release after a fall. On the 176 shared passes, both averaged 44.3%.`,
  'Validation　 /　 Time since the turn',
  parts.join('')+
  `<p class="caption">Each bar is a mean over the six transfers. A time interval counts once even if several motors reach their limits. The push ends at 3,000 ms. The windows differ in length. Slip is the distance accumulated by both loaded feet in each window.</p>
  <div class="notes">
  ${note('An early cost on successful turns',`The first 830 ms account for <b>${num(impact,1)}% of the extra slip</b> in the six transfers. Every interval in the first 250 ms had at least one motor at its limit. The largest increases were at the shoulders, then at the right hip and trunk.`)}
  ${note('A later cost on the three new falls',`In these three trials, V2 slipped less in the first 830 ms. <b>${num(postFraction)}% of the extra slip</b> came after release, when mean slip rose from ${num(post.before,1)} to ${num(post.after,1)} mm. The four seconds after release include attempts to get back up.`)}
  </div>`,
  'Source　 /　 periodes.csv　 /　 Six transfers and three lost passes are distinct groups');
}

function methods(stats,validation){
 const sum=historic.direct.after.requestedTicks+validation.direct.after.requestedTicks;
 const v=validation.direct.before.trials;
 const original=before.report.revision.slice(0,7),adaptive=after.report.revision.slice(0,7);
 const audited=`<div class="kpis">
  ${stat(num(stats.walking)+' / '+num(stats.walking),'Walking and stopping trials passed')}
  ${stat('280 / 280','Assisted passes in both versions')}
  ${stat(num(stats.observerPairs),'Identical observer on/off pairs')}
  ${stat(num(sum),'Direct gesture intervals per version')}
 </div>`;
 return sheet(7,'How to check the results',
  'MuJoCo integrated the floating base and solved contacts at 800 Hz. V2 changed motor targets and posture weights while retaining the existing torque constraints and GetUp.',
  'Reproduction　 /　 Scope and limits',
  audited+table(['Check','What was compared','Result'],[
   ['Original revision 636b5ca','18 gesture logs and 3 walking logs against the archive','All matched'],
   ['V2 switched off vs V1','All 560 gesture measurements, trajectories and verdicts','Identical'],
   ['Observer on vs off','State, commands, external and actuator forces at each step','Identical'],
   ['Paired validation','Pre-turn trajectories on all '+v+' pairs, then a full rerun','All matched'],
   ['Direct force','Three components through release, even during a fall','0 N error'],
   ['GetUp in the browser','10,200 steps, then 4,000 more in the same world','No reset'],
  ],'dense')+`<div class="notes">
   ${note('What V1 can measure',`V1 measures loading, slip and gait timing. Two simulated cycles verified joint comparison at 101 points per same-foot cycle. <b>Human-reference error is unavailable</b> without human motion data.`)}
   ${note('What V2 can change',`Load and capture error guide steps, torso and arms. V2 defers late corrections. Recovery ends after four steps or 830 ms, or earlier on release, stable support, reset or GetUp.`)}
  </div>
  <div class="decision"><b>Verify locally</b><p>Run <code>npm ci</code> and <code>npm run verify:movement</code> in the V2 source directory. See <code>docs/evidence/mouvement/</code> for CSV files, per-trial JSONL logs and SHA-256 fingerprints.</p></div>`,
  `Node 24.22.3 on Linux x64　 /　 V1 ${original}　 /　 V2 ${adaptive}　 /　 800 Hz · 1.25 ms per interval`);
}

function makePages(images,lost,stats){
 const decision='On 574 new turns, V2 raised passes from 179 to 504 but introduced three falls. Some passes had more foot slip. Turn off adaptive recovery to compare with the original controller.';
 return [summary(images,decision),highlights(),sweep(validation),failures(lost),quality(),phases(),methods(stats,validation)];
}

async function print(){
 const stats=verifyEvidence(dir,true);
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
 try{
  const pages=makePages(await scenes(browser),await scenes(browser,true),stats);
  const page=await browser.newPage({offline:true,viewport:{width:1123,height:794}});
  await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8">
   <title>Recovery under continuous force · Laboratoire Humain</title><style>${style}</style>
   <body>${pages.join('')}</body></html>`);
  await page.emulateMedia({media:'print'});
  const margins=await page.evaluate(async()=>{
   await document.fonts.ready;
   return [...document.querySelectorAll('section')].map(el=>{
    const {top}=el.querySelector('footer').getBoundingClientRect();
    const {bottom}=el.querySelector('main').lastElementChild.getBoundingClientRect();
    return [Math.floor(top-bottom),el.clientWidth-el.scrollWidth];
   });
  });
  console.log('Marges du contenu avant le pied de page et débordements horizontaux',margins);
  assert(margins.every(([v,h])=>v>=10&&h===0),'Débordement sur une page');
  const pdf=await page.pdf({printBackground:true,preferCSSPageSize:true,tagged:true,outline:true});
  writeFileSync(out,pdf,{flag:'wx'});
  console.log(out);
 }finally{await browser.close()}
}
await print();
