// Le vol est un geste du contrôleur. Ce calque purement graphique ignore
// les événements et n'avance ni le vol ni le battement des ailes.
export function projectLight(scene,frame){
  const light=frame.light;
  if(!light||!light.alpha)return null;
  const {point,perch,body,alpha,intensity,beat}=light;
  const palm=scene.pose.point(body,point);
  const position=point.map((x,i)=>x+perch*(palm[i]+(i===2?.077:.019*scene.back[i])-x));
  const p=scene.project(position);
  const radius=Math.max(2.45,Math.min(6.6,p.scale*.0165));
  return {...p,radius,body,perch,alpha,intensity,beat};
}

export function drawLight(c,light){
  const {x,y,radius:r,alpha,intensity,beat,perch,body}=light;
  c.save();
  c.translate(x,y);
  c.scale(body===13?r:-r,r);
  c.globalAlpha=alpha*intensity;
  const glow=c.createRadialGradient(0,0,.4,0,0,6.1);
  glow.addColorStop(0,'#fffa8cde');
  glow.addColorStop(.33,'#f9ef6880');
  glow.addColorStop(.71,'#fff37c39');
  glow.addColorStop(1,'#ffef6600');
  c.fillStyle=glow;
  c.fillRect(-6.2,-6.2,12.4,12.4);
  c.globalAlpha=alpha;
  c.rotate(-.43-.2*perch);
  function oval(fill,x,y,a,b,angle=0){
    c.fillStyle=fill;
    c.beginPath();c.ellipse(x,y,a,b,angle,0,tau);c.fill();
  }
  const flap=(.18+.82*beat)*(1-.9*perch);
  oval('#fff9daf2',.36,-.74-flap*.52,.49,1.04,-.47);
  oval('#4c4a24',-1.11,-.18,.72,.69);
  oval('#6a461b',.09,0,1.08,.82);
  oval('#edb22b',.36,0,1.08,.84);
  oval('#fcff9c',.48,-.048,.91,.718);
  oval('#fffff2',.58,-.12,.62,.56);
  oval('#ffffff',-1.34,-.38,.14,.14);
  oval('#fffde4d9',-.54,-.82-flap*.49,.48,.86,.54);
  c.restore();
}
const tau=2*Math.PI;
