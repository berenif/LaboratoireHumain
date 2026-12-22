import {$,all,dec,pressed,put} from './inspector.js';
import {LiveGesture as PadGesture} from './live-session.js';

const seconds=tick=>String(tick/800).replace('.',',')+' s';
// Le haut de ce cadran est l'avant du mannequin au départ, indépendamment
// de la caméra. Les points montrent les demandes, jamais le trajet du corps.
const tip=([x,y])=>[-y,-x].map(v=>+v.toFixed(3));

function preview(input){
 const slider=$('gesture-timepoint'),changes=input.changes;
 const path=[];
 let peak=0;
 const stride=Math.ceil(changes.length/256);
 for(const [i,{force}] of changes.entries()){
  peak=Math.max(peak,Math.hypot(...force));
  if(!(i%stride)||i===changes.length-1)path.push('M'+tip(force).join(' ')+'h.01');
 }
 $('gesture-trail').setAttribute('d',path.join(''));
 put('loaded-summary',seconds(input.ticks)+' · '+dec(peak,1)+' N au maximum');
 slider.max=input.ticks;
 slider.value=0;
 let index;
 function display(){
  const t=slider.valueAsNumber;
  // Une consigne dure jusqu'au changement suivant. Ne pas interpoler
  // un virage brutal, même si les points sont éloignés sur le cadran.
  let a=0,b=changes.length;
  while(a+1<b){
   const k=Math.floor((a+b)/2);
   if(changes[k].tick<=t)a=k;
   else b=k;
  }
  index=a;
  const released=t===input.ticks;
  const force=released?[0,0]:changes[index].force,[x,y]=tip(force);
  $('gesture-vector').setAttribute('d','M0 0L'+x+' '+y);
  $('gesture-tip').setAttribute('cx',x);
  $('gesture-tip').setAttribute('cy',y);
  const angle=(360+Math.atan2(force[1],force[0])*180/Math.PI)%360;
  const demand=released?'Lâcher · 0 N':dec(Math.hypot(...force),1)+' N · '+dec(Math.round(angle*10)%3600/10,1)+'°';
  put('gesture-demand',demand);
  put('gesture-position',seconds(t)+' / '+seconds(input.ticks));
  slider.style.setProperty('--fill',100*t/input.ticks+'%');
  slider.setAttribute('aria-valuetext',seconds(t)+' · '+demand);
 }
 slider.oninput=display;
 slider.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  const tick=changes[index].tick;
  slider.value=e.key==='ArrowRight'?changes[index+1]?.tick??slider.max:
    slider.valueAsNumber>tick?tick:changes[index-1]?.tick??0;
  display();
 };
 display();
}

export function setupGestures(start){
 const dialog=$('walk-setup'),file=$('gesture-file'),button=$('open-gesture');
 const fixed=$('choose-fixed'),disk=$('choose-gesture'),choices=$('gesture-choices');
 const timing=$('gesture-start');
 timing.onchange=()=>put('gesture-advice',+timing.value<160?
  'Le mannequin est encore en l’air. Avec aide, le disque attend les appuis. Un geste très court peut finir avant la poussée.':
  'Le mannequin repart de face. Un virage brusque sans aide peut provoquer une chute.');
 let input=null,version=0,last=button;
 function switchTo(form){
  version++;
  input=null;
  file.value='';
  pressed(fixed,form);
  pressed(disk,!form);
  $('walk-form').hidden=!form;
  choices.hidden=form;
  $('loaded-gesture').hidden=true;
  const slider=$('gesture-timepoint');
  slider.oninput=slider.onkeydown=null;
  put('load-gesture-note','');
  dialog.scrollTop=0;
 }
 fixed.onclick=()=>switchTo(true);
 disk.onclick=()=>switchTo(false);
 dialog.addEventListener('close',()=>switchTo(true));
 $('unload-gesture').onclick=()=>{switchTo(false);last.focus()};
 function show(source,name,gesture){
  input=gesture;
  last=source;
  put('gesture-name',name);
  preview(input);
  // Les départs du banc sont disponibles en un geste. Garder aussi
  // l'instant exact d'un fichier importé, même entre ces repères.
  const ticks=new Set([0,1200,1600,3200,7200,gesture.startTick]);
  timing.replaceChildren(...[...ticks].sort((a,b)=>a-b).map(tick=>
   new Option(tick?'Après '+seconds(tick):'Immédiat',String(tick))));
  timing.value=String(gesture.startTick);
  timing.onchange();
  choices.hidden=true;
  $('loaded-gesture').hidden=false;
  dialog.scrollTop=0;
  $('load-assisted').focus({preventScroll:true});
 }
 async function load(source,name,read){
  const request=++version;
  put('load-gesture-note','Lecture du geste…');
  let text;
  try{text=await read()}catch{text=''}
  if(request!==version||!dialog.open)return;
  const gesture=PadGesture.parse(text);
  if(!gesture){
   put('load-gesture-note',source===button?'Geste invalide. Choisissez un fichier JSON exporté depuis le disque.':'Cet exemple est indisponible.');
   return;
  }
  show(source,name,gesture);
 }
 for(const sample of all('[data-gesture]')){
  sample.onclick=()=>load(sample,sample.querySelector('strong').textContent,async()=>{
   const response=await fetch('./'+sample.dataset.gesture+'.geste.json');
   if(!response.ok)throw Error('Exemple introuvable');
   return response.text();
  });
 }
 button.onclick=()=>file.click();
 file.onchange=()=>{
  const source=file.files[0];
  if(!source)return;
  file.value='';
  if(source.size>16*1024*1024){
   version++;
   put('load-gesture-note','Le fichier dépasse la limite de 16 Mio.');
   return;
  }
  load(button,source.name,()=>source.text());
 };
 for(const [id,assist] of [['load-assisted',true],['load-direct',false]]){
  $(id).onclick=()=>{
   const gesture=input.withStart(+timing.value);
   dialog.close();
   start(null,gesture,assist);
  };
 }
 // Un fragment transporte une consigne du disque, sans URL à télécharger.
 // Comme pour un fichier, l’utilisateur garde la main sur le lancement.
 return (text,configure)=>{
  const local=text instanceof PadGesture;
  const gesture=local?text:text&&PadGesture.parse(text);
  if(!gesture)return;
  configure();
  switchTo(false);
  show(button,local?'Dernier geste du disque':'Geste du lien',gesture);
 };
}
