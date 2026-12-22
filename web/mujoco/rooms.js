import {PresenceMemory,memoryKey} from './presence-memory.js';

// L'atelier conserve son monde, son enregistreur et ses réglages pendant
// la visite. La pièce voisine n'est chargée qu'au premier passage. Chaque
// document garde sa propre horloge et son propre contexte WebGL.
export function rooms(link,show){
  if(!link)return;
  if(link.id==='presence-link'){
    let firstContact=false;
    const invitation=()=>{
      // Lecture seule. Un essai scientifique ne crée pas de souvenir.
      const life=new PresenceMemory(),known=life.moments.length>0;
      const offered=firstContact&&!known;
      const interest=life.interest();
      const side=life.lesson?.body===16?'gauche':'droite';
      const passes=life.rally;
      const line=offered&&firstContact==='hand'?'Levez sa main pour lui apprendre un geste':
        offered?'Jouez avec lui, il s’en souviendra':
        !known?'Il y apprend vos gestes et s’en souvient':
        interest==='quiet'?'Le retrouver en douceur':
        interest==='ball'&&passes?'Votre partie · '+passes+' renvoi'+(passes>1?'s':''):
        interest==='ball'?'Votre partie de balle':
        interest==='walk'?'Votre promenade':
        life.older.length?'Vos '+life.repertoire.length+' gestes':
        life.lesson?'Votre geste de la main '+side:'Il se souvient de vous';
      const compact=interest==='quiet'?'En douceur':
        interest==='ball'&&passes&&passes<1000?passes+' renvoi'+(passes>1?'s':''):
        interest==='ball'?'La partie':interest==='walk'?'La marche':
        life.older.length?'Vos gestes':life.lesson?'Main '+side:'Il se souvient';
      link.querySelector('small').textContent=line;
      link.querySelector('strong').textContent=known?'Le retrouver':'Présence';
      link.querySelector('.brief').textContent=known?compact:!offered?'Jeu et mémoire':
        firstContact==='hand'?'Levez sa main':'Jouer à deux';
      link.classList.toggle('inviting',offered);
      link.classList.toggle('remembered',known);
      link.title=(known?'Le retrouver dans Présence':'Présence')+' · '+line+
        '. Les essais de l’atelier ne modifient pas sa mémoire.';
      link.setAttribute('aria-label',link.title);
    };
    invitation();
    link.addEventListener('first-contact',event=>{
      firstContact=event.detail;
      invitation();
      setTimeout(()=>{firstContact=false;invitation()},9000);
    },{once:true});
    window.addEventListener('storage',e=>{
      if(!e.key||e.key===memoryKey)invitation();
    });
  }
  const ordinary=e=>!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&e.button===0;
  if(window.frameElement?.id==='adjacent-room'){
    const active=()=>show(window.frameElement.parentElement.open);
    window.addEventListener('room-change',active);
    // Un retour immédiat peut précéder le chargement de ce module.
    active();
    link.addEventListener('click',e=>{
      if(!ordinary(e))return;
      e.preventDefault();
      parent.history.back();
    });
    return;
  }
  const title=document.title,url=link.href,entryPath=location.pathname;
  const embedded=document.getElementById('lh-room');
  let dialog,frame,visit=false;
  function open(){
    visit=true;
    if(dialog?.open)return;
    show(false);
    if(!dialog){
      dialog=document.createElement('dialog');
      dialog.id='visit';
      frame=document.createElement('iframe');
      frame.id='adjacent-room';
      frame.allowFullscreen=true;
      frame.title=link.id==='presence-link'?'Présence':'Atelier';
      dialog.setAttribute('aria-label',frame.title);
      if(embedded){
        const imports=document.querySelector('script[type="importmap"]');
        frame.srcdoc=JSON.parse(embedded.textContent).replace('<!-- lh-imports -->',()=>imports.outerHTML);
      }else frame.src=url;
      dialog.append(frame);
      document.body.append(dialog);
      // Échap sert à annuler la prise dans chacune des pièces.
      dialog.addEventListener('cancel',e=>e.preventDefault());
    }
    dialog.showModal();
    document.title=frame.title+' · Laboratoire Humain';
    frame.contentWindow.dispatchEvent(new Event('room-change'));
    frame.focus();
  }
  const full=()=>document.fullscreenElement||document.webkitFullscreenElement;
  async function releaseScreen(){
    if(!frame||full()!==frame)return;
    try{await (document.exitFullscreen??document.webkitExitFullscreen).call(document)}
    catch(error){console.warn('Fin du plein écran indisponible.',error)}
  }
  async function close(){
    visit=false;
    if(!dialog?.open)return;
    // Un cadre en plein écran reste dans la couche supérieure du navigateur
    // même si le dialogue est fermé. Le libérer avant tout retour, y
    // compris avec le bouton Précédent. Suivant peut arriver entre-temps.
    if(full()===frame)await releaseScreen();
    if(visit||!dialog.open)return;
    dialog.close();
    frame.contentWindow.dispatchEvent(new Event('room-change'));
    document.title=title;
    show(true);
    link.focus({preventScroll:true});
  }
  for(const name of ['fullscreenchange','webkitfullscreenchange']){
    document.addEventListener(name,()=>{
      if(!visit&&!dialog?.open)releaseScreen();
    });
  }
  link.addEventListener('click',e=>{
    if(!ordinary(e)||!embedded&&location.protocol==='file:')return;
    history.pushState({room:link.id},'',url);
    e.preventDefault();
    open();
  });
  function followHistory(){
    // Après une actualisation, le navigateur peut réutiliser le nouveau
    // document pour une ancienne entrée pushState de l'autre page. Sans
    // le cadre d'origine, il faut alors charger le document demandé.
    if(history.state?.room===link.id)open();
    else if(!embedded&&entryPath!==location.pathname)location.reload();
    else close();
  }
  window.addEventListener('popstate',followHistory);
  // Le fichier autonome garde le même chemin. Une actualisation sur la
  // seconde pièce doit rouvrir le dialogue et conserver le bouton Retour.
  if(embedded&&history.state?.room===link.id)open();
}
