import {catalogue} from './presence-catalog.js';

const unit=x=>Math.min(1,Math.max(0,x));
const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=9999;
const validId=id=>catalogue.has(id);
const proposal=id=>id==='invite'||id==='ritual';
const sameSign=(a,b)=>a.kind===b.kind&&a.body===b.body;
const stamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8.64e15;
const cap=n=>Math.min(9999,n);
const list=(items,size)=>Array.isArray(items)?items.slice(0,size):[];

// Les ajouts à la sauvegarde v1 sont facultatifs. Une suite illisible
// n'empêche pas de retrouver les anciens gestes ou les autres souvenirs.
export function readExperience(data,decodeLesson){
  const routines=[],familiarity={};
  for(const item of list(data?.routines,6)){
    if(!Array.isArray(item?.signs)||item.signs.length<2||item.signs.length>4||
        !count(item.successes)||!stamp(item.at))continue;
    const signs=[];
    for(const sign of item.signs){
      if(!sign||![13,16].includes(sign.body))break;
      const {kind,body}=sign;
      if(kind==='lift'){
        const lesson=decodeLesson(sign);
        if(!lesson)break;
        signs.push({kind,body,arm:lesson.arm,tempo:lesson.tempo});
      }else if(kind==='tap'||kind==='five')signs.push({kind,body});
      else break;
    }
    if(signs.length===item.signs.length)routines.push({signs,successes:item.successes,at:item.at});
  }
  for(const id of catalogue.keys()){
    const item=data?.familiarity?.[id];
    if(!item)continue;
    const {attempts,successes,fatigue}=item;
    if(count(attempts)&&count(successes)&&successes<=attempts&&
        Number.isFinite(fatigue)&&fatigue>=0&&fatigue<=1)familiarity[id]={attempts,successes,fatigue};
  }
  const recent=list(data?.recent,8).filter(validId);
  const proposals=list(data?.proposals,3).filter(validId);
  const achievements=list(data?.achievements,8)
    .filter(x=>validId(x?.id)&&stamp(x.at)&&count(x.score))
    .map(({id,at,score})=>({id,at,score}));
  return {routines,familiarity,recent,proposals,achievements};
}

export function favorites({familiarity,recent}){
  const score=id=>{
    const f=familiarity[id];
    return 2*f.successes+f.successes/f.attempts+recent.filter(k=>k===id).length*.3;
  };
  return Object.keys(familiarity).filter(id=>!proposal(id)&&id!=='practice'&&familiarity[id].successes).sort((a,b)=>score(b)-score(a));
}

export function confidence(life,id){
  const f=life.familiarity[id];
  // La répétition affine la pose, mais même un geste bien connu demande
  // du repos. Les échecs seuls ne suffisent pas à le maîtriser.
  return f?unit(.11*Math.min(3,f.attempts)+.18*f.successes)*(1-.22*f.fatigue):0;
}

export function rememberActivity(life,{kind,id,at,success,signs,score=1,solo}){
  if(!validId(id))return;
  life.changed=true;
  if(kind==='proposal'){
    life.proposals=[id,...life.proposals.filter(k=>k!==id)].slice(0,3);
    return;
  }
  const f=life.familiarity[id]??={attempts:0,successes:0,fatigue:0};
  f.attempts=cap(f.attempts+1);
  f.fatigue=unit(f.fatigue+(success?.23:.12));
  if(!success)return;
  f.successes=cap(f.successes+1);
  // Une proposition suivie d'un jeu constitue une seule réussite commune.
  // Seul le jeu réalisé apporte de la confiance et une ligne de souvenir.
  // S'entraîner seul peut améliorer sa maîtrise, sans créer de souvenir
  // commun ni faire passer son choix pour une préférence du visiteur.
  if(proposal(id)||solo)return;
  life.recent=[id,...life.recent].slice(0,8);
  const t=life.traits;
  t.joy=unit(t.joy+.115*(1-.65*f.fatigue));
  t.trust=unit(t.trust+.055*(1-.7*f.fatigue));
  t.alarm*=.60;
  if(signs?.length>=2&&signs.length<=4){
    const same=life.routines.find(r=>r.signs.length===signs.length&&
      r.signs.every((s,i)=>sameSign(s,signs[i])&&(s.kind!=='lift'||
        s.arm.every((x,j)=>Math.abs(x-signs[i].arm[j])<.31))));
    const routine={signs,at,successes:cap((same?.successes??0)+1)};
    life.routines=[routine,...life.routines.filter(r=>r!==same)].slice(0,6);
  }
  // Une seule ligne par activité. Un record est remplacé par un meilleur,
  // les contacts élémentaires continuent de vivre dans le carnet d'origine.
  const old=life.achievements.find(item=>item.id===id);
  if(!old||score>old.score){
    const record={id,at,score:cap(score)};
    life.achievements=[record,...life.achievements.filter(item=>item!==old)].slice(0,8);
  }
}

export function relaxActivities(life,seconds){
  const decay=Math.exp(-seconds/58);
  for(const id in life.familiarity){
    const f=life.familiarity[id];
    f.fatigue=f.fatigue<.001?0:f.fatigue*decay;
  }
}
