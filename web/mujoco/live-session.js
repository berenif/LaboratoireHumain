// Adaptateurs de l'atelier. Le banc P1 signe les octets de Recorder,
// de PadGesture et du moteur de référence.
import loadMujoco from './vendor/mujoco.js';
import {Physics} from './engine.js';
import {bodyXML,compact,morphology} from './compact.js';
import {reuseViews} from './wasm-views.js';
import {Recorder} from './recorder.js';
import {sampleExpression} from './expression.js';
import {PadGesture} from './walk-trial.js';

export async function openingWorld(){
  const source=await fetch('./humanoid.xml');
  if(!source.ok)throw Error('Modèle indisponible');
  const xml=await source.text();
  const physics=reuseViews(new Physics(await loadMujoco(),bodyXML(xml,compact.id)));
  physics.morphology=compact;
  return {physics,xml};
}

export class LiveRecorder extends Recorder {
  capture(p,...args){
    const frame=super.capture(p,...args);
    frame.body=p.morphology?.id??'reference';
    if(p.morphology)frame.morphology=p.morphology;
    if(frame.body===compact.id)frame.expression=sampleExpression(frame,this.frames.at(-2));
    return frame;
  }
  csv(){
    const text=super.csv();
    if(this.frames[0]?.adaptation||!this.frames[0])return text;
    const rows=text.split('\r\n');
    rows[0]+=';corps;taille_m;masse_kg';
    this.frames.forEach(({body},i)=>{
      const {heightM,massKG}=morphology(body);
      rows[i+1]+=';'+body+';'+String(heightM).replace('.',',')+';'+String(massKG).replace('.',',');
    });
    return rows.join('\r\n');
  }
}

export class LiveGesture extends PadGesture {
  constructor(start,body='reference'){
    super(start);
    this.body=body;
  }
  withStart(start){
    const copy=super.withStart(start);
    if(copy===this)return this;
    return Object.assign(new LiveGesture(start,this.body),copy);
  }
  matches(other){return this.body===(other.body??'reference')&&super.matches(other)}
  serialize(){
    return JSON.stringify({...JSON.parse(super.serialize()),morphology:this.body})+'\n';
  }
  static parse(text){
    const gesture=PadGesture.parse(text);
    if(!gesture)return null;
    const {morphology:body='reference'}=JSON.parse(text);
    try{morphology(body)}catch{return null}
    return Object.assign(new LiveGesture(gesture.startTick,body),gesture);
  }
}

// PadDrive, BalanceMeter et MovementObserver sont aussi utilisés par
// les campagnes publiées. Pour leurs seuls seuils de posture (chute à
// 90 cm, station à 140 cm), exprimer la hauteur de la tête à l'échelle
// du témoin. Les appuis, vitesses, forces et positions mesurées gardent
// leurs unités. Ce tampon n'est jamais fourni au moteur ni au rendu.
export function postureReader(p){
  if(p.morphology?.id!==compact.id)return ()=>p;
  const xpos=new Float64Array(p.data.xpos.length);
  const world=Object.create(p);
  world.data=new Proxy(p.data,{get:(data,key)=>key==='xpos'?xpos:data[key]});
  return ()=>{
    xpos.set(p.data.xpos);
    xpos[8]=.107+(xpos[8]-.107)/compact.spine;
    return world;
  };
}
