import assert from 'node:assert/strict';

// Lire le calque dans le même événement que la pose. Le poignet peut
// dépasser les 44 px autour du contact où l'on cherche les doigts.
export function installContactReader(){
  window.contactPixels=(canvas,{x,y})=>{
    const k=canvas.width/canvas.clientWidth,r=Math.round(150*k);
    const c=canvas.getContext('2d');
    const {data}=c.getImageData(x*k-r,y*k-r,2*r,2*r);
    let cream=0,cuff=0,heart=0,ivory=0,yellow=0,ring=0,corners=0,painted=0;
    // Le polygone d’appui de l’Atelier est vert pur (#008775). Le fil
    // du poignet contient davantage de rouge, y compris dans les côtes.
    const yarn=(red,green,blue)=>red>25&&green-red<98&&green>red+20&&green>blue+6&&blue>red+12;
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]<=230)continue;
      painted++;
      const red=data[i],green=data[i+1],blue=data[i+2];
      if(yarn(red,green,blue))cuff++;
      if(red>145&&red>green*1.7&&green>blue+10&&blue>green*.5)heart++;
      const marker=red>235&&green>220&&blue<155&&Math.abs(green-red)<25;
      if(marker)yellow++;
      const dx=((i/4)%(2*r)-r)/k,dy=(Math.floor(i/(8*r))-r)/k;
      if(Math.abs(dx)>44||Math.abs(dy)>44)continue;
      if(red>145&&red<195&&green>222&&blue>235)corners++;
      const distance=Math.hypot(dx,dy);
      if(distance>=11&&distance<=19&&red>245&&green>240&&blue>219&&blue<237)ivory++;
      if(distance<=16)continue;
      if(marker)ring++;
      if(red>220&&green>200&&blue>175&&red>green+2&&green>blue+6)cream++;
    }
    // La manche en maille arrive d'un coin inférieur.
    // Lire uniquement les deux extrémités de la dernière ligne.
    const w=canvas.width,h=canvas.height;
    const span=Math.ceil(w/4);
    let sleeve=0;
    for(const start of [0,w-span]){
      const {data}=c.getImageData(start,h-1,span,1);
      for(let i=0;i<data.length;i+=4){
        if(data[i+3]>230&&yarn(data[i],data[i+1],data[i+2]))sleeve++;
      }
    }
    return {cream,cuff,heart,ivory,sleeve,yellow,ring,corners,painted};
  };
}

export function checkContactPixels({cream,cuff,heart,ivory,sleeve,yellow,ring},expected){
  const mitten=expected==='glove'||expected==='sleeve';
  assert.equal(cream>30,mitten,'Moufle crème hors du doigt');
  assert.equal(cuff>30,mitten,'Poignet tricoté à proximité du contact');
  if(mitten)assert(heart>8,'Cœur cousu sur la moufle');
  if(expected==='discreet')assert(ivory>30,'Anneau ivoire au point de contact');
  assert.equal(sleeve>5,expected==='sleeve','Manche en option dans un coin inférieur du cadre');
  if(expected==='ring')assert(ring>30,'Anneau jaune de la balle ou du mannequin de référence');
  else assert.equal(yellow,0,'Aucun repère jaune sur le compagnon');
}
