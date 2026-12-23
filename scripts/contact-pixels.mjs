import assert from 'node:assert/strict';

// Lire le calque dans le même événement que la pose. Le poignet peut
// dépasser les 44 px autour du contact où l'on cherche les doigts.
export function installContactReader(){
  window.contactPixels=(canvas,{x,y})=>{
    const k=canvas.width/canvas.clientWidth,r=Math.round(150*k);
    const c=canvas.getContext('2d');
    const {data}=c.getImageData(x*k-r,y*k-r,2*r,2*r);
    let cream=0,cuff=0,yellow=0,ring=0,corners=0,painted=0;
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]<=230)continue;
      painted++;
      const red=data[i],green=data[i+1],blue=data[i+2];
      if(blue>red+38&&red>green+4&&green>100)cuff++;
      const marker=red>220&&green>200&&blue<165;
      if(marker)yellow++;
      const dx=((i/4)%(2*r)-r)/k,dy=(Math.floor(i/(8*r))-r)/k;
      if(Math.abs(dx)>44||Math.abs(dy)>44)continue;
      if(red>145&&red<195&&green>222&&blue>235)corners++;
      if(Math.hypot(dx,dy)<=16)continue;
      if(marker)ring++;
      if(red>220&&green>200&&blue>175&&red>green+2&&green>blue+6)cream++;
    }
    // La manche, plus pâle que le bord côtelé, arrive d'un coin inférieur.
    // Lire uniquement les deux extrémités de la dernière ligne.
    const w=canvas.width,h=canvas.height;
    const span=Math.ceil(w/4);
    let sleeve=0;
    for(const start of [0,w-span]){
      const {data}=c.getImageData(start,h-1,span,1);
      for(let i=0;i<data.length;i+=4){
        if(data[i+3]>230&&data[i+2]>data[i]+16&&data[i]>data[i+1]+3&&data[i+1]>90)sleeve++;
      }
    }
    return {cream,cuff,sleeve,yellow,ring,corners,painted};
  };
}

export function checkContactPixels({cream,cuff,sleeve,yellow,ring},expected){
  assert.equal(cream>30,expected==='glove','Gant crème hors du doigt');
  assert.equal(cuff>30,expected==='glove','Poignet lavande à proximité du contact');
  if(expected==='glove')assert(sleeve>5,'La manche rejoint un coin inférieur du cadre');
  if(expected==='ring')assert(ring>30,'Anneau jaune de la balle ou du mannequin de référence');
  else assert.equal(yellow,0,'Aucun repère jaune sur le compagnon');
}
