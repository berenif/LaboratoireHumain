// MuJoCo 3.17 renvoie une nouvelle vue Embind à chaque lecture. Ces
// tableaux ont une adresse fixe pendant la vie du modèle ou de MjData.
// Ne jamais retenir les contacts, l'arène du solveur ni un objet à libérer.
// Une extension de la mémoire WASM détache les anciens ArrayBuffer.
const modelKeys=['body_geomadr','body_geomnum','geom_bodyid','body_subtreemass',
  'geom_quat','geom_pos','geom_size','jnt_range','geom_type','body_mass'];
const dataKeys=['xpos','xmat','xipos','subtree_com','subtree_linvel','subtree_angmom',
  'cvel','qpos','qvel','ctrl','xfrc_applied','geom_xpos','geom_xmat',
  'qfrc_actuator','qfrc_bias','qfrc_passive'];

function retainViews(object,keys){
  if(!Object.isExtensible(object))return;
  for(const key of keys){
    if(Object.hasOwn(object,key))continue;
    const property=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(object),key);
    if(!property?.get)continue;
    let view=object[key];
    if(!ArrayBuffer.isView(view)||!view.byteLength)continue;
    Object.defineProperty(object,key,{
      configurable:true,
      get(){
        if(!view?.byteLength)view=property.get.call(this);
        return view;
      },
      set:property.set&&function(value){
        property.set.call(this,value);
        view=null;
      }
    });
  }
}

export function reuseViews(p){
  retainViews(p.model,modelKeys);
  retainViews(p.data,dataKeys);
  return p;
}

// Seulement les DoubleBuffer de taille fixe dont le contrôleur connaît
// la durée de vie. Le tampon des six efforts survit à la séance, d'où la
// restauration des méthodes sur les instances avant de rendre le modèle.
export function reuseBuffers(buffers){
  const retained=[];
  for(const buffer of buffers){
    if(!Object.isExtensible(buffer)||Object.hasOwn(buffer,'GetView'))continue;
    const read=buffer.GetView;
    let view=read.call(buffer);
    if(!ArrayBuffer.isView(view)||!view.byteLength)continue;
    Object.defineProperty(buffer,'GetView',{configurable:true,value(){
      if(!view.byteLength)view=read.call(buffer);
      return view;
    }});
    retained.push(buffer);
  }
  return ()=>{for(const buffer of retained)delete buffer.GetView};
}

// Les deux observateurs emploient readContacts et remettent à zéro leurs
// listes dans before(). Partager la lecture du même intervalle uniquement.
// Les points copiés par readContacts ne sont plus des vues du tas WASM.
export function inspectContacts(p,movement,meter){
  if(movement)movement.inspect(p);
  if(!meter)return;
  if(!movement)return meter.inspect(p);
  for(let i=0;i<2;i++)meter.feet[i].contacts.push(...movement.feet[i].contacts);
}
