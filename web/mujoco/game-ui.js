import {$,dec,put} from './inspector.js';
import {gameCue,HZ,PREPARE,LIMIT} from './challenge.js';

const best=new Map();
const seconds=t=>t===null?'—':dec(t,3)+' s';
const outcome={
 win:['Pas récupéré','Le mannequin est resté debout.'],
 fall:['Chute','Le mannequin a perdu l’équilibre.'],
 short:['Pas trop court','Le pied s’est déplacé de moins de 30 mm.'],
 early:['Lâcher trop tôt','Attendez la réception du pied.'],
 timeout:['Temps écoulé','Lâcher automatique, sans record.'],
 unsteady:['Encore en mouvement','Le calme final n’est pas acquis.']
};
export function recordResult(g){
 if(g.outcome!=='win'||g.assisted)return;
 const time=Math.round((g.release-g.land)*HZ);
 const key=g.side+g.spring.distance;
 if(time<(best.get(key)??Infinity)){best.set(key,time);g.record=true}
}
export function gameUI(g,f,{paused,review,playing}){
 const active=!!g;
 if($('gamebar').hidden===active){
  $('game-info').hidden=$('gamebar').hidden=!active;
  document.body.classList.toggle('game',active);
 }
 if(!g)return;
 const {done,side,land,release,assisted}=g;
 const hand=side==='left'?'gauche':'droite';
 const size=Math.round(g.spring.distance*100);
 const time=release!==null&&land!==null&&release>=land?release-land:null;
 const prior=best.get(side+g.spring.distance);
 const assist=assisted?' · Assisté':'';
 const result=done&&!review;
 let [state,tip]=result?outcome[g.outcome]:gameCue(g,f.t);
 if(!done&&review)[state,tip]=['Relecture','Au direct pour continuer'];
 else if(review)tip=(playing?'Relecture':'En pause')+' · '+seconds(f.t);
 else if(paused&&!done)[state,tip]=['Défi en pause','Reprenez pour continuer'];
 else if(result){
  if(g.outcome==='win')tip=(g.record?'Record · ':'')+seconds(time)+' après réception'+assist;
  else if(g.outcome==='fall'&&(!land||release<land))tip='Lâcher avant la réception.';
  else if(g.outcome==='fall')tip='Le pied avait repris contact.';
 }else if(g.fell){state='Chute détectée';tip='Observation de la chute'}
 else if(release!==null)tip='Observation · '+dec((g.stop-g.tick)/HZ,1)+' s';
 put('game-state',state);put('game-tip',tip);
 $('game-feedback').dataset.outcome=result?g.outcome:'';
 $('let-go').hidden=done;
 $('let-go').disabled=!g.canRelease||paused||review;
 const countdown=dec(Math.max(0,(PREPARE+LIMIT-g.tick)/HZ),1)+' s';
 put('let-go-label',release!==null?'Lâché':g.canRelease?'Lâcher · '+countdown:'Lâcher');
 $('game-slow').hidden=$('game-again').hidden=!done;
 put('game-mission','Main '+hand+' · '+size+' cm en '+dec(g.spring.ramp/HZ,1)+' s'+assist);
 for(const [id,t] of [['lift-t',g.lift],['land-t',land],['share-t',g.distributed],['release-t',release]])
  put(id,t!==null&&t<=f.t+1e-8?seconds(t):'—');
 put('foot-mm',g.touch&&f.t+1e-8>=g.touch?dec(g.travel*1000,1)+' mm':'—');
 let score='Après la réception, attendez que la charge revienne sur les deux pieds. Lâchez avant la fin du compte à rebours.';
 if(result)score=outcome[g.outcome][1]+' '+(time!==null?'Délai après réception de '+seconds(time)+'. ':'')+'Calme terminal de '+seconds(Math.min(g.quiet,2400)/HZ)+'.';
 else if(review)score='Le curseur parcourt les poses de la manche enregistrée.';
 else if(release!==null)score='Les charges, la vitesse et l’inclinaison sont suivies pendant 3 s après le lâcher.';
 if(prior!==undefined)score+=' Record pour cette main à '+size+' cm · '+seconds(prior/HZ)+'.';
 put('game-score',score);
}
