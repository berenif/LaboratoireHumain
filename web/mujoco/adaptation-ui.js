import {$,dec,put,pressed,closePanel} from './inspector.js';
import {bodies,morphology} from './morphology.js';
import {intentions} from './hand-intent.js';
import {approvedArmGain} from './arm-correction.js';

const help={
  standard:'Le déplacement horizontal du pointeur règle la vitesse de marche et de course.',
  auto:'Une petite traction engage le bras. Un effort prolongé provoque la marche. Une traction vers le bas fait fléchir les genoux.',
  resist:'Rester sur place. L’essai exige zéro pas et au plus 5 cm de déplacement du centre de masse.',
  follow:'Marcher avec la main tirée. L’essai exige une marche continue, puis un arrêt stable.',
  reach:'Tendre la main dans la direction du geste. L’essai vise 10 cm de portée de plus par rapport à l’épaule.',
  recover:'Donner la priorité aux appuis. Le mannequin peut faire un pas si son équilibre est menacé.',
  crouch:'Fléchir les genoux sur deux appuis. L’essai vise au moins 4 cm de descente du centre de masse.'
};
export function experimentLabel(experiment){
  return [morphology(experiment.body).label,experiment.learned?'V4':null,
    experiment.intent==='standard'?null:intentions[experiment.intent]].filter(Boolean).join(' · ');
}

function displayPerformance(report){
  $('perf-data').hidden=!report?.frames.length;
  if($('perf-data').hidden)return;
  const {fps,realTime,hz,scenario,simS,inputSubmissionMS}=report;
  const summary=$('perf-summary');
  summary.replaceChildren();
  for(const [name,value] of [['Images / s',dec(fps,1)],['Physique (Hz)',dec(hz)],['Temps réel',dec(realTime,2)+' ×']]){
    const cell=document.createElement('span'),number=document.createElement('strong');
    number.textContent=value;
    cell.append(name,number);summary.append(cell);
  }
  put('perf-context',scenario+' · '+dec(simS,2)+' s simulées · '+report.renderer+
    (report.embedded?' · HTML autonome':'')+(report.offline?' · hors ligne':''));
  const table=$('perf-rows');
  table.replaceChildren();
  for(const [name,key] of [['Entre images','intervalMS'],['Boucle entière','loopMS'],
    ['Simulation','physicsMS'],['Rendu et interface','renderMS'],
    ['Entrée → écoute','inputDispatchMS'],['Entrée → image','inputSubmissionMS']]){
    const {n,p95,p99}=report[key],tr=table.insertRow();
    for(const text of [name,n,dec(p95,1),dec(p99,1)])tr.insertCell().textContent=text;
  }
  const status=report.getup?'GetUp · '+(report.getup.observedHold?'Maintien observé':'Maintien non confirmé')+' · ':
    report.measurement?.complete?(report.measurement.stop?'Arrêt stable':'Arrêt hors limites')+' · ':'';
  const warning=report.failed?'Erreur pendant l’essai. ':report.interrupted?'Traction ou poussée interrompue. ':
    report.benchmark?.issues.length?'Conditions modifiées pendant l’essai. ':
    report.benchmark&&!report.complete?'Essai en pause. ':'';
  const touches=report.inputs.filter(e=>e.pointer==='touch'&&e.type==='pointerdown').length;
  const count=report.benchmark&&touches?
    touches+(touches===1?' toucher':' touchers')+' sur 6 prévus. ':'';
  put('perf-quality',warning+status+count+(inputSubmissionMS.n?'Le p95 couvre 95 % des observations, le p99 en couvre 99 %.':
    'Aucune saisie mesurée. Touchez six fois le fond sans glisser pendant l’essai.')+
    (report.omittedFrames?' Début sorti de la fenêtre.':'')+
    (report.omittedInputs?' Entrées sans mesure · '+report.omittedInputs+'.':''));
}

export function setupAdaptation({open,apply,benchmark,report,save}){
  const dialog=$('adaptation'),body=$('body-type'),intent=$('response'),learned=$('learned');
  for(const item of bodies)body.add(new Option(item.label,item.id));
  for(const [id,title] of Object.entries(intentions))intent.add(new Option(title,id));
  function update(){
    const b=morphology(body.value);
    put('body-height',dec(b.heightM*100,1)+' cm');
    put('body-mass',dec(b.massKG,2)+' kg');
    put('body-limbs',dec(.71313*b.legs*100,1)+' / '+dec(.62354*b.arms*100,1)+' cm');
    learned.disabled=b.id!=='reference'||!approvedArmGain;
    if(learned.disabled)learned.checked=false;
    put('learned-note',learned.disabled?'Le réglage appris est réservé au corps de référence.':
      'Correction apprise pour la marche sous poussée de 35 à 45 N au torse. Retrait au lâcher.');
    put('response-note',help[intent.value]);
    $('hand-test').hidden=intent.value==='standard';
    put('body-limits','Nouveau départ sur sol plat avec le rattrapage V2, sans guidage CMU.'+
      (b.id==='reference'?'':' GetUp reste désactivé sur ce corps expérimental.'));
  }
  function page(perf){
    $('body-panel').hidden=$('adapt-confirm').hidden=perf;
    $('perf-panel').hidden=!perf;
    pressed($('perf-page'),perf);
    pressed($('body-page'),!perf);
    if(perf)displayPerformance(report());
    $(perf?'perf-panel':'body-panel').scrollTop=0;
    dialog.scrollTop=0;
  }
  function show(perf=false){
    const config=open();
    body.value=config?.body??'reference';
    intent.value=config?.intent??'auto';
    learned.checked=!!config?.learned;
    $('adapt-error').hidden=true;
    update();
    page(perf);
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
  }
  $('body-page').onclick=()=>page(false);
  $('perf-page').onclick=()=>page(true);
  $('adapt').onclick=()=>show();
  body.onchange=intent.onchange=update;
  async function submit(test){
    if($('apply-adapt').disabled)return;
    $('apply-adapt').disabled=$('try-hand').disabled=$('try-p2-walk').disabled=true;
    const config={body:body.value,intent:intent.value,learned:learned.checked};
    const hand=test==='hand'?{intent:config.intent,body:+$('test-hand').value,newtons:+$('test-force').value}:null;
    try{
      await apply(config,hand,test==='walk');
      dialog.close();
      closePanel();
      $('simulation').focus({preventScroll:true});
    }catch(error){
      put('adapt-error',error.message);
      $('adapt-error').hidden=false;
    }finally{$('apply-adapt').disabled=$('try-hand').disabled=$('try-p2-walk').disabled=false}
  }
  $('apply-adapt').onclick=()=>submit(false);
  $('try-hand').onclick=()=>submit('hand');
  $('try-p2-walk').onclick=()=>submit('walk');
  for(const type of ['walk','rise']){
    $('perf-'+type).onclick=()=>{
      dialog.close();
      closePanel();
      benchmark(type);
    };
  }
  $('perf-export').onclick=()=>{
    const device=$('device-name').value.trim()||null;
    const data=report();
    const type={walk:'marche',rise:'getup'}[data.benchmark?.type]??'libre';
    const stamp=new Date().toISOString().replaceAll(':','-');
    save(new Blob([JSON.stringify({...data,device},null,2)+'\n'],{type:'application/json'}),
      'performance-'+type+'-'+stamp+'.json');
  };
  return {show};
}
