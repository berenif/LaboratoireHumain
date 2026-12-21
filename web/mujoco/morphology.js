// Dimensions du MJCF GetUp distribué. Les deux rotations de taille sont
// dues au quaternion (1,0,-.002,0). Conserver la garde de chute initiale,
// les pieds et les deux décalages de cheville, même à taille constante.
const turn=2*Math.atan(.002);
const back=.260+.165*Math.cos(turn)+.040*Math.cos(2*turn);
const limb=.713*Math.cos(2*turn);
const upper=back+.19+.09;
const referenceMass=40.84402122162133;
const height=upper+limb+.08*Math.cos(2*turn)+.027+.07*Math.sin(2*turn);
// Le point bas dépend de l'orientation des pieds. La hauteur affichée
// dans le bilan est toujours mesurée sur les géométries compilées.
function preset(id,label,spine=1,legs=spine,arms=spine,mass=1){
  const shift=back*(spine-1)+limb*(legs-1);
  return Object.freeze({id,label,spine,legs,arms,rootZ:1.5+shift,
    massKG:mass*referenceMass,heightM:height+shift+.28*(spine-1)});
}
export const bodies=Object.freeze([
  preset('reference','Référence'),
  preset('short','Petite taille',.95),
  preset('tall','Grande taille',1.05),
  preset('light','Masse −10 %',1,1,1,.9),
  preset('heavy','Masse +10 %',1,1,1,1.1),
  preset('arms','Bras +12 %',1,1,1.12),
  preset('legs','Jambes +5 %',1-.05*limb/upper,1.05,1)
]);

export function morphology(id){
  const found=bodies.find(b=>b.id===id);
  if(!found)throw Error('Morphologie inconnue');
  return found;
}

function scale(tag,key,k,offset=0){
  if(k===1)return tag;
  return tag.replace(new RegExp(' '+key+'="([^"]+)"'),(_,raw)=>{
    const a=raw.trim().split(/\s+/).map(Number);
    const values=a.map((v,i)=>i===2?(v+offset)*k-offset:v*k);
    return ' '+key+'="'+values.join(' ')+'"';
  });
}

// Transformer uniquement les primitives connues du corps source. Les
// géométries des terrains, les directions et les plages ne changent pas.
// MuJoCo recalcule les centres et les inerties avant la normalisation en kg.
export function bodyXML(xml,id){
  const {spine,legs,arms,massKG,rootZ}=morphology(id);
  if(id==='reference')return xml;
  if(!xml.includes('<mujoco model="humanoid">')||xml.includes('<compiler'))
    throw Error('Modèle de référence attendu');
  let count=0;
  const stack=[];
  const result=xml.replace(/<\/?body\b[^>]*>|<(?:joint|geom|site)\b[^>]*>/g,tag=>{
    if(tag==='</body>'){stack.pop();return tag}
    if(tag.startsWith('<body ')){
      const name=tag.match(/name="([^"]+)"/)?.[1];
      const factor=/_(upper_arm|lower_arm|hand)$/.test(name)?arms:
        /_(thigh|shin)$/.test(name)?legs:name.endsWith('_foot')?1:spine;
      stack.push(factor);
      count++;
      if(name==='torso')return tag.replace('pos="0 0 1.5"','pos="0 0 '+rootZ+'"');
      if(name.endsWith('_foot'))return scale(tag,'pos',legs,.08);
      // Le point d’attache d’une jambe ou d’un bras appartient au tronc.
      return scale(tag,'pos',/_(thigh|upper_arm)$/.test(name)?spine:factor);
    }
    const factor=stack.at(-1);
    if(!factor)return tag;
    for(const key of ['fromto','pos','size'])tag=scale(tag,key,factor);
    return tag;
  });
  if(count!==16||stack.length)throw Error('Structure du mannequin incompatible');
  return result.replace('<mujoco model="humanoid">',s=>s+'\n  <compiler settotalmass="'+massKG+'"/>');
}

export function dimensions(p){
  let low=Infinity,high=-Infinity;
  for(const g of p.geometries()){
    low=Math.min(low,g.a[2]-g.radius,g.b[2]-g.radius);
    high=Math.max(high,g.a[2]+g.radius,g.b[2]+g.radius);
  }
  return {heightM:high-low,clearanceM:low,massKG:p.model.body_subtreemass[1]};
}
