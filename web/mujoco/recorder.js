// Observateur de la scène. Les images ne conservent aucune vue du tas WASM.
// Les contacts doivent être lus entre mj_step et le rafraîchissement du modèle.
import {sole, tilt, vec} from './recovery.js';
import {sampleExpression} from './expression.js';
import {flat,heightAt,terrainClearance} from './terrain.js';

const RIGHT = 7, LEFT = 10;
const GETUP_PHASES = {'passive-fall':'Chute passive','SLOW-moving':'Relevage SLOW',
  'SLOW-holding':'Réception','SLOW-continuation':'Suite SLOW'};
const isFoot = id => id === RIGHT || id === LEFT;
const crossXY = (a,b,c) => (b[0]-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(b[1]-a[1]);

// Conserver les appuis dégénérés. Un point ou un segment n'a pas d'intérieur.
export function supportHull(points) {
  const sorted = [...points].sort((a,b) => a[0]-b[0] || a[1]-b[1]);
  const unique = sorted.filter((p,i) => !i || p[0] !== sorted[i-1][0] || p[1] !== sorted[i-1][1]);
  if (unique.length < 3) return unique;
  function half(list) {
    const chain = [];
    for (const p of list) {
      while (chain.length > 1 && crossXY(chain.at(-2),chain.at(-1),p) <= 0) chain.pop();
      chain.push(p);
    }
    chain.pop();
    return chain;
  }
  return half(unique).concat(half(unique.reverse()));
}

// Distance euclidienne aux segments, y compris au-delà des coins du polygone.
export function signedMargin(hull, point) {
  if (!point || !hull.length) return null;
  let inside = hull.length >= 3, distance = Infinity;
  for (let i=0; i<hull.length; ++i) {
    const a = hull[i], b = hull[(i+1) % hull.length];
    if (crossXY(a,b,point) < 0) inside = false;
    const dx=b[0]-a[0], dy=b[1]-a[1], x=point[0]-a[0], y=point[1]-a[1];
    const u = Math.max(0, Math.min(1, (x*dx+y*dy)/(dx*dx+dy*dy || 1)));
    distance = Math.min(distance, Math.hypot(x-u*dx,y-u*dy));
  }
  return inside || !distance ? distance : -distance;
}

function divergent(com,velocity,terrain) {
  const h=com[2]-heightAt(terrain,com[0],com[1]);
  if (!(h > 0)) return null;
  const tau = Math.sqrt(h/9.81);
  const x=com[0]+tau*velocity[0],y=com[1]+tau*velocity[1];
  return [x,y,heightAt(terrain,x,y)];
}

function ground({mj, model, data, contactBuffer, terrain}) {
  const contacts = data.contact, ids = model.geom_bodyid;
  const points = [], reactions = [];
  const relief=terrain?.blocks.length;
  let x=0, y=0, z=0, load=0;
  try {
    for (let i=0; i<data.ncon; ++i) {
      const c = contacts.get(i);
      try {
        const a=ids[c.geom1], b=ids[c.geom2], body=a||b;
        if ((a && b) || !isFoot(body)) continue;
        mj.mj_contactForce(model,data,i,contactBuffer);
        const f = contactBuffer.GetView();
        if (f[0] <= 0) continue;
        const position=c.pos, frame=c.frame, sign=a===0 ? 1 : -1;
        let foot = reactions.find(r => r.body === body);
        if (!foot) {
          foot = {body,point:[0,0,0],force:[0,0,0],weight:0};
          reactions.push(foot);
        }
        // Rotation de la base du contact vers le monde, signe côté mannequin.
        const component = k => sign*(frame[k]*f[0]+frame[k+3]*f[1]+frame[k+6]*f[2]);
        const fx=component(0), fy=component(1), fz=component(2);
        foot.force[0]+=fx; foot.force[1]+=fy; foot.force[2]+=fz;
        // Sur des faces non coplanaires, représenter le barycentre des
        // charges normales. Un choc contre une contremarche peut avoir Fz=0.
        const weight=relief?f[0]:fz;
        foot.weight+=weight;
        for (let k=0; k<3; ++k) foot.point[k] += position[k]*weight;
        x += position[0]*weight-(relief?0:position[2]*fx);
        y += position[1]*weight-(relief?0:position[2]*fy);
        if(relief)z+=position[2]*weight;
        load += weight;
        if (f[0] > .1) points.push([position[0],position[1],relief?position[2]:0]);
      } finally { c.delete(); }
    }
  } finally { contacts.delete(); }
  for (const r of reactions) for (let k=0; k<3; ++k) r.point[k] /= r.weight;
  return {points,reactions,cop:load>0 ? [x/load,y/load,z/load] : null};
}

function appliedForces(p,getup) {
  const forces = getup?.lastExternal ?? p.data.xfrc_applied;
  const result = [];
  for (let body=1; body<p.model.nbody; ++body) {
    const i=body*6;
    if (!forces[i] && !forces[i+1] && !forces[i+2]) continue;
    const force=vec(forces,i), torque=vec(forces,i+3);
    // Deux efforts simultanés sur le même solide sont une résultante au CdM.
    const singleGrab = body===p.grab?.body && Math.abs(Math.hypot(...force)-p.lastForce)<1e-9;
    const point = singleGrab ? [...p.grab.previous] : vec(p.data.xipos,3*body);
    result.push({body,point,force,torque});
  }
  return result;
}

function footSupport(bodyContact,left,right) {
  if (left == null || right == null) return '—';
  if (bodyContact) return 'Autre appui';
  if (left>=3) return right>=3 ? 'Deux pieds' : 'Pied gauche';
  return right>=3 ? 'Pied droit' : 'Pieds déchargés';
}

function clearance(geometries,body) {
  let z=Infinity;
  for (const g of geometries) if (g.body===body) z=Math.min(z,Math.min(g.a[2],g.b[2])-g.radius);
  return z;
}

function sample(p,mode,recovery,getup,solved) {
  const d=p.data, state=recovery?.state, loads=p.reactions.normalLoads;
  // Le chemin Passif/Équilibre n'actualise pas spontanément ces deux caches.
  // mj_subtreeVel lit les vitesses spatiales sans toucher à l'état intégrable.
  if (!getup && !recovery) p.mj.mj_subtreeVel(p.model,d);
  const com=vec(d.subtree_com,3), velocity=vec(d.subtree_linvel,3);
  const measured=(!!getup || p.reactions.atTime>0 || !!solved) && Object.values(loads).every(n=>Number.isFinite(n)&&n>=0);
  const left=measured ? loads[LEFT]??0 : null, right=measured ? loads[RIGHT]??0 : null;
  const bodyContact=measured && Object.entries(loads).some(([b,n]) => !isFoot(+b) && n>=3);
  const geometries=p.geometries(), points=solved?.points??[], hull=supportHull(points);
  const dcm=solved ? solved.dcm : divergent(com,velocity,p.terrain);
  const external=solved?.external??appliedForces(p,getup);
  const net=[0,0,0];
  for (const e of external) for (let k=0; k<3; ++k) net[k]+=e.force[k];
  const torques=[], requested=[], actuator=d.qfrc_actuator, ctrl=d.ctrl;
  let saturated=0;
  for (const j of p.joints) {
    torques.push(actuator[j.v]);
    requested.push(p.command[j.a]?.requested??null);
    if (Math.abs(ctrl[j.a])>=1) ++saturated;
  }
  const g=p.grab;
  const forecastValid=g && !p.fallen && !recovery?.memory.abort && p.command.length;
  const gap=id=>p.terrain?.blocks.length?terrainClearance(p,id):clearance(geometries,id);
  const leftClear=gap(LEFT), rightClear=gap(RIGHT);
  return {
    t:d.time, steps:p.steps, reactionTime:solved?.reactionTime??(getup?.ticks ? d.time-p.dt : null),
    mode, terrain:p.terrain, geometries, xpos:d.xpos.slice(), xmat:d.xmat.slice(),
    qpos:d.qpos.slice(), qvel:d.qvel.slice(),
    com, velocity, momentum:vec(d.subtree_angmom,3), tilt:tilt(p),
    left, right, leftClear, rightClear, bodyContact, support:footSupport(bodyContact,left,right),
    leftSeparated:left!=null && left<1 && (solved?.leftClear??leftClear)>0,
    rightSeparated:right!=null && right<1 && (solved?.rightClear??rightClear)>0,
    contacts:solved?.contacts??d.ncon, points, hull, reactions:solved?.reactions??[],
    cop:solved?.cop??null, dcm, margin:signedMargin(hull,dcm),
    phase:GETUP_PHASES[getup?.phase]??state?.phase??(p.mode==='balance' ? 'Équilibre' : 'Passif'),
    decision:state?.decision??state?.event??'', targetFoot:state?.support??null,
    forecast:forecastValid && Number.isFinite(state?.margin) && state.margin!==-1 ? state.margin : null,
    reserve:forecastValid && Number.isFinite(state?.reserve) ? state.reserve : null,
    fallen:!!p.fallen, external, force:Math.hypot(...net), forceVector:net,
    grab:g ? {body:g.body,point:p.worldPoint(g.body,g.local),target:[...g.target]} : null,
    torques, requested, saturated,
  };
}

function mark(events,before,after) {
  if (!before) return;
  const add=(label,body)=>events.push({t:after.t,label,body});
  if (!before.grab && after.grab) add('Saisie',after.grab.body);
  if (before.grab && !after.grab) add('Lâcher',before.grab.body);
  if (!after.grab && !before.external.length && after.external.length) add('Poussée',after.external[0].body);
  if (!before.grab && before.measurement?.release==null && after.measurement?.release!=null)
    add('Fin de poussée',before.external[0]?.body);
  if (after.fallen && !before.fallen) add('Chute',1);
  for (const [side,id,name] of [['left',LEFT,'G'],['right',RIGHT,'D']]) {
    if (before[side]==null || after[side]==null) continue;
    if (!before[side+'Separated'] && after[side+'Separated']) add('Séparation '+name,id);
    if (before[side]<3 && after[side]>=3) add('Charge '+name,id);
  }
}

export class Recorder {
  frames = [];
  markers = [];
  truncated = false;
  #solved = null;
  #names = [];
  #limit;

  constructor(limit=2400) {
    if (!Number.isInteger(limit) || limit<2) throw Error('Capacité de relecture invalide');
    this.#limit=limit;
  }

  // Appeler sur le dernier sous-pas à afficher, avant Recovery.refresh ou forward.
  inspect(p) {
    const d=p.data;
    p.mj.mj_subtreeVel(p.model,d);
    const gap=id=>p.terrain?.blocks.length?terrainClearance(p,id):sole(p,id);
    this.#solved={
      t:d.time, reactionTime:d.time-p.dt, contacts:d.ncon, ...ground(p),
      leftClear:gap(LEFT), rightClear:gap(RIGHT), external:appliedForces(p),
      dcm:divergent(vec(d.subtree_com,3),vec(d.subtree_linvel,3),p.terrain)
    };
  }

  capture(p,mode,recovery=null,getup=null,measurement=null) {
    const frames=this.frames, t=p.data.time, last=frames.at(-1);
    if (last && t<last.t) throw Error('Commencez une nouvelle prise après réinitialisation');
    if (!last) this.#names=p.joints.map(j=>j.name);
    const solved=!getup && this.#solved?.t===t ? this.#solved : null;
    const frame=sample(p,mode,recovery,getup,solved);
    frame.measurement=measurement;
    // Image courante toujours disponible. Garder au plus 100 images/s simulée
    // dans l'historique pour couvrir un essai entier, même au ralenti.
    if (last && (t===last.t || frames.length>=2 && last.t-frames.at(-2).t < .01-1e-9)) {
      frames.pop();
      while (this.markers.at(-1)?.t===last.t) this.markers.pop();
    }
    frame.expression=sampleExpression(frame,frames.at(-1));
    mark(this.markers,frames.at(-1),frame);
    frames.push(frame);
    if (frames.length>this.#limit) {
      frames.shift();
      this.truncated=true;
      while (this.markers[0]?.t<frames[0].t) this.markers.shift();
    }
    return frame;
  }

  at(t) {
    let low=0, high=this.frames.length;
    while (low<high) {
      const mid=(low+high)>>>1;
      if (this.frames[mid].t<=t+1e-9) low=mid+1; else high=mid;
    }
    return this.frames[Math.max(0,low-1)]??null;
  }

  csv() {
    const xyz=(name,unit)=>['x','y','z'].map(axis=>name+'_'+axis+'_'+unit);
    const empty=[null,null,null];
    const foot=(f,id)=>f.reactions.find(r=>r.body===id)?.force??empty;
    const plantar=(f,id)=>{
      const m=f.measurement?.feet[id];
      return [m?.total,m?.net,m?.loaded,m?.speed,m?.impulse,m?.copX,m?.peak,m?.peakTime];
    };
    const headers=['temps_s','reaction_s','mode','appui','gauche_N','droite_N',
      'garde_gauche_m','garde_droite_m','contacts','force_ext_N','inclinaison_rad',
      ...xyz('cdm','m'),...xyz('v','m_s'),...xyz('moment_cinetique','kg_m2_s'),
      'cop_x_m','cop_y_m','dcm_x_m','dcm_y_m','marge_dcm_m','phase','decision',
      'porteur_vise','prevision_100ms_m','reserve_estimee_Nm','saturations',
      'integrations','chute_signalee','separation_gauche','separation_droite',
      ...xyz('reaction_gauche','N'),...xyz('reaction_droite','N'),...xyz('force_ext','N'),
      'corps_saisi',...xyz('prise','m'),...xyz('cible','m'),
      ...this.#names.map(name=>'couple_'+name+'_Nm'),
      ...this.#names.map(name=>'demande_'+name+'_Nm'),
      ...Array.from({length:28},(_,i)=>'qpos_'+i),
      ...Array.from({length:27},(_,i)=>'qvel_'+i),
      'effort_debut_s','effort_fin_s','pas_confirmes','pic_glissement_mm','pied_pic','debut_pic_s',
      'derive_m','derive_apres_m','excursion_m','calme_s','arret_strict','marche_continue',
      'glissement_gauche_500ms_mm','glissement_droit_500ms_mm','progression_lacher_m',
      'dernier_lever_relatif_s','retour_calme_s','assistance_disque','pause_disque_s','essai_marche',
      ...['gauche','droit'].flatMap(side=>['cumul_mm','net_mm','charge_s','vitesse_mm_s','impulsion_Ns',
       'pression_x_mm','pic_mm','debut_pic_s'].map(k=>side+'_'+k)),
      'pas_progressifs','alternance','intervalle_max_s','avance_gauche_m','avance_droit_m','marche_interrompue',
      'appui_indisponible','nouvelles_resolutions','pas_satures','disque_x_N','disque_y_N',
      'terrain','reglage_terrain','adherence'];
    const encode=x=>{
      if (x==null) return '';
      if (typeof x==='number') return String(x).replace('.',',');
      return '"'+String(x).replaceAll('"','""')+'"';
    };
    const rows=[headers.join(';')];
    for (const f of this.frames) rows.push([
      f.t,f.reactionTime,f.mode,f.support,f.left,f.right,f.leftClear,f.rightClear,
      f.contacts,f.force,f.tilt,...f.com,...f.velocity,...f.momentum,
      f.cop?.[0],f.cop?.[1],f.dcm?.[0],f.dcm?.[1],f.margin,f.phase,f.decision,
      f.targetFoot,f.forecast,f.reserve,f.saturated,f.steps,+f.fallen,
      f.left==null?null:+f.leftSeparated,f.right==null?null:+f.rightSeparated,
      ...foot(f,LEFT),...foot(f,RIGHT),...f.forceVector,
      f.grab?.body,...(f.grab?.point??empty),...(f.grab?.target??empty),
      ...f.torques,...f.requested,
      ...f.qpos,...f.qvel,
      f.measurement?.start,f.measurement?.release,f.measurement?.steps,f.measurement?.peak,
      f.measurement?.peakFoot,f.measurement?.peakTime,f.measurement?.drift,
      f.measurement?.release==null?null:f.measurement.postDrift,
      f.measurement?.release==null?null:f.measurement.excursion,f.measurement?.calm,
      f.measurement?.stop==null?null:+f.measurement.stop,
      f.measurement?.walk==null?null:+f.measurement.walk,
      f.measurement?.leftSlip,f.measurement?.rightSlip,f.measurement?.progress,
      f.measurement?.lastLift,f.measurement?.quiet,
      f.measurement?.assist==null?null:+f.measurement.assist,
      f.measurement?.assist==null?null:f.measurement.waitingTime,f.measurement?.trialId,
      ...plantar(f,10),...plantar(f,7),
      f.measurement?.walking?.advancing,f.measurement?.walking?+f.measurement.walking.alternating:null,
      f.measurement?.walking?.maxGap,f.measurement?.walking?.left,f.measurement?.walking?.right,
      f.measurement?.walking?+f.measurement.walking.interrupted:null,
      f.measurement?.solver.unavailable,f.measurement?.solver.retries,f.measurement?.solver.saturated,
      f.measurement?.intent?.[0],f.measurement?.intent?.[1],
      f.terrain?.id??flat.id,f.terrain?.setting,f.terrain?.surface??flat.surface
    ].map(encode).join(';'));
    return '\ufeff'+rows.join('\r\n')+'\r\n';
  }
}
