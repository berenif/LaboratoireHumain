import {$,put} from './inspector.js';
import {flat,makeTerrain,surfaces,terrains} from './terrain.js';
import {drawPreview} from './terrain-view.js';

export function setupTerrain({open,apply}){
  const dialog=$('terrain-setup'),form=$('terrain-form'),choices=$('terrain-choices');
  const range=$('terrain-value'),surface=$('surface'),submit=$('terrain-apply');
  let current,draft,values;
  for(const [id,{name}] of Object.entries(terrains)){
    const label=document.createElement('label'),radio=document.createElement('input');
    radio.type='radio';radio.name='terrain';radio.value=id;
    const canvas=document.createElement('canvas');
    canvas.width=200;canvas.height=100;canvas.setAttribute('aria-hidden','true');
    drawPreview(canvas,id);
    label.append(radio,canvas,name);
    choices.append(label);
  }
  for(const [key,{name}] of Object.entries(surfaces))surface.add(new Option(name,key));
  function update(){
    const id=form.elements.terrain.value;
    draft=makeTerrain(id,values[id],surface.value);
    const {control,hint,min,max}=terrains[id];
    $('terrain-param').hidden=!control;
    if(control){
      put('terrain-control',control);
      Object.assign(range,{min,max,value:draft.value});
      range.style.setProperty('--fill',100*(draft.value-min)/(max-min)+'%');
      put('terrain-setting',draft.setting);
      range.setAttribute('aria-valuetext',draft.setting);
    }
    put('terrain-hint',hint);
    submit.disabled=id===current.id&&draft.value===current.value&&surface.value===current.surface;
  }
  choices.onchange=surface.onchange=update;
  range.oninput=()=>{values[draft.id]=range.valueAsNumber;update()};
  $('terrain').onclick=()=>{
    current=open()??flat;
    values={[current.id]:current.value};
    form.elements.terrain.value=current.id;
    surface.value=current.surface;
    update();
    dialog.showModal();
    dialog.scrollTop=0;
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(submit.disabled)return;
    dialog.close();
    apply(draft);
  };
  let shown;
  return terrain=>{
    const t=terrain??flat;
    if(shown===t)return;
    shown=t;
    const grip=t.surface==='ice'?'Verglas':t.surface==='slick'?'Glissant':'';
    const name=terrains[t.id].name+(t.id==='slope'?' '+t.setting:'');
    put('terrain-name',terrain?[name,grip].filter(Boolean).join(' · '):'Terrain');
    $('terrain').title='Environnement · '+t.label+' (T)';
    $('terrain').setAttribute('aria-label','Environnement · '+t.label);
    $('terrain').classList.toggle('configured',!!terrain);
    $('scenario-terrain').hidden=!terrain;
    for(const id of ['walk-terrain','report-terrain']){
      $(id).hidden=!terrain;
      if(terrain)put(id,t.label+'. Essai hors du protocole sur sol plat.');
    }
  };
}
