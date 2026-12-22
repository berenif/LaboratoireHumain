// Une paire exportée contient les bilans pour lecture, mais seuls les
// réglages de départ et les commandes entrent dans une nouvelle simulation.
import {makeTerrain} from './terrain.js';
import {LiveGesture as PadGesture} from './live-session.js';

const format='laboratoire-humain/coordination-v1',hz=800;

export function comparisonFile(tape,terrain,pair){
 return JSON.stringify({format,morphology:'reference',tape,terrain:terrain??null,results:pair.map(r=>r.report)},null,2)+'\n';
}

// Reprendre le calendrier du disque, même pour une commande au premier pas.
// Un fichier .geste.json décrit une intention, sans choix de contrôleur.
function fromGesture(gesture,adaptive){
 const onset=gesture.startTick,release=onset+gesture.ticks;
 const changes=onset?[{tick:0,kind:'idle',adaptive,vector:null}]:[];
 for(const {tick,force} of gesture.changes)
  changes.push({kind:'pad',assist:false,adaptive,tick:onset+tick,start:tick===0,vector:force});
 changes.push({tick:release,kind:'idle',start:true,adaptive,vector:null});
 return {hz,...(gesture.body==='compact'?{morphology:gesture.body}:{}),yaw:0,onset,end:release+4*hz,changes};
}

function check(valid,message='Journal de commandes invalide.'){
 if(!valid)throw Error(message);
}
function point(a){
 check(Array.isArray(a)&&a.length===3&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<1e6));
 return a;
}
function commands(data){
 check(data?.hz===hz,'Un enregistrement à 800 Hz est requis.');
 const {yaw,onset,end,relative,changes}=data;
 const release=end-4*hz;
 check([0,37,90,180].includes(yaw));
 check(relative===undefined||typeof relative==='boolean');
 check(Number.isSafeInteger(end)&&Number.isSafeInteger(onset)&&onset>=0&&onset<release);
 check(Array.isArray(changes)&&changes.length>=2&&changes.length<=end);
 const clean=[];
 let lastStart=null,released=false;
 for(const entry of changes){
  check(entry&&typeof entry==='object');
  const {tick,kind,start,adaptive,vector}=entry;
  const prev=clean.at(-1);
  check(Number.isSafeInteger(tick)&&(prev?tick>prev.tick:tick===0)&&tick<end);
  check(typeof adaptive==='boolean'&&(typeof start==='boolean'||!tick&&kind==='idle'&&start===undefined));
  check(start||kind===(prev?.kind??'idle'));
  if(tick===release)released=kind==='idle'&&start&&prev?.kind!=='idle';
  if(tick>release)check(released&&kind==='idle'&&!start&&prev.adaptive!==adaptive);
  const action={tick,kind,adaptive,vector};
  if(start!==undefined)action.start=start;
  if(entry.interaction!==undefined){
   check(['limb-v1','limb-v2','limb-v3'].includes(entry.interaction)&&kind==='drag'&&start&&entry.body>=5&&entry.body<=16);
   action.interaction=entry.interaction;
  }
  if(kind==='idle'){
   check(vector===null);
  }else{
   if(start)lastStart=tick;
   const length=Math.hypot(...point(vector));
   if(kind==='pad'){
    check(vector[2]===0&&length>0&&length<=45+1e-10);
    check(typeof entry.assist==='boolean'&&(start||prev.assist===entry.assist));
    action.assist=entry.assist;
   }else{
    check(['push','drag','grab'].includes(kind));
    if(start||kind==='push'){
     check(Number.isInteger(entry.body)&&entry.body>0&&entry.body<=16);
     action.body=entry.body;
    }
    if(kind==='push'){
     check(length>0&&length<=120+1e-10&&typeof entry.held==='boolean');
     check(start||prev.body===entry.body&&prev.held===entry.held);
     action.held=entry.held;
    }else if(start){
     action.local=point(entry.local);
     check(Math.hypot(...action.local)<=1);
     if(!relative||kind==='grab'||entry.origin!==undefined)action.origin=point(entry.origin);
    }
   }
  }
  clean.push(action);
 }
 check(lastStart===onset&&released,
  'Le début de l’effort ou les quatre secondes après le lâcher manquent.');
 const tape={hz,yaw,onset,end,changes:clean};
 if(data.morphology!==undefined){
  check(['reference','compact'].includes(data.morphology),'Corps inconnu.');
  tape.morphology=data.morphology;
 }
 if(data.waiting===true){
  check(yaw===0&&!relative);
  tape.waiting=true;
 }
 if(relative!==undefined)tape.relative=relative;
 return tape;
}

export function readComparison(text,adaptive=true){
 let data;
 try{data=JSON.parse(text)}catch{throw Error('Le fichier JSON est illisible.')}
 if(data?.format!==format&&!(data?.format===undefined&&data?.tape&&Array.isArray(data.results))){
  const gesture=PadGesture.parse(text);
  check(gesture,'Choisissez une paire A/B ou un geste du disque valide.');
  return {tape:fromGesture(gesture,adaptive),terrain:null,gesture:true};
 }
 const tape=commands(data.tape);
 let terrain=null;
 if(data.terrain!==null){
  const t=data.terrain;
  check(t&&typeof t.id==='string'&&Number.isInteger(t.value)&&typeof t.surface==='string','Terrain manquant ou invalide.');
  // Recréer exclusivement les formes de l’atelier. Ignorer les libellés,
  // dimensions et volumes éventuellement ajoutés au fichier.
  terrain=makeTerrain(t.id,t.value,t.surface);
  if(!terrain.blocks.length&&terrain.surface==='normal')terrain=null;
 }
 check(!tape.waiting||!terrain);
 return {tape,terrain,gesture:false};
}
