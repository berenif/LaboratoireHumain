import {guide} from './presence-guide.js';

const $=id=>document.getElementById(id);
const armHints={
  shoulder:'Touchez un point doré pour lui tapoter l’épaule.',
  elbow:'Posez le doigt sur un point doré et soulevez son coude.',
  forearm:'Posez le doigt sur un point doré et guidez son avant-bras.'
};
const coarse=globalThis.matchMedia?.('(pointer: coarse)');
const hand=body=>body===13?'droite':'gauche';
const marks={swing:'orbit',return:'sparkles',stroke:'heart',push:'move-right',startle:'zap',
  fall:'move-down',rise:'person-standing',walk:'footprints',palm:'hand',handshake:'handshake',lift:'hand',bend:'move-down'};
const date=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});

function gap(seconds){
  if(seconds<3600)return Math.floor(seconds/60)+' min';
  if(seconds<86400)return Math.floor(seconds/3600)+' h';
  const days=Math.floor(seconds/86400);
  return days+' jour'+(days>1?'s':'');
}
function reflection({kind,body,slept,seconds}){
  const rest=slept?'J’ai dormi un peu. ':'J’ai eu du temps pour moi. ';
  if(kind==='quiet')return 'J’ai retrouvé mon calme. Je préfère qu’on y aille doucement.';
  if(seconds>=14*86400)return 'Ça fait longtemps. J’ai envie de reprendre doucement, ta main dans la mienne.';
  switch(kind){
    case 'lesson':return rest+'J’ai repensé au geste que tu m’as montré de la main '+hand(body)+'.';
    case 'hand':return rest+'J’ai envie de te tendre la main '+hand(body)+'.';
    case 'ball':return rest+'J’ai envie de jouer à la balle avec toi.';
    case 'walk':return rest+'J’ai envie de repartir marcher avec toi.';
    default:return rest+'Je me demandais quand tu reviendrais.';
  }
}
function discovery({kind,body,steps}){
  if(kind==='play'&&steps)return 'J’ai fait '+(steps===1?'un':steps)+' pas tout seul pour rejoindre la balle et te la lancer !';
  if(kind==='play')return 'J’ai fait repartir la balle tout seul !';
  if(kind==='mirror')return 'J’ai réussi ton geste avec mon autre main, la '+hand(body)+'.';
  return 'J’ai réussi à enchaîner deux gestes que tu m’as appris.';
}
function intention({kind,body,readiness,partner,stage,approach},trust){
  if(kind==='lesson'){
    if(stage===1)return 'J’ai retrouvé le premier mouvement. Je cherche la suite.';
    if(readiness>.52&&trust>.51)return partner?'Et si je mettais nos deux gestes bout à bout ?':
      'Je me demande si je peux faire ton geste avec mon autre main.';
    return 'Je repense à notre geste de la main '+hand(body)+'.';
  }
  if(kind==='walk')return 'Je voudrais repartir marcher avec toi.';
  if(kind==='ball')return approach?'J’essaie de rejoindre la balle tout seul.':'Je cherche le bon moment pour toucher la balle.';
  if(kind==='hand')return 'Tu me prends la main '+hand(body)+' ?';
  return 'J’ai envie de m’étirer un peu.';
}
function story({kind,body,steps,passes}){
  const side=hand(body);
  switch(kind){
    case 'palm':return 'Tu as pris ma main '+side+'.';
    case 'handshake':return 'Je t’ai serré la main '+side+'.';
    case 'walk':return 'On a fait '+(steps===1?'un':steps)+' pas ensemble, ma main '+side+' dans la tienne.';
    case 'lift':return 'Tu m’as montré comment lever la main '+side+'.';
    case 'bend':return 'J’ai plié les genoux quand tu as baissé ma main '+side+'.';
    case 'stroke':return 'Ta main sur ma tête m’a apaisé.';
    case 'push':return 'Tu m’as poussé. J’ai cherché mon équilibre.';
    case 'startle':return 'Ton geste brusque m’a surpris.';
    case 'fall':return 'J’ai perdu l’équilibre.';
    case 'rise':return 'J’ai réussi à me relever.';
    case 'swing':return 'Tu as lancé la balle.';
    case 'return':return passes>1?'J’ai réussi '+passes+' renvois de suite !':'Je t’ai renvoyé la balle !';
  }
}

function familiar(life){
  const {traits:t,lesson,arrival}=life;
  if(life.wary)return 'J’ai besoin d’un peu de douceur.';
  if(t.energy<.28)return 'Une petite pause me ferait du bien.';
  if(life.relationship.quiet)return 'Je suis bien ici avec toi. On rejouera quand tu voudras.';
  if(life.rally&&life.interest()==='ball')return life.rally===1?
    'C’est à toi de relancer la balle. On continue ?':
    'On en est à '+life.rally+' renvois. Tu me la relances ?';
  if(life.goal&&life.goal.stage<2&&life.goal.kind!=='quiet')return intention(life.goal,t.trust);
  if(life.interest()==='ball')return 'J’aimerais rejouer avec toi.';
  if(life.relationship.samples>=5&&Math.abs(life.pace-1)>.14)
    return life.pace>1?'Tu prends ton temps pour me montrer tes gestes. J’aime ce rythme.':
      'Tes gestes s’enchaînent vite. J’apprends à suivre ton rythme.';
  if(life.relationship.confidence>.56)return 'Ta douceur m’aide à prendre confiance. J’ose plus souvent te tendre la main.';
  if(life.older.length){
    const count=life.older.length===1?'deux':'trois';
    const side=life.older.some(item=>item.body!==lesson.body)?'':' de la main '+hand(lesson.body);
    return 'Je me souviens de nos '+count+' gestes'+side+'. Touche ma paume et je te montre.';
  }
  if(lesson)return 'Je me souviens de notre geste de la main '+hand(lesson.body)+'.';
  if(Math.abs(t.preference)>.48)return 'C’est souvent ma main '+hand(life.favorite)+' que tu prends.';
  if(t.play>.5)return 'J’aime bien quand on joue à la balle.';
  if(t.trust>.53)return 'Je commence à reconnaître tes gestes.';
  if(arrival?.rested)return 'J’ai eu le temps de me reposer.';
  return 'Je me demande ce qu’on va faire ensemble.';
}

// Lorsque le geste est terminé, proposer une suite que son humeur et la
// position de la balle rendent possible. Éviter de demander au visiteur
// de répéter ce qu'il vient de faire.
export function suggestion(c){
  const {life,canRecall,previous}=c;
  const shortcut=(body,key)=>c.keyboard?' ('+(body===16?'Maj + ':'')+key+')':'';
  const {traits,goal,lesson,older}=life;
  const last=life.moments[0]?.kind;
  if(c.wary)return 'Il hésite encore. Posez doucement la main sur sa tête.';
  if(traits.energy<.28)return 'Il est fatigué. Laissez-le souffler un instant.';
  if(c.freeToy){
    if(canRecall)return c.toy.kind==='balloon'?'Touchez le ballon pour le faire remonter.':'Rapprochez le culbuto de sa patte.';
    return c.toy.kind==='balloon'?'Gardez le ballon en l’air à deux.':'Poussez le culbuto, puis observez ses pattes.';
  }
  if(goal&&goal.stage<2){
    if(goal.kind==='lesson')return goal.stage===1?'Il prépare la suite du geste.':
      'Il se concentre sur sa main '+hand(goal.body)+'.';
    if(goal.kind==='ball')return canRecall?'La balle est loin de lui. Vous pouvez la rappeler.':
      'Il attend le bon moment pour jouer.';
    if(goal.kind==='hand'||goal.kind==='walk')return 'Prenez doucement sa main '+hand(goal.body)+'.';
  }
  if(last==='walk')return canRecall?'La balle est restée en arrière. Vous pouvez la rappeler.':
    'Gardez sa main dans la vôtre, sans tirer.';
  if(last==='return'&&life.rally)return canRecall?'Ramenez la balle pour poursuivre la partie.':
    'Relancez la balle ou tendez-lui la main.';
  if(last==='swing')return canRecall?'Rappelez la balle près de lui.':
    'Relancez la balle un peu plus près de sa main.';
  if(last==='stroke'&&traits.trust>.38)return 'Gardez sa main dans la vôtre pour le saluer.';
  if(!lesson)return 'Levez sa main pour lui apprendre un geste'+shortcut(13,'↑')+'.';
  if(last==='lift'||previous==='echo'){
    const other=lesson.body===13?16:13;
    if(older.length)return 'Touchez sa paume '+hand(older[0].body)+shortcut(older[0].body,'M')+
      ' pour lui rappeler un autre geste.';
    return 'Essayez de lever son autre main, la '+hand(other)+shortcut(other,'↑')+'.';
  }
  if(last==='bend'||last==='rise')return 'Touchez sa paume '+hand(lesson.body)+' pour retrouver votre geste.';
  return 'Tirez sa main sur le côté pour marcher.';
}

function hint(c){
  const {time:t,gesture:g,contact,life,reaction:r}=c;
  const recent=r&&t-r.at<4.2;
  const held=contact.current;
  if(c.p.fallen)return 'Il essaie de se relever.';
  const game=c.activities.current;
  if(game){
    if(game.armRelease)return game.armRelease;
    if(c.keyboard||!coarse?.matches)return game.hint;
    return game.hint.replace(/ \([^)]*\)/g,'').replace(' Maj pour la gauche.','').replace(' Flèches et Entrée au clavier.','');
  }
  const pat=c.activities.patReaction;
  if(pat&&t-pat.at<1.6){
    if(pat.kind==='playful')return c.activities.pats.length>2?'Il hésite. Essayez une caresse lente.':'Ces petits tapotements l’amusent.';
    if(pat.kind==='enough')return 'Il en a assez. Laissez-lui un peu de temps.';
  }
  if(held?.limb){
    if(held.raised)return 'Le pied est levé. Lâchez-le pour le voir tenir seul.';
    if(!held.pull.arm)return 'Il transfère son poids sur l’autre pied.';
    return held.pull.tension>.52?'Il résiste. Relâchez doucement.':'Il accompagne votre main.';
  }
  if(held?.kind==='hand'){
    if(held.guided)return 'Relâchez sa main pour vous arrêter.';
    if(!held.moved&&held.replied)return 'Il vous serre la main.';
    if(!held.moved&&t-held.begin>.35)return c.wary?'Il hésite encore un peu.':'Gardez sa main dans la vôtre.';
    if(held.lift>.075*held.scale)return 'Relâchez sa main. Il essaiera à son tour.';
    if(c.intent.action==='crouch')return 'Relâchez pour le laisser se redresser.';
    return 'Levez sa main ou tirez-la sur le côté.';
  }
  if(held?.kind==='torso')return 'Il prend appui pour résister.';
  if(held?.kind==='head'){
    if(held.touch?.region==='antenna')return 'Son antenne frémit.';
    if(c.wary)return 'Il prend le temps de vous reconnaître.';
    if(held.touch?.region==='cheek')return 'Il penche la joue vers vous.';
    return 'Il se détend sous votre main.';
  }
  if(held?.kind==='ball')return 'Lâchez la balle pour le laisser jouer.';
  if(held?.kind==='toy')return c.toy.kind==='balloon'?'Lâchez-le doucement au-dessus de sa patte.':
    c.toy.base?'Glissez le socle vers son autre patte.':'Relâchez le culbuto pour le voir osciller.';
  if(c.toy.returning)return c.toy.kind==='balloon'?'Le ballon remonte vers lui.':'Le culbuto glisse vers lui.';
  if(c.route)return c.route.turning?'Il se tourne pour atteindre la balle.':'Il va rejoindre la balle tout seul.';
  if(c.toy.carriage)return r?.kind==='accepted'?'Il suit la balle que vous lui ramenez.':
    'Le fil se raccourcit, la balle le rejoint.';
  if(g?.kind==='wake'||c.pending?.kind==='wake')return 'Il se réveille après '+gap(life.arrival.seconds)+' d’absence.';
  if(g?.kind==='company')return 'Il reste tranquillement auprès de vous.';
  if(g?.kind==='more')return 'Il vous tend encore la joue.';
  if(g?.kind==='choice')return 'Sa patte ou le jouet ? Il attend votre choix.';
  if(g?.kind==='firefly'){
    if(t-g.since>7.12)return 'La luciole reprend son vol.';
    if(g.light.perch>.96)return 'La luciole s’est posée.';
    return t-g.since<4.2?'Guidez la luciole du bout du doigt.':'Il suit la luciole des yeux.';
  }
  if(g?.kind==='echo'&&(g.variation||g.task?.discovery==='mirror'))return 'Il essaie votre geste avec son autre main.';
  if(g?.kind==='echo')return g.older?'Il se rappelle un autre geste de la main '+hand(g.body)+'.':
    'Il refait le geste que vous lui avez appris.';
  if(g?.kind==='guard')return 'Posez doucement la main sur sa tête.';
  if(g?.kind==='ask')return life.rally?'Il voudrait finir votre partie. Ramenez-lui la balle.':
    'Il voudrait rejouer. Ramenez-lui la balle.';
  if(g?.kind==='offer')return 'Il vous tend la main '+hand(g.body)+'. Tenez-la un instant.';
  if(g?.kind==='greet')return 'Il vous salue de la main '+hand(g.body)+'.';
  if(g?.kind==='doze')return 'Il s’assoupit.';
  if(recent){
    if(r.kind==='bounce')return 'À vous de le garder en l’air !';
    if(r.kind==='rocked')return 'Il a fait basculer le culbuto.';
    if(r.kind==='steady')return 'Il a freiné le balancement.';
    if(r.kind==='welcome'){
      if(c.wary)return 'Il vous observe avec précaution.';
      if(life.arrival.rested)return 'Il vous retrouve après '+gap(life.arrival.seconds)+' d’absence.';
      return life.moments.length?'Il se souvient de vous.':'Il vous a vu revenir.';
    }
    if(r.kind==='lift')return 'Il a retenu votre geste.';
    if(r.kind==='rally'||r.kind==='return'&&t-r.at>1.55)return life.rally>1?
      life.rally+' renvois de suite ! À vous de relancer.':'À vous de relancer la balle.';
    if(r.kind==='invite')return 'Il vous invite à jouer. Relancez la balle.';
    if(r.kind==='return')return 'Il vous a renvoyé la balle !';
    if(r.kind==='retry')return 'Il se concentre pour réessayer.';
    if(r.kind==='missed')return 'Il fait une petite pause.';
    if(r.kind==='stroke')return 'Il a l’air rassuré.';
    if(r.kind==='walk')return 'Il reprend son souffle après la marche.';
    if(r.kind==='palm')return 'Il a senti votre main dans la sienne.';
    if(r.kind==='handshake')return 'Il a répondu à votre salut.';
    if(r.kind==='bend')return 'Il se redresse.';
    if(r.kind==='push'||r.kind==='startle')return 'Il reprend son équilibre.';
    if(r.kind==='swing')return c.wary?'Il hésite encore à jouer.':'Regardez s’il renvoie la balle.';
  }
  if(g?.kind==='play')return 'Il s’intéresse à la balle.';
  if(g?.kind==='steady')return 'Il essaie de le retenir.';
  if(g?.kind==='bat')return 'Il approche la patte '+hand(g.body)+'.';
  if(g?.kind==='stretch')return g.calm?'Il s’étire doucement.':'Il s’étire un peu.';
  if(!c.freeToy&&t<6&&!life.moments.length)return 'Tirez doucement la balle sur le côté, puis lâchez-la.';
  return suggestion(c);
}

export function journal(life,{clear,forget,start,signal}){
  const dialog=$('notebook'),games=guide({start,signal});
  const toys=$('toys').querySelectorAll('button');
  let selectedToy;
  let shared,opener;
  let shown,reflectionShown,found,previousEntries,lastHint,lastMood,lastLine,stored;
  let hintSince=0;
  function entriesChanged(){
    if(shown===life.moments[0]&&reflectionShown===life.thought&&found===life.discovery&&shared===life.recent)return false;
    shared=life.recent;
    shown=life.moments[0];
    reflectionShown=life.thought;
    found=life.discovery;
    // Une sauvegarde de l'humeur dans un autre onglet recrée les objets,
    // mais ne doit ni rallumer le point orange, ni déplacer la lecture.
    const content=JSON.stringify([life.moments,life.thought,life.discovery,life.routines,life.achievements,life.recent,
      life.relationship.rituals,life.relationship.records]);
    if(previousEntries===content)return false;
    previousEntries=content;
    return true;
  }
  const privacy=()=>life.persistent
    ? 'Ces souvenirs restent dans ce navigateur. Au retour, le temps écoulé détermine son repos, ses envies et son humeur. En pause, le temps s’arrête.'
    : 'Le stockage local est indisponible. Ses souvenirs ne sont conservés que dans cette page.';
  function feeling(){
    const mood=life.mood,line=familiar(life);
    if(lastMood!==mood)$('mood').textContent=lastMood=mood;
    if(lastLine!==line)$('familiar').textContent=lastLine=line;
    if(stored!==life.persistent){
      stored=life.persistent;
      $('privacy').textContent=privacy();
    }
  }
  const confirm=on=>{
    $('confirm').hidden=!on;
    $('forget').hidden=on;
    if(on)$('cancel').focus();
  };
  function render(){
    feeling();
    games.memories(life);
    $('empty').hidden=!!life.moments.length||!!life.thought||!!life.discovery||!!$('shared').childElementCount;
    $('forget').disabled=!life.readOnly&&!$('empty').hidden&&!life.goal&&!life.proposals.length&&!Object.keys(life.familiarity).length&&
      !life.relationship.samples&&!Object.keys(life.relationship.responses).length;
    if($('forget').disabled)confirm(false);
    const entries=[...life.moments];
    if(life.thought)entries.push(life.thought);
    if(life.discovery)entries.push(life.discovery);
    $('moments').replaceChildren(...entries.sort((a,b)=>b.at-a.at).map(moment=>{
      const row=document.createElement('li');
      const thought=moment===life.thought,success=moment===life.discovery;
      if(thought)row.classList.add('thought');
      if(success)row.classList.add('discovery');
      row.innerHTML='<svg aria-hidden="true"><use href="icons.svg#'+(thought?'sparkles':success?'trophy':marks[moment.kind])+'"></use></svg>'+
        '<div><p></p><time></time></div>';
      row.querySelector('p').textContent=thought?reflection(moment):success?discovery(moment):story(moment);
      const time=row.querySelector('time');
      time.dateTime=new Date(moment.at).toISOString();
      time.textContent=(thought?'Après '+gap(moment.seconds)+' · ':'')+date.format(moment.at);
      return row;
    }));
    $('journal').classList.remove('new');
    entriesChanged();
  }
  function show(memories){
    clear();
    confirm(false);
    $('heading').textContent=memories?'Ses souvenirs':'Les gestes';
    $('game-pause').hidden=$('play-bar').hidden;
    $('to-journal').hidden=memories;
    $('to-guide').hidden=!memories;
    $('close').setAttribute('aria-label',$('play-bar').hidden?'Fermer':'Fermer et revenir au jeu');
    dialog.classList.toggle('guide-open',!memories);
    $('gestures').hidden=memories;
    $('memories').hidden=!memories;
    if(memories)render();
    if(!dialog.open){
      opener=$(memories?'journal':'guide');
      dialog.showModal();
    }
    if(!memories)games.show();
    dialog.scrollTop=0;
    $('close').focus();
  }
  $('journal').onclick=$('to-journal').onclick=()=>show(true);
  $('guide').onclick=$('to-guide').onclick=()=>show(false);
  $('display-jump').onclick=()=>{
    $('appearance').scrollIntoView({block:'start'});
    $('mitten').focus({preventScroll:true});
  };
  $('back-to-guide').onclick=()=>{
    dialog.scrollTop=0;
    $('display-jump').focus({preventScroll:true});
  };
  $('close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    // Avec G et J, le navigateur n’a parfois aucun bouton à retrouver.
    // Pendant un jeu, rendre les raccourcis à la scène.
    if(!dialog.open&&document.activeElement===document.body){
      ($('play-bar').hidden?opener:$('presence')).focus({preventScroll:true});
    }
  });
  dialog.addEventListener('cancel',e=>{
    if($('confirm').hidden)return;
    e.preventDefault();
    $('cancel').click();
  });
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  $('forget').onclick=()=>confirm(true);
  $('cancel').onclick=()=>{confirm(false);$('forget').focus()};
  $('erase').onclick=()=>{
    const ok=forget();
    confirm(false);render();
    if(!ok)$('privacy').textContent='La mémoire de cette page a été effacée. Le navigateur a refusé la suppression sur cet appareil.';
    $('close').focus();
  };
  return {
    get open(){return dialog.open},
    get guiding(){return dialog.open&&!$('gestures').hidden},
    update(controller,paused,armGuide){
      const reading=dialog.open&&!$('memories').hidden;
      games.update(controller.activities.current,paused,controller.freeToy);
      if(reading)feeling();
      if(entriesChanged()){
        if(reading)render();
        else $('journal').classList.toggle('new',!!shown||!!reflectionShown||!!found||!!shared.length);
      }
      const recall=$('recall');
      if(controller.toy.kind!==selectedToy){
        selectedToy=controller.toy.kind;
        for(const button of toys)button.setAttribute('aria-pressed',String(selectedToy===button.dataset.toy));
        recall.querySelector('span').textContent=selectedToy==='ball'?'Rappeler la balle':
          selectedToy==='balloon'?'Rappeler le ballon':'Rapprocher le culbuto';
        recall.setAttribute('aria-keyshortcuts',controller.freeToy?'V':'B');
      }
      if($('toy-notice').hidden===controller.activities.occupied)$('toy-notice').hidden=!controller.activities.occupied;
      const hide=paused||!controller.canRecall;
      if(recall.hidden!==hide)recall.hidden=hide;
      const text=paused?'En pause':armHints[armGuide]??hint(controller);
      // Laisser le temps de lire la suite d'un geste, même lorsque le
      // délai d'inactivité des boutons a expiré pendant la démonstration.
      if(text!==lastHint||controller.time<hintSince)hintSince=controller.time;
      // Une invitation peut arriver longtemps après l’atténuation des
      // commandes. Elle reste lisible tant que la main est tendue.
      const active=armGuide||controller.activities.current||controller.contact.current||controller.toy.carriage||
        controller.route||controller.pending?.task||controller.wary&&controller.time-controller.lastInput<10||
        !life.lesson&&controller.time<15||
        ['guard','echo','wake','offer','greet','play','doze','ask','stretch'].includes(controller.gesture?.kind);
      $('hint').classList.toggle('response',!paused&&(!!active||
        controller.time-hintSince<5||!!controller.reaction&&controller.time-controller.reaction.at<4));
      if(lastHint===text)return;
      lastHint=text;
      $('hint').textContent=text;
    }
  };
}
