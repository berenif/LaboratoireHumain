import {activities,catalogue,challenges,families,signName} from './presence-catalog.js';
import {demonstration} from './presence-demo.js';

const $=id=>document.getElementById(id);
const icon=name=>'<svg aria-hidden="true"><use href="icons.svg#'+name+'"></use></svg>';
const groupNames=['Contact','Équilibre','Imitation','Marche','Objets','Complicité','Défis à deux'];
const groups=[...families,['challenges','Défis à deux','sparkles']];
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const phaseNames={invitation:'Invitation',demonstration:'À lui',response:'À vous',evaluation:'En cours',
  completed:'Réussi',retry:'Nouvel essai',interrupted:'Interrompu',declined:'Une pause'};

const achievements={
  highFive:'Nos paumes se sont rencontrées',shoulder:'Une main tendue en réponse',
  pats:'Une caresse et deux tapes',rock:'Un balancement à deux',
  liftFoot:'Un pied décollé du sol',oneLeg:'En équilibre sans aide',squats:'Deux flexions ensemble',
  double:'Un salut en deux temps',mirror:'Le même geste de l’autre main',leader:'Deux gestes repris ensemble',
  reverse:'Notre suite à l’envers',finish:'Le dernier geste retrouvé',
  guide:'Quelques pas main dans la main',stopGo:'Arrêt et redémarrage',home:'Retour au cercle',
  leftBall:'Un renvoi de la gauche',target:'La balle à travers le cerceau',moving:'La cible mobile atteinte',
  greeting:'Un salut familier',duel:'Une suite de six gestes',obstacle:'Trois dalles et un pied levé',
  cooperative:'Trois cerceaux de suite',secret:'Notre salut en trois gestes',
  surprise:'La confiance retrouvée',reconcile:'Un retour au calme',rally:'Un renvoi de chaque main'
};
function achievement(id,score){
  if(id==='tiles')return score===1?'Une dalle allumée':score+' dalles allumées';
  if(id==='path')return score+' étapes à la suite';
  if(id==='teach')return 'Une suite de '+score+' gestes apprise';
  if(id==='rhythm')return score+' tapes en rythme';
  if(id==='practice')return score===1?'Un geste sans aide':score+' gestes sans aide';
  return achievements[id]??catalogue.get(id).title;
}

function makeButton(label,action){
  const button=document.createElement('button');
  button.textContent=label;
  button.onclick=action;
  return button;
}

export function guide({start,signal}){
  const notebook=$('notebook'),menu=$('families'),list=$('catalogue');
  let selected='contact',selectedCommands,selectedName;
  function play(id,routine){
    notebook.close();
    start(id,routine);
  }
  function select(family){
    selected=family;
    for(const option of menu.children){
      option.setAttribute('aria-pressed',String(option.dataset.family===family));
    }
    const items=(family==='challenges'?challenges:activities).filter(item=>item.family===family);
    const heading=document.createElement('h2');
    heading.textContent=groups.find(g=>g[0]===family)[1];
    list.replaceChildren(heading);
    for(const [i,item] of items.entries()){
      const detail=document.createElement('details');
      detail.name='activity';
      detail.dataset.activity=item.id;
      detail.innerHTML='<summary>'+item.title+icon('chevron-right')+'</summary>'+
        '<div class="explain"><div class="preview"></div><div><p>'+item.help+'</p>'+
        '<kbd>'+item.keys+'</kbd><button class="begin">'+icon('play')+'Commencer</button></div></div>';
      detail.querySelector('.begin').onclick=()=>play(item.id);
      const reveal=()=>{
        const slot=detail.querySelector('.preview');
        if(!detail.open||!notebook.open){
          slot.replaceChildren();
          return;
        }
        slot.innerHTML=demonstration(item,reduced());
        // Ne pas faire défiler la page derrière le carnet.
        const area=detail.getBoundingClientRect(),box=notebook.getBoundingClientRect();
        if(area.bottom>box.bottom)notebook.scrollTop+=area.bottom-box.bottom+6;
      };
      detail.addEventListener('toggle',reveal);
      list.append(detail);
      if(!i)detail.open=true;
    }
  }
  for(const [i,[id,title,mark]] of groups.entries()){
    const btn=makeButton('',()=>select(id));
    btn.dataset.family=id;
    btn.setAttribute('aria-label',title);
    btn.innerHTML=icon(mark)+groupNames[i];
    menu.append(btn);
  }
  function show(){
    select(selected);
  }
  notebook.addEventListener('close',()=>{if(!notebook.open)list.replaceChildren()});
  $('leave-game').onclick=()=>signal('quit');
  function update(game,paused){
    const bar=$('play-bar');
    if(bar.hidden!==!game)bar.hidden=!game;
    if(!game)return;
    const {state,commands,progress,title}=game;
    if(selectedName!==title){
      $('play-name').textContent=selectedName=title;
    }
    if(bar.dataset.state!==state)bar.dataset.state=state;
    const {total,done,showing,placed}=progress;
    const step=game.stage==='place'?placed:showing??done;
    const balance=game.stage==='balance'?' · '+progress.held.toFixed(1).replace('.',',')+' s':'';
    const label=phaseNames[state]+(balance||(total>1?' · '+step+'/'+total:''));
    if($('play-progress').textContent!==label)$('play-progress').textContent=label;
    const actions=paused?null:commands;
    if(actions!==selectedCommands){
      selectedCommands=actions;
      $('play-commands').replaceChildren(...(actions??[]).map(({action,label,key})=>{
        const button=makeButton(label,()=>signal(action));
        button.dataset.command=action;
        button.setAttribute('aria-keyshortcuts',key);
        const shortcut=key==='Enter'?'Entrée':key==='Backspace'?'Retour arrière':key.toUpperCase();
        button.title=label+' ('+shortcut+')';
        const badge=document.createElement('kbd');
        badge.textContent=key==='Enter'?'↵':key==='Backspace'?'⌫':shortcut;
        badge.setAttribute('aria-hidden','true');
        button.append(badge);
        return button;
      }));
    }
  }
  function memories(life){
    const shared=$('shared');
    shared.replaceChildren();
    function section(title){
      const h=document.createElement('h2');
      h.textContent=title;
      shared.append(h);
    }
    const favorites=life.favorites.slice(0,3);
    if(favorites.length){
      section('Ses activités préférées');
      for(const id of favorites){
        const wins=life.familiarity[id].successes;
        const btn=makeButton(catalogue.get(id).title+' · '+wins+' fois',()=>play(id));
        btn.className='favorite';
        shared.append(btn);
      }
    }
    if(life.routines.length){
      section('Vos suites · '+life.routines.length+' sur 6');
      for(const r of life.routines){
        const row=document.createElement('div');
        row.className='routine';
        const text=document.createElement('p');
        text.textContent=r.signs.map(signName).join(' → ');
        row.append(text);
        const count=document.createElement('small');
        count.textContent=r.successes===1?'Une réussite':r.successes+' réussites';
        row.append(count);
        for(const [id,title] of [['practice','Revoir'],['reverse','Inverser'],['finish','Finir']]){
          const button=makeButton(title,()=>play(id,r));
          button.className='link';
          row.append(button);
        }
        shared.append(row);
      }
    }
    if(life.achievements.length){
      section('Nos réussites');
      for(const {id,score,at} of life.achievements){
        const p=document.createElement('p');
        p.className='achievement';
        p.innerHTML=icon('trophy');
        p.append(document.createTextNode(achievement(id,score)));
        const stamp=document.createElement('time');
        stamp.dateTime=new Date(at).toISOString();
        stamp.textContent=new Date(at).toLocaleDateString('fr-FR',{month:'short',day:'numeric'});
        p.append(stamp);
        shared.append(p);
      }
    }
    if(shared.childElementCount&&life.moments.length)section('Dans le carnet');
  }
  return {show,update,memories};
}
