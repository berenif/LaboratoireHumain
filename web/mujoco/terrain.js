// Le même relief sert aux volumes MuJoCo, au dessin et à la relecture.
// Les dimensions de l’interface sont en cm, sauf l’angle en degrés.
export const terrains={
  flat:{name:'Sol plat',hint:'Essayez la même poussée avec plusieurs niveaux d’adhérence.'},
  slope:{name:'Pente',control:'Inclinaison',min:-12,max:12,start:4,
    hint:'Vers l’avant (+X), un angle positif fait monter et un angle négatif fait descendre. Les flèches pointent vers le haut.'},
  stairs:{name:'Escalier',control:'Hauteur des marches',min:1,max:12,start:5,
    hint:'Poussez vers l’avant (+X) pour aborder la première marche à 32 cm du départ.'},
  beam:{name:'Poutre',control:'Largeur',min:16,max:60,start:32,
    hint:'Suivez la poutre vers l’avant (+X) ou testez l’équilibre avec une poussée latérale.'},
  stones:{name:'Dalles',control:'Écart entre les dalles',min:2,max:25,start:8,
    hint:'Les dalles sont décalées de part et d’autre de l’axe de marche (+X).'},
  hurdles:{name:'Haies',control:'Hauteur des haies',min:2,max:24,start:10,
    hint:'En vue Profil droit, poussez le disque ou tirez une main vers la droite (+X) pour franchir les haies.'}
};
export const surfaces={
  normal:{name:'Normale',friction:1},
  slick:{name:'Réduite',friction:.25},
  ice:{name:'Verglas',friction:.05}
};

export function makeTerrain(id='flat',value=terrains[id]?.start??0,surface='normal'){
  if(!Object.hasOwn(terrains,id)||!Object.hasOwn(surfaces,surface))throw Error('Terrain inconnu');
  const {name,min=0,max=0}=terrains[id];
  if(!Number.isInteger(value)||value<min||value>max)throw Error('Réglage de terrain invalide');
  const blocks=[],size=value/100;
  let base=0;
  // (x,y,z) désigne le centre de la face supérieure, avant rotation autour de Y.
  function block(x,y,z,length,width,height,angle=0){
    blocks.push({x,y,z,length,width,height,angle});
  }
  switch(id){
    case 'slope': {
      const angle=value*Math.PI/180;
      const rise=1.6*Math.abs(Math.sin(angle));
      base=-rise-.09;
      // Le dessous du plan incliné reste sous le plancher, même à son extrémité haute.
      block(0,0,0,3.2,1.4,(2*rise+.09)/Math.cos(angle),angle);
      break;
    }
    case 'stairs':
      for(let i=0;i<5;i++)block(.48+i*.32,0,(i+1)*size,.32,1.2,(i+1)*size);
      break;
    case 'beam':
      base=-.16;
      block(0,0,0,4,size,-base);
      break;
    case 'stones':
      base=-.12;
      for(let i=-3;i<=4;i++)block(i*(.44+size),i ? .09*(-1)**i : 0,0,.44,.42,-base);
      break;
    case 'hurdles':
      for(let i=0;i<3;i++)block(.45+.72*i,0,size,.08,1.3,size);
      break;
  }
  const setting=id==='flat'?'':id==='slope'?(value>0?'+':'')+value+'°':value+' cm';
  const label=[name,setting,surface==='normal'?'':surface==='ice'?'Verglas':'Adhérence réduite'].filter(Boolean).join(' · ');
  return {id,value,surface,setting,label,base,blocks};
}

export const flat=makeTerrain();

export function surfaceAt(terrain,x,y){
  let z=terrain.base,angle=0;
  for(const b of terrain.blocks){
    if(Math.abs(y-b.y)>b.width/2)continue;
    const dx=x-b.x,c=Math.cos(b.angle),s=Math.sin(b.angle);
    const edge=b.length/2*c;
    if(Math.abs(dx)<=edge+1e-12){
      const top=b.z+dx*s/c;
      if(top>z){z=top;angle=b.angle}
    }
    // Au-delà du bord haut, la verticale peut encore couper le flanc incliné.
    else if(dx*s>0)z=Math.max(z,b.z+b.length/2*Math.abs(s)-(Math.abs(dx)-edge)*c/Math.abs(s));
  }
  return {z,angle};
}

export function heightAt(terrain,x,y){
  return terrain?surfaceAt(terrain,x,y).z:0;
}

// Rotation selon -Y. La normale locale vaut (-sin,0,cos).
export function blockCenter(b){
  return [b.x+b.height/2*Math.sin(b.angle),b.y,b.z-b.height/2*Math.cos(b.angle)];
}

export function terrainXML(xml,terrain){
  const {blocks,base,surface}=terrain;
  if(!blocks.length&&surface==='normal')return xml;
  // À priorité égale MuJoCo retient le plus grand frottement des deux
  // géométries. Donner la priorité au revêtement pour les surfaces glissantes.
  // La priorité remplace aussi le mélange sol/corps de solref et solimp.
  // Reprendre ses valeurs mesurées pour isoler l’effet du frottement.
  const grip=surface==='normal'?'':` priority="1" friction="${surfaces[surface].friction} .005 .0001" solref=".0175 1" solimp=".9 .97 .002"`;
  const geoms=[`<geom name="floor" type="plane" pos="0 0 ${base}" size="100 100 .2"${grip}/>`];
  for(const [i,b] of blocks.entries()){
    const size=[b.length/2,b.width/2,b.height/2];
    const quat=[Math.cos(b.angle/2),0,-Math.sin(b.angle/2),0];
    geoms.push(`<geom name="terrain_${i}" type="box" pos="${blockCenter(b).join(' ')}" size="${size.join(' ')}" quat="${quat.join(' ')}"${grip}/>`);
  }
  const floor=/<geom name="floor" type="plane"[^>]*\/>/;
  if(!floor.test(xml))throw Error('Plancher du modèle introuvable');
  return xml.replace(floor,geoms.join('\n    '));
}

// Distance signée entre les capsules de la semelle et le solide le plus
// proche, y compris au bord d’une marche. Appeler avec geom_xpos à jour.
export function terrainClearance({mj,model:m,data:d},foot){
  let distance=Infinity;
  for(let i=m.body_geomadr[foot];i<m.body_geomadr[foot]+m.body_geomnum[foot];i++){
    for(let j=0;j<m.body_geomnum[0];j++){
      const gap=mj.mj_geomDistance(m,d,i,j,Math.max(.001,distance),null);
      distance=Math.min(distance,gap);
    }
  }
  return distance;
}

// Les observateurs de référence calculent la garde par rapport à z=0.
// Adapter seulement leurs pieds pour cette prise, dès la lecture de la pose.
// Un virage peut consulter la garde avant même la résolution des contacts.
export function observeTerrain(p,observer){
  if(p.terrain?.blocks.length)for(const foot of observer.feet){
    const before=foot.before.bind(foot);
    foot.before=world=>{
      before(world);
      foot.z=terrainClearance(world,foot.id);
    };
  }
  return observer;
}
