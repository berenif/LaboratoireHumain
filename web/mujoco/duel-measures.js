// Une lecture de la série à 800 Hz, indépendante des images de la scène.
import {$,dec,put,icon,pressed} from './inspector.js';
import {PREPARE,HZ} from './challenge.js';
import {replayHash} from './duel.js';

const inks=['#ae4e0a','#115bc9'];
const fields={
 traction_N:[1,'N'],gauche_N:[1,'N'],droite_N:[1,'N'],
 avance_mm:[1,'mm'],inclinaison_rad:[180/Math.PI,'°'],vitesse_m_s:[100,'cm/s']
};
const fmt=(n,unit)=>Number.isFinite(n)?dec(n,1)+(unit==='°'?'':' ')+unit:'—';
const endLabel=lane=>lane.fall?'Chute':lane.other?'Autre appui':lane.abort?'Arrêt':lane.recovered?'Stable':'Instable';
const start=PREPARE+1;

export function setupMeasures(show,createTest,download){
 const dialog=$('duel-measures'),plot=$('measure-plot'),choice=$('measure-field'),range=$('measure-seek');
 const address=$('measure-url');
 const left=43,right=13,top=13;
 let world,series,unit,low,high,tick,zoom,first,last,interval;
 $('measure-link').onclick=async()=>{
  const source=world,url=address.value;
  try{
   await navigator.clipboard.writeText(url);
   if(!dialog.open||world!==source)return;
   address.hidden=true;
   put('measure-copied','Lien de relecture copié.');
  }catch{
   if(!dialog.open||world!==source)return;
   address.hidden=false;address.focus();address.select();
   put('measure-copied','Copiez ce lien pour retrouver la manche.');
  }
 };
 const duration=()=>last-first;
 function field(){
  const [scale,label]=fields[choice.value];unit=label;
  first=zoom?Math.max(PREPARE,world.release.tick-HZ):PREPARE;
  last=zoom?world.release.tick+HZ:world.tick;
  range.min=String(first+1);range.max=String(last);
  if(tick<=first||tick>last)tick=world.release.tick;
  series=world.series(choice.value);
  low=high=0;
  for(const rows of series)for(let i=first-PREPARE;i<last-PREPARE;i++){
   const v=rows[i]*=scale;
   if(Number.isFinite(v)){low=Math.min(low,v);high=Math.max(high,v)}
  }
  // Inclure le zéro et laisser un peu de marge au-dessus des pointes.
  if(high===low)high=1;
  const step=10**Math.floor(Math.log10((high-low)/4));
  interval=[1,2,2.5,5,10].find(f=>f*step>=(high-low)/5)*step;
  low=Math.floor(low/interval)*interval;high=Math.ceil(high/interval)*interval;
  draw();
 }
 function draw(){
  if(!world||!dialog.open)return;
  const w=plot.clientWidth,h=plot.clientHeight,r=Math.min(devicePixelRatio,2);
  if(!w||!h)return;
  const bw=Math.round(w*r),bh=Math.round(h*r);
  if(plot.width!==bw||plot.height!==bh){plot.width=bw;plot.height=bh}
  const ctx=plot.getContext('2d'),bottom=h-25;
  ctx.setTransform(bw/w,0,0,bh/h,0,0);
  ctx.clearRect(0,0,w,h);
  const x=t=>left+(w-left-right)*(t-first)/duration();
  const y=v=>bottom-(v-low)/(high-low)*(bottom-top);
  const line=(x1,y1,x2,y2,stroke,width=1)=>{
   ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.beginPath();
   ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  };
  ctx.font='500 11px Inter, Arial, sans-serif';ctx.textBaseline='middle';ctx.fillStyle='#51637b';
  ctx.textAlign='right';
  for(let i=0;i<=Math.round((high-low)/interval);i++){
   const v=low+interval*i;
   line(left,y(v),w-right,y(v),'#dae3ee');
   ctx.fillText(dec(v,Number.isInteger(interval)?0:interval<1?2:1),left-6,y(v));
  }
  const ticks=w<430?4:6;
  for(let i=0;i<=ticks;i++){
   const elapsed=first-PREPARE+duration()*i/ticks,u=x(PREPARE+elapsed);
   line(u,top,u,bottom,'#e6ecf5');
   ctx.textAlign=i===ticks?'right':i===0?'left':'center';
   ctx.fillText(dec(elapsed/HZ,2),u,bottom+14);
  }
  // N'insérer aucun segment à travers une lacune de mesure.
  for(let k=0;k<2;k++){
   let active=false;
   ctx.beginPath();ctx.lineWidth=1.65;ctx.strokeStyle=inks[k];ctx.lineJoin='round';
   ctx.setLineDash(k===0?[5,2]:[]);
   for(let i=first-PREPARE;i<last-PREPARE;i++){
    const v=series[k][i];
    if(!Number.isFinite(v)){active=false;continue}
    const u=x(start+i);
    if(active)ctx.lineTo(u,y(v));else ctx.moveTo(u,y(v));
    active=true;
   }
   ctx.stroke();
  }
  const release=world.release.tick;
  if(tick!==release){
   ctx.setLineDash([3,3]);line(x(tick),top,x(tick),bottom,'#334155');
  }
  ctx.setLineDash([]);line(x(release),top,x(release),bottom,'#008763',1.8);
  const read=series.map(a=>a[tick-start]);
  for(let k=0;k<2;k++){
   const v=read[k];
   if(Number.isFinite(v)){
    ctx.beginPath();ctx.arc(x(tick),y(v),4,0,2*Math.PI);
    ctx.fillStyle=inks[k];ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.stroke();
   }
   put('measure-'+(29+k),fmt(v,unit));
  }
  const t=dec((tick-PREPARE)/HZ,5).replace(/0{1,2}$/,'')+' s';
  put('measure-time',t);
  plot.setAttribute('aria-label',choice.selectedOptions[0].textContent+' · '+t+' · R29 '+fmt(read[0],unit)+' · R30 '+fmt(read[1],unit));
  range.setAttribute('aria-valuetext',t+' depuis la prise');
  range.value=String(tick);
  range.style.setProperty('--fill',100*(tick-first-1)/(duration()-1)+'%');
  const gap=tick-world.at(tick).tick;
  put('measure-gap',gap?'Image disponible '+dec(1000*gap/HZ,2)+' ms avant la mesure.':'Image enregistrée à cet instant.');
 }
 function point(e){
  const box=plot.getBoundingClientRect();
  const f=(e.clientX-box.left-left)/(box.width-left-right);
  tick=Math.min(last,Math.max(first+1,first+Math.round(f*duration())));
  draw();
 }
 plot.onpointerdown=e=>{
  if(e.button===0&&e.isPrimary){plot.setPointerCapture(e.pointerId);point(e)}
 };
 plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))point(e)};
 range.oninput=()=>{tick=Number(range.value);draw()};
 choice.onchange=field;
 function magnify(on){
  zoom=on;
  const btn=$('measure-zoom');
  pressed(btn,on);btn.innerHTML=icon(on?'minus':'plus');
  btn.title=btn.ariaLabel=on?'Voir toute la manche':'Agrandir autour du lâcher (±1 s)';
  field();
 }
 $('measure-zoom').onclick=()=>magnify(!zoom);
 $('measure-drop').onclick=()=>{tick=world.release.tick;draw()};
 $('measure-show').onclick=()=>{
  const frame=world.at(tick);dialog.close();show(frame.tick);
 };
 new ResizeObserver(draw).observe(plot);

 // Les témoins utilisent deux nouveaux mondes. Le joueur peut fermer le
 // panneau à tout moment. Une relecture des courbes ne relance aucun calcul.
 const results=new WeakMap(),progress=$('hold-progress');
 let test,animation;
 function cancel(){
  cancelAnimationFrame(animation);
  test?.dispose();test=null;
 }
 function displayControl(data){
  progress.hidden=true;$('hold-outcome').hidden=false;
  put('hold-status','Forces vérifiées sur les '+world.tick+' intervalles de chaque essai.');
  data.forEach((lane,i)=>{
   const id=29+i;
   put('original-'+id,endLabel(world.lanes[i]));
   put('hold-result-'+id,endLabel(lane));
   put('hold-calm-'+id,dec(lane.quiet/HZ,3)+' s');
   put('hold-air-'+id,dec(1000*lane.separated/HZ,2)+' ms');
  });
  const count=data.filter(l=>l.recovered&&!l.separated).length;
  put('hold-reading',count===2?
   'Les deux témoins sont restés stables sans séparation des pieds. Un pas n’était donc pas indispensable face à ces forces imposées.':
   count===1?'Un des témoins a retrouvé l’équilibre en gardant les deux pieds au sol.':
   'Aucun témoin n’a réussi en gardant les deux pieds au sol. D’autres façons de se stabiliser restent possibles.');
 }
 function compute(){
  if(!dialog.open||!world||$('measure-hold').hidden){cancel();return}
  try{
   test??=createTest(world);
   const stop=performance.now()+12;
   do{test.step()}while(!test.done&&performance.now()<stop);
   progress.value=test.tick/world.tick;
   if(test.done){
    const data=test.results();results.set(world,data);cancel();displayControl(data);
   }else animation=requestAnimationFrame(compute);
  }catch(error){
   cancel();progress.hidden=true;
   put('hold-status','Calcul interrompu. '+error.message);
  }
 }
 function toggle(hold){
  cancel();
  $('measure-hold').hidden=!hold;$('measure-chart').hidden=hold;dialog.scrollTop=0;
  if(hold){
   $('hold-title').focus({preventScroll:true});
   if(results.has(world))displayControl(results.get(world));
   else{
    $('hold-outcome').hidden=true;progress.hidden=false;progress.value=0;
    put('hold-status','Simulation des deux témoins en cours…');
    animation=requestAnimationFrame(compute);
   }
  }
 }
 $('measure-test').onclick=()=>toggle(true);
 $('hold-back').onclick=()=>{toggle(false);draw();$('measure-test').focus()};
 $('hold-csv').onclick=()=>download(results.get(world));
 dialog.addEventListener('close',()=>{if(!dialog.open){cancel();world=series=null}});
 return (duel,initialTick)=>{
  world=duel;
  address.value=location.origin+location.pathname+replayHash(world);
  address.hidden=true;put('measure-copied','');
  tick=Math.max(initialTick,start);
  const cut=world.release,frame=world.at(cut.tick);
  put('measure-intro','Main '+(world.side==='left'?'gauche':'droite')+' · Cible à '+world.cm+
    ' cm · Lâcher '+(cut.auto?'automatique ':'')+'après '+dec((cut.tick-PREPARE)/HZ,5).replace(/0{1,2}$/,'')+' s de traction.');
  for(let i=0;i<2;i++){
   const id=29+i,lane=world.lanes[i],before=frame.lanes[i];
   put('force-'+id,fmt(cut.forces[i],'N'));
   put('air-'+id,before.air?(before.foot===10?'Gauche':'Droit'):'Aucun');
   put('reach-'+id,lane.flight.touch!=null?fmt(lane.flight.advance,'mm'):'—');
   put('angle-'+id,fmt(before.tilt*180/Math.PI,'°'));
   put('calm-'+id,dec(lane.quiet/HZ,3)+' s');
   put('outcome-'+id,endLabel(lane));
  }
  toggle(false);dialog.showModal();dialog.scrollTop=0;magnify(false);
 };
}
