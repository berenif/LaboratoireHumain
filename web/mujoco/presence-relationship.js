// Un symbole par contact terminé. La lettre suffit pour rechercher une
// répétition. Seuls les rituels reconnus conservent les angles à rejouer.
import {catalogue} from './presence-catalog.js';

const cap=n=>Math.min(9999,n);
const bounded=(n,min,max,base)=>Number.isFinite(n)&&n>=min&&n<=max?n:base;
const count=n=>Number.isInteger(n)?bounded(n,0,9999,0):0;
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8.64e15;
const list=(items,limit)=>Array.isArray(items)?items.slice(0,limit):[];
const symbol=({kind,body})=>kind==='stroke'?'c':kind==='lift'?(body===13?'D':'G'):(body===13?'d':'g');
const pattern=signs=>signs.map(symbol).join('');
const personal=['walk','return','rise','handshake','lift','reunion','soloBall','soloPair','soloMirror'];
const valid=id=>catalogue.has(id)||personal.includes(id);
const validKey=key=>typeof key==='string'&&/^[cdgDG]{2,4}$/.test(key);
const rounded=n=>Math.round(n*10000)/10000;

function measured(sign,decodeLesson){
  if(sign?.kind==='stroke'&&sign.body===2)return {kind:'stroke',body:2};
  if(![13,16].includes(sign?.body))return;
  const {kind,body}=sign;
  if(kind==='tap')return {kind,body};
  if(kind!=='lift')return;
  const lesson=decodeLesson?decodeLesson(sign):sign;
  if(lesson)return {kind,body,arm:lesson.arm.map(rounded),tempo:rounded(lesson.tempo)};
}

export function readRelationship(data,decodeLesson){
  const r=data?.relationship;
  const records={},responses={},candidates=[],rituals=[];
  for(const [id,item] of Object.entries(r?.records??{})){
    if(!valid(id)||!stamp(item?.first)||!stamp(item.at)||!count(item.best))continue;
    records[id]={first:item.first,at:item.at,best:item.best};
  }
  for(const id of catalogue.keys()){
    const item=r?.responses?.[id];
    if(item)responses[id]={accepted:count(item.accepted),declined:count(item.declined),ignored:count(item.ignored)};
  }
  for(const item of list(r?.rituals,6)){
    if(!validKey(item?.key)||!stamp(item.first)||!stamp(item.at)||count(item.seen)<2||
        !Array.isArray(item.signs)||item.signs.length!==item.key.length)continue;
    const signs=item.signs.map(s=>measured(s,decodeLesson));
    if(!signs.every(Boolean)||pattern(signs)!==item.key||rituals.some(t=>t.key===item.key))continue;
    rituals.push({key:item.key,signs,first:item.first,at:item.at,seen:item.seen,
      reunions:count(item.reunions),gap:Math.min(count(item.gap),4)});
  }
  for(const item of list(r?.candidates,24)){
    if(validKey(item?.key)&&!candidates.some(c=>c.key===item.key)&&!rituals.some(t=>t.key===item.key))
      candidates.push({key:item.key,gap:Math.min(count(item.gap),4)});
  }
  // Les anciennes sauvegardes ne connaissent parfois que le dernier record.
  for(const item of list(data?.achievements,8)){
    const {id,at,score}=item??{};
    if(catalogue.has(id)&&stamp(at)&&count(score))records[id]??={first:at,at,best:score};
  }
  return {confidence:bounded(r?.confidence,0,1,0),pace:bounded(r?.pace,.75,1.35,1),
    quiet:bounded(r?.quiet,0,300,0),samples:count(r?.samples),responses,candidates,rituals,records};
}

export function record(r,id,score,at){
  if(!valid(id)||!Number.isFinite(score)||score<=0)return;
  const old=r.records[id];
  if(!old||old.best<score)r.records[id]={first:old?.first??at,at,best:cap(score)};
}

function rank(ritual){
  return 3*ritual.reunions+ritual.seen+.3*ritual.key.length;
}

export function favoriteRitual(r){
  return r.rituals.reduce((best,item)=>!best||rank(item)>rank(best)?item:best,null);
}

// Aucune recherche dans les 800 pas/s. À la fin du geste, essayer les
// trois suffixes possibles. Le compteur « gap » empêche de réutiliser un
// contact dans deux occurrences du même motif (ex. DGD dans DGDGD).
export function observeFree(r,{signs,seconds,at}){
  const pace=Math.min(1.35,Math.max(.75,seconds/.52));
  r.pace+=.22*(pace-r.pace);
  r.samples=cap(r.samples+1);
  for(const item of [...r.candidates,...r.rituals])item.gap=Math.min(4,item.gap+1);
  const trail=pattern(signs);
  for(let size=2;size<=trail.length;size++){
    const key=trail.slice(-size);
    const known=r.rituals.find(t=>t.key===key);
    const match=known??r.candidates.find(t=>t.key===key);
    if(!match){
      r.candidates.unshift({key,gap:0});
      if(r.candidates.length>24)r.candidates.pop();
      continue;
    }
    if(match.gap<size)continue;
    r.candidates=r.candidates.filter(t=>t!==match);
    const ritual={key,signs:signs.slice(-size).map(s=>measured(s)),seen:cap((known?.seen??1)+1),
      first:known?.first??at,at,reunions:known?.reunions??0,gap:0};
    // Un salut de quatre signes ne crée pas six souvenirs. Préserver
    // néanmoins une petite suite déjà pratiquée ensemble à son retour.
    const distinct=r.rituals.filter(t=>t!==known&&(t.reunions||t.seen>ritual.seen||!key.includes(t.key)));
    if(!known&&distinct.some(t=>t.key.includes(key)))continue;
    r.rituals=[ritual,...distinct].sort((a,b)=>rank(b)-rank(a)).slice(0,6);
  }
}

export function responseWeight(r,id){
  const f=r.responses[id];
  return f?(1+.5*f.accepted)/(1+.33*f.accepted+1.5*f.declined+.72*f.ignored):1;
}

export function response(r,id,reply){
  if(!catalogue.has(id)||!['accepted','declined','ignored'].includes(reply))return;
  const f=r.responses[id]??={accepted:0,declined:0,ignored:0};
  f[reply]=cap(f[reply]+1);
  r.quiet=reply==='accepted'?0:Math.min(300,45+22*f.declined+12*f.ignored);
}
