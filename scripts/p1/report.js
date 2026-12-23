// Exploration hors ligne des résultats. Aucune simulation dans le navigateur.
'use strict';
const {plan,results:r,tables:packed}=JSON.parse(document.getElementById('data').textContent);
const {hz}=plan;
const main=document.getElementById('mesures');
const byId=id=>document.getElementById(id);
const fmt=(x,n=0)=>x==null?'—':x.toLocaleString('fr-FR',{maximumFractionDigits:n});
const sec=(tick,offset=0)=>tick==null?'—':fmt((tick-offset)/hz,5)+' s';
const mm=x=>x==null?'—':fmt(x,3)+' mm';
const foot=x=>x===7?'D':x===10?'G':'—';
const unique=a=>[...new Set(a)];
const sum=a=>a.reduce((x,y)=>x+y,0);
const names={pairs:'Appariements CMU',commands:'Commandes A/B',example:'Intervalles de l’exemple',
  terrain:'Parcours',symmetry:'Symétrie',placements:'Dates des poses',second:'Second pas',flights:'Séparations du pied',
  restart:'Reprise GetUp',physics:'Tests physiques'};
const tables={};
function rows(name){
  if(tables[name])return tables[name];
  const [keys,...values]=packed[name];
  return tables[name]=values.map(line=>Object.fromEntries(keys.map((k,i)=>[k,line[i]])));
}
function exportCSV(){
  const key=byId('csv').value;
  const cell=x=>{
    const s=x==null?'':String(x);
    return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
  };
  const csv=packed[key].map(line=>line.map(cell).join(',')+'\n').join('');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;
  link.download=key+'.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}

// Interpolation de texte par défaut, seules les sorties de h portent du HTML.
class Fragment{constructor(markup){this.markup=markup}}
function encode(value){
  if(value instanceof Fragment)return value.markup;
  if(Array.isArray(value))return value.map(encode).join('');
  return String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;');
}
const h=(parts,...values)=>new Fragment(parts.reduce((s,p,i)=>s+p+encode(values[i]),''));
const mount=(node,value)=>(typeof node==='string'?byId(node):node).innerHTML=encode(value);
const pill=(v,cls)=>h`<span class="${cls}">${v}</span>`;
const ok=(v,pass='Oui',fail='Non')=>v==null?pill('ND','muted'):pill(v?pass:fail,v?'good':'bad');
const status=key=>({
  passed:pill('Atteint','good'),failed:pill('Échec','bad'),
  insufficient:pill('Couverture insuffisante','warn'),unavailable:pill('Indisponible','muted')
})[key];
const decision=c=>c.pass==null?status('unavailable'):status(c.pass?'passed':'failed');
const title=(lab,title,text,aside)=>h`<div class="heading"><div><div class="kicker">${lab}</div>
  <h1>${title}</h1><p class="lead">${text}</p></div>${aside}</div>`;
const panel=(label,content)=>h`<section class="panel"><h2>${label}</h2>${content}</section>`;
const more=(label,content)=>h`<details><summary>${label}</summary>${content}</details>`;
const note=text=>h`<p class="note">${text}</p>`;
const hint=text=>h`<p class="hint">${text}</p>`;
const replay=id=>h`<p class="note replay">Rejouer dans le dépôt · <code>npm run replay:p1 -- ${id}</code></p>`;
const kpis=items=>h`<dl class="kpis" style="--n:${items.length}">${items.map(([label,score,detail])=>
  h`<div><dt>${label}</dt><dd>${score}<small>${detail}</small></dd></div>`)}</dl>`;
const opts=(list,value)=>Object.entries(list).map(([v,label])=>
  h`<option value="${v}" ${value===v?'selected':''}>${label}</option>`);
const select=(id,label,values,selected)=>h`<label>${label}<select id="${id}">${opts(values,selected)}</select></label>`;
const buttons=(id,label,values,selected)=>h`<div class="group" id="${id}" role="group" aria-label="${label}">${
  Object.entries(values).map(([v,name])=>h`<button data-option="${v}" aria-pressed="${selected===v}">${name}</button>`)
}</div>`;
function switcher(id,redraw){
  const root=byId(id);
  root.onclick=e=>{
    const selected=e.target.closest('button');
    if(!selected)return;
    for(const b of root.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===selected));
    redraw(selected.dataset.option);
  };
  redraw(root.querySelector('[aria-pressed=true]').dataset.option);
}
const table=(heads,lines,tall=false)=>h`<div class="scroll data ${tall?'tall':''}"><table>
  <thead><tr>${heads.map(label=>h`<th scope="col">${label}</th>`)}</tr></thead>
  <tbody>${lines.map(([first,...rest])=>h`<tr><th scope="row">${first}</th>${rest.map((x,i)=>
    h`<td data-label="${heads[i+1]}">${x}</td>`)}</tr>`)}</tbody>
  </table></div>`;
// Adapter uniquement les tableaux dont une colonne ne tient pas. La matrice
// de chaque campagne conserve ses deux dimensions et son défilement propre.
function fitTables(){
  const boxes=[...main.querySelectorAll('.data')].filter(el=>el.clientWidth);
  for(const el of boxes)el.classList.remove('stack');
  const wide=boxes.filter(el=>el.scrollWidth>el.clientWidth+1&&el.clientWidth<700);
  for(const el of wide)el.classList.add('stack');
}
window.addEventListener('resize',fitTables);
main.addEventListener('toggle',fitTables,true);
new MutationObserver(fitTables).observe(main,{childList:true,subtree:true});
const metric=(name,v,max,score,color)=>h`<div class="metric"><span>${name}</span><div>
  <i style="width:${100*v/max}%" class="${color}"></i></div><b>${score}</b></div>`;
const gaitNames={walk:'Marche',run:'Course',pooled:'Course élargie'};
const metrics={rmseRatio:'Erreur angulaire · rad',armLegError:'Bras et jambes',shoulderPelvisError:'Épaules et bassin',
  durationErrorS:'Durée · s',rmsJerkRadS3:'À-coups · rad/s³',strideTimeAsymmetry:'Asymétrie temporelle',
  strideLengthAsymmetry:'Asymétrie spatiale',peakSlipMm:'Glisse maximale · mm'};
const change=(a,b)=>a==null||b==null||a===0?'—':(b>a?'+':'')+fmt(100*(b/a-1),2)+' %';
function humanMatches(g,pooled){
  const all=rows('pairs').filter(t=>pooled?t.inPooled:t.sample==='primary'&&t.gait===g.gait);
  const selector=byId('subject');
  const show=()=>{
    const data=all.filter(t=>selector.value==='all'||String(t.subject)===selector.value);
    const cycles=new Map();
    for(const t of data){
      const key=[t.record,t.foot,t.start].join('/');
      if(!cycles.has(key))cycles.set(key,[]);
      cycles.get(key).push(t);
    }
    const rms=(a,k)=>fmt(Math.sqrt(sum(a.map(t=>t[k]**2))/a.length)*180/Math.PI,2)+'°';
    const records=[...cycles.values()].sort(([a],[b])=>a.subject-b.subject||a.record.localeCompare(b.record)||a.start-b.start);
    const lines=records.map(list=>{
      const t=list[0];
      return [t.record,t.foot==='left'?'Gauche':'Droit',fmt(t.start,5),fmt(t.speedMS,4),list.length,
        fmt(Math.max(...list.map(x=>x.maxDeltaMS)),4),rms(list,'rmseRadA'),rms(list,'rmseRadB')];
    });
    mount('humanRows',h`<p aria-live="polite" class="note">Cycles distincts · ${cycles.size} &nbsp; Comparaisons · ${fmt(data.length)}</p>
      ${table(['Prise','Pied','Début · s','Vitesse · m/s','Utilisations','Écart max. · m/s','Erreur A','Erreur B'],lines,true)}
      ${note('Une ligne par cycle humain. L’écart maximal retient la plus grande différence de vitesse avec A ou B. Les erreurs angulaires regroupent toutes les utilisations du cycle. Les lignes individuelles sont dans le CSV Appariements CMU.') }`);
  };
  selector.onchange=show;
  show();
}
function gaitPage(){
  const {references:ref,similarity:sim}=r;
  mount(main,h`${title('01 · Coordination CMU','La marche satisfait les huit critères',
    'La course reste insuffisamment couverte. Le groupe initial est conservé. Le complément teste la sensibilité de ce constat.',
    buttons('gait','Groupe de cycles',gaitNames,'walk'))}
    <div id="gaitData"></div>
    ${more('Origine des cycles et séparation des sujets',h`
      ${note(`Sur ${ref.candidates} candidats, ${ref.duplicates.length} ont les mêmes canaux de mouvement après retrait de la trame d’étalonnage. Les liens par squelette ou par mouvement séparent les sujets d’apprentissage et d’évaluation.`)}
      ${table(['Banque','Enregistrements','Sujets','Marche','Course','Total'],['development','validation'].map((k,i)=>{
        const x=ref[k];return [i?'Validation':'Développement',x.recordings,x.subjects.length,x.walk,x.run,x.cycles];
      }))}
      <p class="small">Les conversions sous Node 22 et 24 donnent les mêmes octets. Profil <code>${ref.profile}</code>.</p>
      <p class="mono">SHA-256 · ${ref.profileSHA256}</p>
      <p class="small">Doublons retirés · ${ref.duplicates.map(d=>d.join(' → ')).join(', ')}.</p>
      <h3 class="gap">Deux recherches complémentaires de course</h3>
      ${table(['Descriptions','Prises','Indépendantes','Cycles examinés','Retenus'],
        [[ref.extension,'Mots entiers'],[ref.labels,'Mots accolés']].map(([x,label])=>
          [label,x.candidates,x.independent,x.screened,x.cycles]))}
      ${note(`Dans le second lot, cinq doublons et treize prises liées au développement sont exclus. Les huit cycles indépendants vont de ${fmt(ref.labels.minSpeedMS,3)} à ${fmt(ref.labels.maxSpeedMS,3)} m/s. Aucun ne peut compléter le groupe.`)}`)}
  `);
  switcher('gait',key=>{
    const pooled=key==='pooled',g=pooled?sim.supplement.pooled:sim.primary[key];
    const {first:a,second:b,coverage,metrics:checks}=g;
    main.querySelector('h1').textContent={
      walk:'La marche satisfait les huit critères',
      run:'Un seul sujet correspond aux vitesses de course',
      pooled:'La course reste sous le seuil de trois sujets'
    }[key];
    main.querySelector('.lead').textContent={
      walk:'La course reste insuffisamment couverte. Le profil de coordination garde son statut expérimental.',
      run:'Le sujet 111 fournit sept cycles distincts. Les 189 foulées simulées réutilisent ces références.',
      pooled:'Le complément ajoute six cycles du sujet 56. La décision du protocole repose sur le groupe initial.'
    }[key];
    const max=Math.max(a.rmseRad,b.rmseRad);
    const degrees=x=>fmt(x*180/Math.PI,2)+'°';
    const line=(k,v)=>{
      const x=k==='rmseRatio'?'rmseRad':k;
      const precision=k==='rmsJerkRadS3'?2:5;
      return [metrics[k],fmt(a[x],precision),fmt(b[x],precision),k==='rmseRatio'?'≤ 90 % de A':v.op==='<'?'< A':'≤ A',decision(v)];
    };
    const axes=Object.keys(a.jointRmseRad);
    mount('gaitData',h`
      ${kpis([['Sujets appariés',a.subjects,'minimum '+coverage.subjects.expected],
        ['Cycles humains',a.humanCycles,'minimum '+coverage.humanCycles.expected],
        ['Foulées appariées',a.pairedCycles,'minimum '+coverage.pairedCycles.expected],
        ['Écart angulaire',change(a.rmseRad,b.rmseRad),'B par rapport à A']])}
      ${pooled?hint(`Analyse exploratoire. Sur ${ref.extension.screened} cycles supplémentaires, ${ref.extension.cycles} satisfont les filtres. Certaines descriptions mêlent course et sauts. Seul le sujet 56 apporte des cycles à la vitesse requise. Cette borne haute reste en dehors du verdict principal.`):''}
      <div class="split criteria"><section class="panel">
        <div class="row"><h2>${gaitNames[key]}</h2>${status(g.decision)}</div>
        ${note('Racine de l’erreur quadratique moyenne sur 21 axes et 101 instants, en degrés.')}
        ${metric('A · Témoin',a.rmseRad,max,degrees(a.rmseRad),'seriesA')}
        ${metric('B · Guidé',b.rmseRad,max,degrees(b.rmseRad),'seriesB')}
        <h3>Appariement à ±0,15 m/s</h3>
        ${table(['Vitesse · m/s','Min.','Médiane','Max.'],
          [['A',a.speedMS],['B',b.speedMS],['Humains',g.humanSpeedMS]].map(([label,v])=>
            [label,fmt(v.min,3),fmt(v.median,3),fmt(v.max,3)]))}
        <p class="small">${g.ids.length} commandes sur ${sim.commands.trials} contribuent à ${fmt(a.pairs)} comparaisons. Chaque foulée A/B peut être associée à un cycle par sujet. Les sujets CMU sont ${g.subjects.join(', ')}.</p>
      </section>
      ${panel('Critères du protocole',h`${table(['Mesure','A','B','Seuil B','Verdict'],Object.entries(checks).map(([k,v])=>line(k,v)))}
        ${note('Les valeurs restent descriptives si un seuil de couverture manque. Les contacts et saturations sont détaillés à part.') }`)}
      </div>
      <details id="humanMatches"><summary>Cycles humains et fréquence d’utilisation</summary>
        <div class="toolbar gap">${select('subject','Sujet CMU',Object.fromEntries([['all','Tous les sujets'],...g.subjects.map(id=>[id,'Sujet '+id])]),'all')}</div>
        <div id="humanRows"></div>
      </details>
      ${more('Erreur par axe · '+gaitNames[key].toLowerCase(),table(['Axe','A','B','Écart relatif'],
        axes.map(k=>[k,degrees(a.jointRmseRad[k]),degrees(b.jointRmseRad[k]),change(a.jointRmseRad[k],b.jointRmseRad[k])])))}`);
    humanMatches(g,pooled);
  });
}

// La largeur de chaque trait correspond à la durée exacte de l’événement.
// Le curseur donne accès à chacun des intervalles, même à faible résolution.
function contactPage(){
  const {example,pulls,trials}=r.similarity;
  const [a,b]=trials.find(x=>x.id==='example').verdicts;
  const events=rows('example'),zero=b.phases[0].from,end=b.phases.at(-1).to,n=end-zero;
  const trace=[
    ['A · Saturation','#2f5b87',e=>e.controller===a.controller&&e.kind==='saturation'],
    ['B · Saturation','#007361',e=>e.controller===b.controller&&e.kind==='saturation'],
    ['B · Main et cuisse droites','#b95018',e=>e.kind==='contacts'&&e.key==='5-13'],
    ['B · Main droite et bassin','#8d2a39',e=>e.kind==='contacts'&&e.key==='4-13']
  ];
  const labels={1:'Torse',13:'Main droite',16:'Main gauche'};
  const x=t=>1000*(t-zero)/n;
  const arm=(body,g)=>{
    const up=k=>g.changes[k].increase.length+' / '+g.trials;
    return [labels[body],fmt(g.walk.first.rmseRad,4),fmt(g.walk.second.rmseRad,4),up('strideTimeAsymmetry'),
      up('strideLengthAsymmetry'),up('selfContactTicks'),up('saturationTicks')];
  };
  mount(main,h`${title('02 · Effets du guidage','Contacts et saturations',
    'Exemple de l’atelier sur 16 secondes. Le temps est compté depuis le début de la traction. A et B réussissent l’arrêt.')}
    ${kpis([['Erreur de marche',change(example.walk.first.rmseRad,example.walk.second.rmseRad),'B par rapport à A'],
      ['Contacts B',fmt(b.selfContactTicks),'intervalles · A '+fmt(a.selfContactTicks)],
      ['Saturations B',fmt(b.saturationTicks),'intervalles · A '+fmt(a.saturationTicks)],
      ['Simultanés B',fmt(b.overlapTicks),'contact et saturation']])}
    ${panel('Chronologie à 800 Hz',h`
      ${note('Cliquez dans les bandes ou déplacez le curseur. Les flèches du clavier avancent de 1,25 ms.')}
      <figure class="gap">
        <svg id="plot" class="trace" role="img" aria-label="Saturations A et B puis contacts de la main droite avec la cuisse et le bassin" viewBox="0 0 1000 112" preserveAspectRatio="none" height="112">
          ${trace.map(([name,color,filter],i)=>h`
            <rect x="0" y="${i*28+2}" width="1000" height="23" fill="#eaf0ee"/>
            ${events.filter(filter).map(e=>h`<rect x="${x(e.start)}" width="${x(e.end)-x(e.start)}" y="${i*28+2}" height="23" fill="${color}"/>`)}`)}
          ${b.phases.slice(1).map(p=>h`<line x1="${x(p.from)}" x2="${x(p.from)}" y1="0" y2="112" stroke="#304045" stroke-dasharray="3,3"/>`)}
          <line id="pointer" stroke="#081922" style="stroke-width:2px" y1="0" y2="112"/>
        </svg>
        <div class="scale">${[0,2,4,6,8,10,12,14,16].map(t=>h`<span>${t} s</span>`)}</div>
        <figcaption class="legend">${trace.map(([name,color])=>h`<span><i class="key" style="background:${color}"></i>${name}</span>`)}</figcaption>
        <input id="tick" type="range" min="0" max="${n-1}" value="${b.phases[0].contact.first-zero}" step="1" aria-label="Intervalle depuis la traction">
        <div class="detail" id="now" aria-live="polite"></div>
      </figure>
      ${table(['Phase','Traction','Contacts B','Saturation A','Saturation B','Simultanés B'],b.phases.map((p,i)=>[
        sec(p.from,zero)+' – '+sec(p.to,zero),p.vector?fmt(p.vector[0],3)+' m':'Relâché',
        fmt(p.contact.ticks),fmt(a.phases[i].saturation.ticks),fmt(p.saturation.ticks),fmt(p.overlapTicks)
      ]))}
      ${replay('example')}
      ${note('Un intervalle avec plusieurs moteurs saturés compte une seule fois. La fin de chaque plage est exclue. Les pointillés indiquent un changement de consigne.')}`)}
    ${panel('Autres tractions · 9 vitesses par point',h`
      ${note('Erreur de marche en radians et nombre de tractions pour lesquelles la mesure augmente avec B. Les deux asymétries portent sur le temps et la longueur de foulée.')}
      ${table(['Point','Erreur A','Erreur B','Temps ↑','Longueur ↑','Contacts ↑','Saturation ↑'],Object.entries(pulls).map(([k,v])=>arm(k,v)))}`)}
    ${more('Détail des 35 commandes, transitions et exemple compris',
      table(['Commande','Allure','Paires','Erreur A','Erreur B','Contacts A','Contacts B','Saturation A','Saturation B','Arrêt A','Arrêt B'],
      rows('commands').map(c=>[c.id,gaitNames[c.gait],c.n,fmt(c.rmseRadA,5),fmt(c.rmseRadB,5),
      fmt(c.selfContactTicksA),fmt(c.selfContactTicksB),fmt(c.saturationTicksA),fmt(c.saturationTicksB),ok(c.stopA),ok(c.stopB)]),true))}
  `);
  const range=byId('tick'),plot=byId('plot');
  function show(){
    const t=zero+Number(range.value),here=events.filter(e=>e.start<=t&&t<e.end);
    const motors=c=>here.filter(e=>e.controller===c&&e.kind==='saturation').map(e=>e.key).join(' · ')||'Aucun';
    const contacts=trace.slice(2).filter(([,color,test])=>here.some(test)).map(([label])=>label.slice(4)).join(' · ')||'Aucun';
    const text=sec(t,zero)+' · intervalle '+fmt(t-zero);
    range.setAttribute('aria-valuetext',text);
    for(const k of ['x1','x2'])byId('pointer').setAttribute(k,x(t));
    mount('now',h`<h3>${text}</h3><div class="three">${[['Moteurs A',motors(a.controller)],['Moteurs B',motors(b.controller)],['Contacts B',contacts]]
      .map(([k,v])=>h`<div><h3>${k}</h3><p class="mono">${v}</p></div>`)}</div>`);
  }
  range.oninput=show;
  plot.onclick=e=>{
    const rect=plot.getBoundingClientRect();
    range.value=Math.floor((e.clientX-rect.left)*n/rect.width);
    show();
    range.focus({preventScroll:true});
  };
  show();
}

const key=(symbol,label,style)=>({symbol,label,style});
const legend=entries=>h`<div class="legend">${entries.map(k=>h`<span><i class="key ${k.style}">${k.symbol}</i>${k.label}</span>`)}</div>`;
// Une seule entrée Tab par grille. Les flèches sélectionnent aussi sur clavier.
function matrix(target,headers,lines,initial,describe){
  const width=lines[0].length-1;
  const matrix=lines.flatMap(([, ...data])=>data);
  const root=byId(target);
  const cell=([value,k,tooltip],index)=>h`<td><button class="${k.style}" tabindex="-1" aria-pressed="false" data-index="${index}"
    title="${tooltip} · ${k.label}" aria-label="${tooltip} · ${k.label}">${k.symbol}</button></td>`;
  mount(root,h`<div class="scroll grid"><table class="matrix"><thead>${headers.map(values=>
    h`<tr>${values.map(([label,span=1])=>h`<th scope="${span>1?'colgroup':'col'}" colspan="${span}">${label}</th>`)}</tr>`)}</thead>
    <tbody>${lines.map(([label,...data],i)=>h`<tr><th scope="row">${label}</th>${data.map((v,j)=>cell(v,width*i+j))}</tr>`)}</tbody></table></div>
    <div class="detail" aria-live="polite"></div>`);
  const cells=root.querySelectorAll('button'),detail=root.querySelector('.detail');
  const viewport=root.querySelector('.scroll');
  let chosen=null;
  // Le défilement natif au focus ignore la largeur de l’en-tête fixe.
  function reveal(button){
    const box=button.getBoundingClientRect();
    const left=button.closest('tr').cells[0].getBoundingClientRect().right+1;
    const bounds=viewport.getBoundingClientRect();
    const right=bounds.left+viewport.clientWidth-1;
    if(box.left<left)viewport.scrollLeft+=Math.floor(box.left-left);
    else if(box.right>right)viewport.scrollLeft+=Math.ceil(box.right-right);
    const top=viewport.querySelector('thead').getBoundingClientRect().bottom+1;
    const bottom=bounds.top+viewport.clientHeight-1;
    if(box.top<top)viewport.scrollTop+=Math.floor(box.top-top);
    else if(box.bottom>bottom)viewport.scrollTop+=Math.ceil(box.bottom-bottom);
  }
  function show(index,focus){
    if(!cells[index])return;
    if(chosen){
      chosen.setAttribute('aria-pressed','false');
      chosen.tabIndex=-1;
    }
    chosen=cells[index];
    chosen.setAttribute('aria-pressed','true');
    chosen.tabIndex=0;
    if(focus)chosen.focus();
    reveal(chosen);
    mount(detail,describe(matrix[index][0],matrix[index][1]));
  }
  viewport.addEventListener('focusin',e=>{
    if(e.target.matches('button:focus-visible'))reveal(e.target);
  });
  root.onclick=e=>{
    const b=e.target.closest('button');
    if(b)show(Number(b.dataset.index),false);
  };
  root.onkeydown=e=>{
    if(!e.target.matches('button'))return;
    const i=Number(e.target.dataset.index),column=i%width;
    const positions={
      ArrowLeft:column?i-1:i,ArrowRight:column<width-1?i+1:i,
      ArrowDown:i+width,ArrowUp:i-width,
      Home:e.ctrlKey?0:i-column,End:e.ctrlKey?cells.length-1:i-column+width-1
    };
    if(!Object.hasOwn(positions,e.key))return;
    e.preventDefault();
    if(positions[e.key]!==i)show(positions[e.key],true);
  };
  show(initial,false);
}

const terrainLabels={hurdles:'Haies',stairs:'Escalier',beam:'Poutre',stones:'Dalles',slope:'Pente'};
const setting=t=>terrainLabels[t.kind]+' '+t.value+(t.kind==='slope'?'°':' cm');
const drivers={pad35:'Disque 35 N',left24:'Main G 24 cm',right50:'Main D 50 cm'};
const terrainTitle=t=>[setting(t),drivers[t.driver],t.degrees+'°'].join(' · ');
function terrainDetail(t,measure,code){
  const event=(v,tick)=>v?sec(tick):'—';
  const slip=['right','left'].map((side,i)=>{
    const k=side+(t.kind==='slope'?'Slope':''),n=t[t.kind==='slope'?k+'Ticks':k+'LoadedTicks'];
    return [i?'Gauche':'Droit',fmt(n),mm(t[k+'HorizontalMm']),mm(t[k+'TangentMm']),
      mm(t[k+'HorizontalPeakMm']),mm(t[k+'TangentPeakMm'])];
  });
  return h`<div class="row"><h3>${terrainTitle(t)}</h3>
    ${pill(measure+' · '+code.label,code.style)}<span class="mono">${t.id}</span></div>
    ${t.setup?h`<p>Chute en préparation à ${sec(t.fallTick)}. Aucun effort appliqué.</p>`:h`
      ${table(['Maintien','Cible','Chocs','Maximum','Sortie','Chute','Calme final','Arrêt'],
        [[fmt(t.holdS,3)+' s',event(t.target,t.targetTick),t.impacts,fmt(t.peakImpactN,2)+' N',
        event(t.exit,t.exitTick),event(t.fall,t.fallTick),sec(t.quietTicks),ok(t.stopped)]])}
      ${note('Glisse du point chargé, cumulée et maximale en 0,5 s.'+(t.kind==='slope'?' Face supérieure de la pente uniquement.':''))}
      ${table(['Pied','Intervalles','Horiz.','Tang.','Pic horiz.','Pic tang.'],slip)}
    `}${replay(t.id)}`;
}
function terrainPage(){
  const {bySurface,controls,total,slope,bySlope}=r.terrain;
  const surfaces={normal:'Normale · 1',slick:'Réduite · 0,25',ice:'Verglas · 0,05'};
  const keys=[key('✓','Cible et arrêt','good'),key('C','Cible puis chute','warn'),key('×','Chute','bad'),
    key('A','Arrêt sans cible','info'),key('P','Préparation échouée','muted')];
  const outcome=t=>keys[t.setup?4:t.target&&t.stopped?0:t.target&&t.fall?1:t.fall?2:3];
  const measures={outcome:'Issue',impact:'Choc',exit:'Sortie',target:'Cible',clean:'Sans incident'};
  mount(main,h`${title('03 · Parcours','Franchir puis s’arrêter',
    `Sur ${total.n} essais, ${total.target} atteignent la cible et ${total.targetAndStop} l’atteignent puis s’arrêtent. Ces dernières réussites se limitent à l’adhérence normale.`)}
    ${kpis([['Départs',total.started,fmt(total.setup)+' échecs en préparation'],
      ['Chocs',total.impact,'parcours avec impact'],['Sorties',total.exit,'après le départ'],['Chutes',total.fall,'après le départ']])}
    ${panel('Parcours par adhérence',h`
      <div class="row gap">${buttons('surface','Adhérence',surfaces,'normal')}
        <div class="toolbar">${select('measure','Mesure',measures)}</div></div>
      <p class="note" id="subtotals"></p>
      <div id="codes"></div>
      <div class="gap" id="terrainMatrix"></div>
      ${note('Sélectionnez une case pour lire les temps et les distances. Hauteur des haies et des marches, largeur de la poutre, écart des dalles. « Sans incident » exige cible et arrêt sans choc, sortie ni autre appui.')}`)}
    <div class="split">
      ${panel('Glisse sur la pente',h`
        ${note(`${fmt(slope.loadedTicks)} intervalles chargés sur ${slope.trials} essais. Toutes pentes réunies, la somme tangentielle varie de ${change(slope.horizontalMm,slope.tangentMm)}.`)}
        ${table(['Pente','Essais','Horiz.','Tang.','Écart'],Object.entries(bySlope).sort(([a],[b])=>a-b)
          .map(([k,v])=>[k+'°',v.trials,mm(v.horizontalMm),mm(v.tangentMm),change(v.horizontalMm,v.tangentMm)]))}`)}
      ${panel('Témoins de collision · 24 cm',h`
        ${note('Deux essais hors grille. Le contact avec la première haie et la limitation du déplacement ou la chute sont attendus.')}
        ${table(['Effort','Pic de choc','Chute','Limite'],controls.map(t=>[drivers[t.driver],fmt(t.boundaryImpactN,2)+' N',
          sec(t.fallTick),ok(t.limit,'Vérifiée','Échec')]))}`)}
    </div>`);
  let index=0,active;
  function show(surface){
    active=surface;
    const sub=bySurface[surface];
    byId('subtotals').textContent=`${sub.n} essais · ${sub.started} départs · ${sub.target} cibles · ${sub.targetAndStop} cibles et arrêts · ${sub.impact} chocs · ${sub.exit} sorties · ${sub.fall} chutes`;
    const flag=byId('measure').value;
    const bool=[key('O','Oui','info'),key('–','Non','muted'),keys[4]];
    const selected=t=>flag==='outcome'?outcome(t):bool[t.setup?2:t[flag]?0:1];
    const visible=rows('terrain').filter(t=>!t.boundary&&t.surface===surface);
    const lines=Array.from(Map.groupBy(visible,setting),([name,items])=>[name,...items.map(t=>[t,selected(t),terrainTitle(t)])]);
    mount('codes',legend(flag==='outcome'?keys:bool));
    const top=[['Cap'],...plan.terrain.directions.map(d=>[d+'°',3])];
    const labels=[['Réglage'],...plan.terrain.directions.flatMap(()=>[['35 N'],['G 24'],['D 50']])];
    matrix('terrainMatrix',[top,labels],lines,index,(t,code)=>{
      index=visible.indexOf(t);
      return terrainDetail(t,measures[flag],code);
    });
  }
  switcher('surface',show);
  byId('measure').onchange=()=>show(active);
}

// Rang du pas, sans réalignement. Une barre vers le haut marque un retard.
function showPlacements(pair,events,name){
  const a=events.filter(t=>t.condition==='original'),b=events.filter(t=>t.condition===pair.condition);
  const n=Math.max(a.length,b.length),which=byId('symEvent').value;
  const delta=Array.from({length:n},(_,i)=>a[i]&&b[i]?b[i][which]-a[i][which]:null);
  const bound=Math.max(1,...delta.map(v=>Math.abs(v)));
  const peak=(ft,tick,dist)=>foot(ft)+' · '+mm(dist)+' à '+sec(tick);
  const previous=byId('poseRank')?.valueAsNumber??1;
  const left=i=>i*1000/n;
  mount('poseData',h`<div class="posePlot">
    <div class="labels"><span>+${bound}</span><span>0</span><span>−${bound}</span></div>
    <svg id="poses" class="trace" height="154" viewBox="0 -77 1000 154" preserveAspectRatio="none" aria-hidden="true">
      <rect id="rankBar" y="-77" width="${1000/n}" height="154" fill="#e1ece7"/>
      <line x1="0" x2="1000" y1="0" y2="0" stroke="#859a9a"/>
      ${delta.map((d,i)=>d==null?
        h`<path d="M${left(i+.5)} -5v10" stroke="#9a4c26" vector-effect="non-scaling-stroke" stroke-width="2"/>`:
        h`<rect x="${left(i+.11)}" y="${d>0?-72*d/bound:d===0?-1.5:0}" width="${780/n}"
          height="${d===0?3:72*Math.abs(d)/bound}" fill="${d>0?'#006c5d':d===0?'#839797':'#2f5b87'}"/>`)}
    </svg>
    <input id="poseRank" type="range" min="1" max="${n}" value="${Math.min(previous,n)}" aria-label="Rang de la pose">
    <div class="scale"><span>1</span><span>Rang de la pose</span><span>${n}</span></div>
  </div>
  <div class="detail" id="rankDetail" aria-live="polite"></div>
  ${replay(pair.id)}
  <p class="small">Pic de glisse et début de la fenêtre · référence ${peak(pair.originalPeakFoot,pair.originalPeakTick,pair.originalPeakMm)} · ${name} ${peak(pair.peakFoot,pair.peakTick,pair.peakMm)}.</p>`);
  const slider=byId('poseRank'),plot=byId('poses');
  const show=()=>{
    const rank=slider.valueAsNumber,i=rank-1,d=delta[i];
    const label=d==null?'Sans partenaire':d===0?'Même instant':fmt(Math.abs(d)*1000/hz,3)+' ms '+(d>0?'de retard':'d’avance');
    byId('rankBar').setAttribute('x',left(i));
    const line=(name,t)=>[name,foot(t?.foot),sec(t?.lift),sec(t?.touch),sec(t?.loaded),t?mm(1000*t.travelM):'—'];
    mount('rankDetail',h`<h3>${pair.id} · pose ${rank} · ${label}</h3>
      ${table(['Condition','Pied','Décollage','Toucher','Charge','Déplacement'],[line('Référence',a[i]),line(name,b[i])])}`);
  };
  slider.oninput=show;
  plot.onclick=e=>{
    const box=plot.getBoundingClientRect();
    slider.value=1+Math.floor(n*(e.clientX-box.left)/box.width);
    show();
    slider.focus({preventScroll:true});
  };
  show();
}

function symmetryPage(){
  const {byCondition:stats,n}=r.symmetry;
  const names={opposite:'Effort seul',mirror:'État et effort',mirrorTie:'Avec préférence inversée',translated:'Translation'};
  const rules={tie:'Égalité',light:'Charge',lateral:'Cap'};
  const poses=new Map();
  for(const t of rows('placements')){
    if(!poses.has(t.id))poses.set(t.id,[]);
    poses.get(t.id).push(t);
  }
  const order={id:'Ordre du plan',peakDeltaMm:'Écart de glisse',maxTouch:'Écart de toucher',missing:'Écart de nombre de pas'};
  mount(main,h`${title('04 · Symétrie gauche-droite','Le premier pied et les suivants',
    'Chaque condition est comparée à la poussée originale. Le pied attendu est opposé dans les trois essais en miroir et identique après une simple translation.')}
    ${buttons('symMode','Condition',names,'opposite')}
    <div id="symStats"></div>
    ${panel('Comparaison par paire',h`
      <div class="toolbar gap">${select('symFilter','Filtre',{all:'Toutes les paires',first:'Premier pied inattendu',tie:'Préférence par défaut',
        timing:'Dates différentes'})}${select('symSort','Tri',order)}
        <label>Identifiant<input id="symId" type="search" placeholder="long/4-5"></label>
      </div>
      <p class="note" role="status" id="symCount"></p>
      <button id="resetPairs" class="gap" hidden>Voir toutes les paires</button>
      <div id="symRows"></div>
      ${note('D = droit, G = gauche. Les écarts absolus de toucher et de charge sont des maxima sur les rangs communs, en intervalles de 1,25 ms. La glisse est le pic sur 0,5 s. Les rangs sans partenaire restent comptés à part.')}`)}
    ${panel('Avance ou retard à chaque pose',h`
      <div class="toolbar gap">
        <label>Paire<select id="symPair"></select></label>
        ${select('symEvent','Événement',{lift:'Décollage',touch:'Toucher',loaded:'Reprise de charge'},'touch')}
      </div>
      ${note('Au-dessus de zéro, le geste survient plus tard que dans la référence. Une unité vaut 1,25 ms. Les traits orange indiquent les poses sans partenaire. Choisir une barre ou déplacer le curseur pour lire les temps depuis la poussée.')}
      <div id="poseData"></div>`)}
    ${more('Contrôles de l’état initial',h`
      <p>Les ${r.symmetry.archived} essais d’origine et d’effort opposé reproduisent les pas datés et les pics archivés. Le miroir échange les charges, les articulations et les commandes dans le repère du corps. Le témoin est translaté de 37 cm et −23 cm.</p>
      <p>La préférence inversée ne change que le choix par défaut au premier départ. La règle latérale est prioritaire pour une composante de valeur absolue supérieure à 0,05.</p>`)}
  `);
  let mode;
  function display(){
    const filter=byId('symFilter').value,sort=byId('symSort').value,query=byId('symId').value.trim().toLowerCase();
    const shown=rows('symmetry').filter(t=>t.condition===mode&&t.id.includes(query)&&(
      filter==='all'||filter==='first'&&!t.firstMatches||filter==='tie'&&t.originalRule==='tie'||
      filter==='timing'&&(t.missing||t.maxTouch||t.maxLift||t.maxLoaded)));
    if(sort!=='id')shown.sort((a,b)=>b[sort]-a[sort]);
    const cells=shown.map(t=>[t.id,fmt(t.degrees,4)+'°',t.newtons,rules[t.originalRule],
      foot(t.originalFirst)+' → '+foot(t.first),ok(t.firstMatches),t.matched,t.missing,t.maxTouch,t.maxLoaded,
      fmt(t.originalPeakMm,4),fmt(t.peakMm,4),fmt(t.peakDeltaMm,5)]);
    byId('symCount').textContent=shown.length?
      shown.length+(shown.length===1?' paire':' paires')+' · '+names[mode]:'Aucune paire ne correspond à ces filtres.';
    byId('resetPairs').hidden=!!shown.length;
    mount('symRows',shown.length?table(['Paire','Cap','N','Règle','Pieds','Attendu','Pas liés','Écart de pas','Δ toucher','Δ charge','Pic réf. · mm','Pic · mm','Δ mm'],cells,true):'');
    const choices=byId('symPair'),id=choices.value||'long/4-5';
    const showPair=()=>{
      const current=shown.find(t=>t.id===choices.value);
      if(current)showPlacements(current,poses.get(current.id),names[mode]);
      else mount('poseData',note('Aucune paire ne correspond au filtre.'));
    };
    mount(choices,opts(Object.fromEntries(shown.map(t=>[t.id,t.id])),id));
    choices.disabled=byId('symEvent').disabled=!shown.length;
    choices.onchange=byId('symEvent').onchange=showPair;
    showPair();
  }
  switcher('symMode',condition=>{
    mode=condition;
    const s=stats[condition];
    mount('symStats',h`${kpis([['Premier pied attendu',s.firstMatches+' / '+n,'sur toutes les paires'],
      ['Mêmes dates',s.allTimes+' / '+n,'levée, contact et charge'],['Touchers au même instant',fmt(s.equalTouch),'sur '+fmt(s.paired)+' rangs communs'],
      ['Écart maximal',mm(s.peakDeltaMm.max),'glisse · '+s.largestDelta]])}`);
    display();
  });
  byId('symId').oninput=byId('symFilter').onchange=byId('symSort').onchange=display;
  byId('resetPairs').onclick=()=>{
    byId('symId').value='';
    byId('symFilter').value='all';
    display();
    byId('symId').focus();
  };
}

function secondPage(){
  const s=r.second,all=rows('second');
  const label={hold:'Maintien',only:'Un pas de plus',unmodified:'Suite libre'};
  const modes=Object.keys(label);
  const arms=modes.map(k=>[label[k],s.arms[k]]);
  const comparisons={only:'Un pas de plus / maintien',free:'Suite libre / maintien',later:'Suite libre / un pas de plus'};
  const keys=[key('+','Arrêt gagné','good'),key('−','Arrêt perdu','bad'),key('=','Deux arrêts','info'),
    key('×','Deux échecs','warn')];
  mount(main,h`${title('05 · Après la première réception','Que change le second pas ?',
    'Les trois politiques ont le même préfixe jusqu’à la première réception. Le maintien interdit les nouveaux départs commandés. Les placements observés restent libres.')}
    ${kpis([['Impulsions',s.inputs,fmt(s.inputs-s.noGate.length)+' réceptions confirmées'],
      ...arms.map(([name,t])=>[name,t.stopped+' / '+t.n,'arrêts stricts · '+t.fell+' chutes'])])}
    ${panel('Arrêts selon l’angle et la durée',h`
      <div class="toolbar gap">${select('policies','Comparer',comparisons)}</div>
      ${legend(keys)}
      <p class="note gap" id="contrast"></p>
      <div class="gap" id="secondMatrix"></div>
      ${note('Sélectionnez une impulsion pour comparer les trois suites. Chaque colonne précise la force au torse et sa durée. Les instants sont relatifs au début de la poussée.')}`)}
    ${panel('Bilan des trois politiques',h`
      ${table(['Suite','≥ 2 poses','Calme','Chutes','Rechutes','Contacts internes','Autres appuis','Dérive méd.','Glisse méd.'],
        arms.map(([k,a])=>[k,a.placed,a.calm,a.fell,a.repeatFalls,a.selfContact,a.nonfoot,mm(a.travelMm.median),mm(a.slipMm.median)]))}
      ${note('Après réception, la dérive cumule le trajet horizontal des origines des pieds chargés et la glisse suit leurs points matériels. Une chute peut allonger le cumul. Les contacts et autres appuis sont comptés en essais.')}
      ${hint('« Un pas de plus » est un complément décidé après la comparaison libre / maintien. Les 64 impulsions sont les mêmes. Une autorisation de départ ne garantit pas une nouvelle réception.')}`)}
    ${more('Pourquoi huit gains sans deuxième pose comptée ?',h`
      <p>Le second mouvement déplace le pied de 279 à 326 mm, mais la charge est interrompue au bout de 3 à 6 intervalles consécutifs. Le compteur en exige 40. Une nouvelle séparation, trop basse et trop courte, précède le retour durable de la charge.</p>
      ${table(['Impulsion','Levée','Commande','Trajet','Garde ≥ 8 mm','Recharge > 30 N'],
        r.flights.details.filter(t=>t.missed==='reload').map(t=>[t.id,sec(t.lift),sec(t.command),
          mm(t.travelMm),t.high+' int.',t.reload+' int.']))}
      ${note('Les séparations avant la première réception font partie de l’histoire commune. Le CSV Séparations du pied conserve aussi les mouvements refusés.')}`)}
    `);
  let index=plan.second.angles.indexOf(180)*plan.second.pulses.length;
  function show(){
    const mode=byId('policies').value,comp=s.comparisons[mode];
    const group=mode==='only'?'only':'unmodified',base=mode==='later'?'only':'hold';
    byId('contrast').textContent=`${comp.gains.length} gains et ${comp.losses.length} pertes d’arrêt · ${comp.fallsAvoided.length} chutes évitées et ${comp.newFalls.length} nouvelles chutes.`;
    const columns=[['Angle'],...plan.second.pulses.map(([f,t])=>[f+' N · '+fmt(t*1000/hz,2)+' ms'])];
    const lines=plan.second.angles.map(degrees=>[degrees+'°',...plan.second.pulses.map(([f,t])=>{
      const match=all.filter(a=>a.degrees===degrees&&a.newtons===f&&a.forceTicks===t);
      const data=modes.map(k=>match.find(a=>a.condition===k));
      const first=match.find(a=>a.condition===group).stop,second=match.find(a=>a.condition===base).stop;
      return [data,keys[first?second?2:0:second?1:3],degrees+'° · '+f+' N · '+t+' intervalles'];
    })]);
    matrix('secondMatrix',[columns],lines,index,(values,code)=>{
      const v=values[0];
      index=plan.second.angles.indexOf(v.degrees)*plan.second.pulses.length+
        plan.second.pulses.findIndex(([f,t])=>f===v.newtons&&t===v.forceTicks);
      return h`<div class="row"><h3>${v.degrees}° · ${v.newtons} N · ${v.forceTicks} intervalles</h3>
        ${pill(code.label,code.style)}</div>
        <p class="note">Première réception · pied ${foot(v.first)} à ${sec(v.gate)}</p>
        ${replay(v.id)}
        ${table(['Suite','Départs','Poses','2ᵉ pied','2ᵉ réception','Chute','Calme final','Arrêt'],
          values.map(t=>[label[t.condition],t.launches,t.placed,foot(t.secondFoot),sec(t.loaded),sec(t.firstFall),fmt(t.calmS,4)+' s',ok(t.stop)]))}
        ${table(['Après réception','Dérive','Glisse','Contacts · int.','Autres appuis · int.','Écart normal moyen'],
          values.map(t=>[label[t.condition],mm(t.travelMm),mm(t.slipMm),fmt(t.selfTicks),fmt(t.otherTicks),fmt(t.meanErrorN,2)+' N']))}`;
    });
  }
  show();
  byId('policies').onchange=show;
}

function restartPage(){
  const {byCondition:stats,inputs}=r.restart;
  const labels={handoff:'Relais',transfer:'Transfert','transfer+40':'+50 ms','transfer+160':'+200 ms','transfer+400':'+500 ms',
    share:'Charge',calm200:'0,25 s',calm400:'0,50 s',calm600:'0,75 s',quiet:'1 s'};
  const keys=[key('✓','Marche et arrêt','good'),key('×','Rechute','bad'),key('–','Sans départ','muted'),key('!','Autre échec','warn')];
  const outcome=t=>keys[t.strict?0:t.repeated?1:t.startTick==null?2:3];
  const groups=Map.groupBy(rows('restart'),t=>t.id);
  const conditions=Object.keys(labels);
  const trials=Array.from(groups.values(),items=>{
    const v=items[0],name=v.fallDeg+'° → '+v.walkDeg+'°';
    return [name,...conditions.map(k=>{
      const t=items.find(a=>a.condition===k);
      return [t,outcome(t),name+' · '+labels[k]];
    })];
  });
  const result=k=>[labels[k],stats[k].strict+' / '+inputs,'réussites · '+stats[k].fellAgain+' rechutes'];
  mount(main,h`${title('06 · Reprise après GetUp','Quand relancer la marche ?',
    'Après la chute sous 120 N, une poussée de 35 N sollicite le même mannequin pendant 4,5 s. Aucune réinitialisation ne sépare le relevage et la reprise.')}
    ${kpis(['handoff','transfer','transfer+400','quiet'].map(result))}
    ${panel('Seize enchaînements, dix instants de reprise',h`
      ${legend(keys)}
      <div class="gap" id="restartMatrix"></div>
      ${note('Les angles indiquent les directions de chute puis de marche. Les délais de 50, 200 et 500 ms partent du transfert commandé. « Charge » désigne la première variation de cinq points de la part de charge droite depuis le relais.')}`)}
    ${panel('Tentatives, rechutes et reprises',h`
      ${table(['Départ','Essais','Tentatives','Avortées','En cours','Relais','Rechutes','Marche','Arrêt','Les deux'],
        conditions.map(k=>{
          const t=stats[k];return [labels[k],t.started,t.attempts,t.aborted,t.open,t.handoffs,t.repeatFalls,t.walk,t.stop,t.strict];
        }))}
      ${note('Chaque essai inclut la chute imposée. Le total des tentatives comprend les nouvelles tentatives après rechute. Les trois durées de calme abrégées et le changement de charge sont exploratoires.')}
      ${hint('Les départs au calme exigent aussi quatre secondes depuis la fin de la poussée initiale. Ces mesures sur les mêmes séquences ne déterminent aucun délai universel de sécurité.')}`)}
    ${more('À 94°, combien de tentatives selon la version ?',h`
      ${note('Poussée initiale seule, jusqu’à une seconde calme. La dernière colonne compare la trajectoire intégrale à celle de la version actuelle.')}
      ${table(['Révision','Chutes','Tentatives','Abandons','Relais','Durée','Identique'],
        r.restart.history94.map(t=>[t.revision.slice(0,7),t.falls,t.attempts,t.aborted,t.rises,
          fmt(t.elapsed,5)+' s',t.sameTrajectory?'Oui':'Non']))}`)}
    `);
  matrix('restartMatrix',[[['Événement'],['Relais / transfert',5],['Charge'],['Calme continu',4]],
    [['Chute → marche'],...Object.values(labels).map(v=>[v])]],trials,1,t=>h`
      <div class="row"><h3>${t.fallDeg}° → ${t.walkDeg}° · ${labels[t.condition]}</h3>
        ${pill(outcome(t).label,outcome(t).style)}</div>
      ${table(['Départ','Après relais','Pied D','Pied G','Tentatives','Rechutes','Poses','Marche','Arrêt'],
        [[sec(t.startTick),sec(t.afterHandoff),fmt(t.rightN,1)+' N',fmt(t.leftN,1)+' N',t.attempts,t.repeated,
          t.placements,ok(t.walk),ok(t.stop)]])}
      ${replay(t.id)}
      ${note(`Relais à ${sec(t.handoffTick)} · transfert à ${sec(t.transferTick)} · changement de charge à ${sec(t.shareTick)} · première rechute à ${sec(t.firstRepeatTick)}.`)}`);
}

const requirements={balanceTests:'Tests d’équilibre B',strictWalkAndStop:'Marches et arrêts stricts B',
  newTurnFalls:'Nouvelles chutes en virage',lostTurnPasses:'Réussites perdues en virage',
  newTransitionFalls:'Nouvelles chutes en transition',disabledIdentical:'Guidage désactivé identique à A',
  balanceTestsA:'Tests d’équilibre A',balanceTestsB:'Tests d’équilibre B',
  previousTrialsIdentical:'Ancien guidage · commandes',previousGetUpsIdentical:'Ancien guidage · relevages',
  previousFixedPushesIdentical:'Ancien guidage · poussées',validation:'Disque direct · validation',
  diagnostic:'Disque direct · diagnostic',replication:'Disque direct · réplication',fresh:'Disque direct · complément',
  directInactive:'Intervalles guidés en direct',preservePullTurns:'Virages en traction',
  assistedHistory:'Disque assisté · historique',assistedFreshNewFalls:'Nouvelles chutes assistées',
  assistedFreshLostPasses:'Réussites perdues avec assistance',active:'Gestes assistés avec guidage'};
const expectation=v=>typeof v==='boolean'?(v?'Oui':'Non'):fmt(v,5);
const rules=group=>table(['Critère','Mesuré','Seuil','Verdict'],Object.entries(group).map(([k,v])=>[
  requirements[k],expectation(v.actual),v.op+' '+expectation(v.expected),decision(v)]));
function physicsPage(){
  const {tests,turns,criteria:c,fixed,recovery}=r,all=rows('physics');
  const gates={physical:'Physique',pad:'Disque et historiques',assisted:'Assistance',walk:'Marche',run:'Course'};
  const selectGroup=t=>t.assist&&!t.id.startsWith('fresh-')?'history':t.group;
  const labels={grid:'Directions fixes',reserve:'Réserve',long:'Série longue',validation:'Validation directe',
    history:'Historique assisté','fresh-direct':'Nouveaux directs','fresh-assisted':'Nouveaux assistés',getUp:'GetUp'};
  const mode=k=>[k,...[tests[k].pass,tests[k].tests,tests[k].fail].map(v=>fmt(v)),tests[k].failed.join(', ')||'—'];
  const summary=([k,t])=>[k,fmt(t.n),fmt(t.Balance.passed),fmt(t.GuidedBalance.passed),t.lost.length,t.gained.length,
    t.newFalls.length,fmt(t.identical),fmt(t.GuidedBalance.active)];
  mount(main,h`${title('07 · Critères de qualification','Essais physiques et contrôles',
    'La relecture vérifie séparément les seuils principaux, le disque direct et le disque assisté. Une comparaison historique sans les entrées ou le contrôleur d’origine demeure indisponible.')}
    ${kpis([['Équilibre A',tests.Balance.pass+' / '+tests.Balance.tests,'tests de régression'],
      ['Équilibre B',tests.GuidedBalance.pass+' / '+tests.GuidedBalance.tests,'mêmes assertions'],
      ['Poussées B',fmt(fixed.GuidedBalance.passed)+' / '+fmt(fixed.n),'marche et arrêt'],
      ['Identité en direct',fmt(turns.direct.identical)+' / '+fmt(turns.direct.n),'trajectoires A et B']])}
    ${panel(c.promote?'Tous les critères sont atteints':'Le profil reste expérimental',h`
      <ul class="gates">${Object.entries(c.gates).map(([k,v])=>h`<li>${gates[k]} ${status(v)}</li>`)}</ul>
      ${note('Les seuils sont vérifiés sur les entrées du protocole. Les cycles supplémentaires de course sont exclus de la décision. Les résultats d’une nouvelle exécution ne remplacent pas une signature historique.')}`)}
    <div class="split">
      ${panel('Protocole principal',h`${rules(c.checks)}
        <h3 class="gap">Disque assisté</h3>${rules(c.aid)}`)}
      ${panel('Complément au disque',h`${rules(c.supplemental)}`)}
    </div>
    ${panel('Résultats par famille',h`
      ${table(['Famille','Essais','Réussites A','Réussites B','Pertes','Gains','Chutes en plus¹','Identiques','Guidés'],
        [['Fixes',fixed],...Object.entries(turns.series).map(([k,t])=>[labels[k],t]),['Relevages',recovery]].map(summary))}
      ${note('¹ Nombre d’essais avec une chute nouvelle ou davantage de chutes. « Identiques » désigne les signatures de trajectoire A et B sur tous les intervalles. Les 4 relevages incluent chacun une chute imposée.')}
      ${table(['Contrôleur','Réussis','Tests','Échecs','Tests rejetés'],['Balance','GuidedBalance'].map(mode))}`)}
    ${panel('Temps de poussée avec assistance',h`
      ${note('Pour un même geste, le disque peut interrompre la poussée et la reprendre à des instants différents. Les durées cumulent uniquement les intervalles avec force.')}
      <div id="timing">${table(['Famille','Demandé','Appliqué A','Appliqué B','B plus court','Même durée','B plus long','Écart maximal'],
        Object.entries(turns.timing).map(([k,t])=>[labels[k],sec(t.requestedTicks),sec(t.appliedTicksA),sec(t.appliedTicksB),
          t.shorter,t.same,t.longer,sec(t.absoluteTicks.max)]))}</div>
      ${note('Le temps demandé et les deux temps appliqués sont cumulés par famille. L’écart maximal est pris en valeur absolue sur un même essai. Deux durées égales ne garantissent pas des forces identiques.')}`)}
    ${panel('Rechercher une commande physique',h`
      <div class="toolbar gap">
        ${select('family','Famille',{all:'Toutes',...labels})}
        ${select('issue','Issue',{all:'Toutes',failed:'Échec A ou B',lost:'Réussite perdue',gain:'Réussite gagnée',
          falls:'Au moins une chute',active:'Guidage actif',different:'Trajectoires distinctes',timing:'Durées de poussée distinctes'})}
        <label>Identifiant<input id="physId" type="search" placeholder="validation/176"></label>
      </div>
      <p class="note" role="status" id="physCount"></p>
      <button id="resetTrials" class="gap" hidden>Voir tous les essais</button>
      <div id="physRows"></div>
      <div class="row gap"><button id="prev">Précédent</button><button id="next">Suivant</button></div>
      ${note('Les signatures SHA-256 complètes des trois commandes se trouvent dans le CSV Tests physiques.')}`)}
  `);
  let page=0;
  function show(){
    const family=byId('family').value,issue=byId('issue').value,q=byId('physId').value.trim().toLowerCase();
    const filter={all:()=>true,failed:t=>!t.passA||!t.passB,lost:t=>t.passA&&!t.passB,gain:t=>t.passB&&!t.passA,
      falls:t=>t.fallsA+t.fallsB>0,active:t=>t.guidedTicks>0,different:t=>!t.sameAB,timing:t=>t.appliedDeltaTicks!=null&&t.appliedDeltaTicks!==0};
    const shown=all.filter(t=>(family==='all'||selectGroup(t)===family)&&filter[issue](t)&&t.id.toLowerCase().includes(q));
    const selected=shown.find(t=>t.id.toLowerCase()===q)??(shown.length===1?shown[0]:null);
    const first=page*20,values=shown.slice(first,first+20);
    const line=t=>[t.id,t.forceN,t.degrees!=null?t.degrees+'°':t.from+'° → '+t.to+'°',fmt(t.seconds,5),
      ok(t.passA),ok(t.passB),t.fallsA,t.fallsB,fmt(t.guidedTicks),t.sameAB?'Oui':'Non',ok(t.disabledIdentical)];
    byId('prev').disabled=!page;
    byId('next').disabled=first+20>=shown.length;
    byId('physCount').textContent=shown.length===1?'1 essai':
      shown.length?
      `${fmt(first+1)} – ${fmt(first+values.length)} sur ${fmt(shown.length)} essais`:'Aucun essai ne correspond à ces filtres.';
    byId('resetTrials').hidden=!!shown.length;
    mount('physRows',shown.length?h`
      ${selected?.requestedTicks!=null?h`<p id="applied" class="note">Poussée demandée ${sec(selected.requestedTicks)} · A ${sec(selected.appliedTicksA)} · B ${sec(selected.appliedTicksB)} · écart B − A ${fmt(1000*selected.appliedDeltaTicks/hz,3)} ms</p>`:''}
      ${selected?replay(selected.id):''}
      ${table(['Identifiant','N','Direction','Durée · s','A','B','Chutes A','Chutes B','Int. guidés','A = B','Inactif = A'],values.map(line),true)}`:'');
  }
  byId('prev').onclick=()=>{page--;show()};
  byId('next').onclick=()=>{page++;show()};
  byId('family').onchange=byId('issue').onchange=byId('physId').oninput=()=>{page=0;show()};
  byId('resetTrials').onclick=()=>{
    byId('physId').value='';
    byId('family').value=byId('issue').value='all';
    page=0;
    show();
    byId('physId').focus();
  };
  show();
}

function archivesPage(){
  const a=r.archives;
  mount(main,h`${title('08 · Traçabilité','Archives retrouvées et pièces manquantes',
    `L’inventaire porte sur ${a.heads} têtes de branche, ${a.pulls} têtes de demandes de fusion et ${a.tags} étiquette à la révision ${a.revision.slice(0,7)}. Les correspondances exigent les octets attendus.`)}
    ${kpis([['Révisions',a.commits,'parcourues dans Git'],['Fichiers Git',fmt(a.blobs),'objets distincts'],
      ['Chemins vérifiés',a.recoverable,a.distinctBlobs+' contenus distincts'],
      ['Traction',a.pull.filter(t=>t.available).length+' / '+a.pull.length,'originaux accessibles']])}
    ${panel('Tractions d’octobre',h`${a.pull.map(t=>h`<div class="detail">
      <div class="row"><code>${t.path}</code>${t.available?pill('Vérifiée','good'):status('unavailable')}</div>
      <p class="mono">${t.expected?'SHA-256 attendu · '+t.expected:'Empreinte de référence inconnue'}</p>
      </div>`)}
      ${hint('La vérification portable de l’algèbre reste distincte de la reproduction historique, qui requiert ces trois pièces.')}`)}
    <div class="split">
      ${panel('Manifestes et catalogue',h`${table(['Source','Vérifications'],[
        ['Catalogue initial',a.verified+' empreintes'],['Versions de manifestes',a.manifestVersions],
        ['Archives incluses',a.included.found+' / '+a.included.n],['Archives exclues',a.excluded.found+' / '+a.excluded.n],
        ['Objets gzip décompressés',a.gzip]])}${note('Une référence répétée dans deux manifestes compte deux fois. Les chemins restaurés sont dédoublonnés.')}`)}
      ${panel('Fichiers externes recherchés',h`${table(['Groupe','Attendus','Correspondances','Contenus'],
        Object.entries(a.external).map(([k,t])=>[k,t.n,t.found,t.rawDistinct]))}
        ${note('La commande de restauration n’écrit que les entrées identifiées et vérifiées. Les journaux P1 constituent de nouvelles exécutions.')}`)}
    </div>`);
}

const pages={
  coordination:['Coordination',gaitPage,'pairs'],contacts:['Contacts',contactPage,'example'],
  terrain:['Terrains',terrainPage,'terrain'],symetrie:['Symétrie',symmetryPage,'symmetry'],
  pas:['Second pas',secondPage,'second'],reprise:['GetUp',restartPage,'restart'],
  controles:['Contrôles A/B',physicsPage,'physics'],archives:['Archives',archivesPage,null]
};
function navigate(){
  const current=location.hash.slice(1);
  if(current==='mesures'&&main.children.length>1)return;
  const key=Object.hasOwn(pages,current)?current:'coordination';
  const [name,render,dataset]=pages[key];
  const nav=byId('nav');
  for(const a of nav.children){
    if(a.hash==='#'+key){
      a.setAttribute('aria-current','page');
    }else a.removeAttribute('aria-current');
  }
  byId('csv').value=dataset??'';
  byId('save').disabled=!dataset;
  document.title=name+' · Validation P1 · Laboratoire Humain';
  render();
  window.scrollTo(0,0);
}
mount('csv',h`<option value="" disabled hidden>Choisir un tableau</option>${opts(names)}`);
byId('csv').onchange=()=>{byId('save').disabled=!byId('csv').value};
byId('save').onclick=exportCSV;
mount('nav',Object.entries(pages).map(([key,[name]])=>h`<a href="#${key}">${name}</a>`));
window.addEventListener('hashchange',navigate);
navigate();
