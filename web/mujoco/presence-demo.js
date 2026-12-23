// Une miniature indépendante de la physique. Une seule fiche est animée
// à la fois. En mouvement réduit on garde une pose et ses points de contact.
const suites={
  highFive:['five'],shoulder:['shoulder','palm'],forearm:['bend'],elbow:['elbow'],
  resist:['extend','bend'],double:['palm','other'],mirror:['raise','mirror'],
  rhythm:['palm','other','palm'],leader:['raise','other'],reverse:['other','raise'],
  finish:['raise','other'],invite:['open','palm'],greeting:['palm','wave'],
  teach:['raise','palm','mirror'],practice:['raise','mirror'],ritual:['wave','palm'],
  secret:['raise','other','five'],duel:['raise','other','mirror']
};
const ink='#10294c',gold='#d26927',teal='#24665b';

// Coordonnées de chaque coude et de chaque main dans le repère du torse.
const down=[33,55,28,61],palm=[29,56,22,47],raise=[26,51,17,30];
const shapes={
  rest:[],shoulder:[],palm:[palm],other:[down,palm],open:[palm,palm],
  raise:[raise],mirror:[down,raise],wave:[[29,43,23,23]],
  five:[[25,42,16,19]],elbow:[[19,56,33,66],[34,58,27,64]],
  extend:[[29,54,18,49],[35,54,27,63]],bend:[[27,60,17,46]],
  steady:[[30,55,21,51],[30,55,21,51]],guard:[[32,57,38,53],[32,57,38,53]]
};

export function demonstration(item,reduced){
  const {demo,id}=item;
  const ball=['left','ball','hoop'].includes(demo);
  const alternate=id==='rally'||id==='cooperative';
  const walking=['walk','path','guide','tiles','home','stop'].includes(demo);
  const suite=suites[id];
  const frames=suite?['rest',...suite.flatMap(sign=>[sign,sign,'rest'])]:
    alternate?['rest','rest','hit','hit','rest','rest','rest','rest','otherHit','otherHit','rest','rest','rest']:
    ball?['rest','rest','hit','hit','rest','rest','rest']:
    walking?['rest','step','rest','stride','rest','step','rest','rest','rest']:
    ['rest','rest','rest','rest','rest','rest','rest'];
  const duration=alternate?5:suite?Math.max(2.4,suite.length*1.35):id==='gentle'?4:walking?4.7:3.2;
  const atRest=['shoulder','resist','mirror'].includes(id)?2:suite?frames.length-2:id==='obstacle'?7:id==='surprise'?3:
    demo==='head'?2:['squat','rock'].includes(demo)?1:walking?3:2;
  function animate(attr,values,type='translate'){
    if(reduced||values.every(v=>v===values[0]))return '';
    const transform=attr==='transform';
    return '<'+(transform?'animateTransform type="'+type+'"':'animate')+' attributeName="'+attr+
      '" dur="'+duration+'s" values="'+values.join(';')+'" repeatCount="indefinite"/>';
  }
  function tag(name,attributes,content=''){
    let markup='<'+name,animation='';
    for(const [attr,value] of Object.entries(attributes)){
      const series=Array.isArray(value);
      let shown=series?value[atRest]:value;
      if(attr==='transform')shown='translate('+shown+')';
      markup+=' '+attr+'="'+shown+'"';
      if(series)animation+=animate(attr,value);
    }
    return markup+'>'+animation+content+'</'+name+'>';
  }
  const group=(x,y,content)=>tag('g',{transform:frames.map((_,i)=>x[i]+' '+y[i])},content);
  const zero=frames.map(()=>0);
  // Le bord sombre détache l’avant-bras de la joue. La lumière suit le
  // même pli du coude au repos et en mouvement.
  const limb=(d,stroke,width,y)=>'<g transform="translate(0 '+y+')">'+
    tag('path',{d,stroke,'stroke-width':width,'stroke-linecap':'round','stroke-linejoin':'round',fill:'none'})+'</g>';
  const dot=(cx,cy,r,fill)=>tag('circle',{cx,cy,r,fill});
  const spot=(cx,cy,opacity=1)=>tag('circle',{cx,cy,r:8,stroke:teal,fill:'#fff6e45c','stroke-width':1.8,opacity});
  const ellipse=(cx,rx,color,opacity=1)=>tag('ellipse',{cx,cy:93,rx,ry:4,fill:color+'40',stroke:color,opacity,'stroke-width':1.6});
  // Compact portraits are lit with gradients, shared by the body, paws
  // and cheek locks. A prefix per card keeps each inline SVG independent.
  const fill=name=>'url(#demo-'+id+'-'+name+')';
  const swatch=(name,a,b,c)=>'<radialGradient id="demo-'+id+'-'+name+'" cx=".34" cy=".29" r=".74">'+
    '<stop stop-color="'+a+'"/><stop offset=".62" stop-color="'+b+'"/><stop offset="1" stop-color="'+c+'"/></radialGradient>';
  const colors='<defs>'+swatch('room','#fff6e4','#fbead0','#f2d5b6')+
    swatch('blue','#90caff','#579af1','#2962ba')+
    swatch('bib','#fffefc','#fff9f3','#c8d8f2')+swatch('pad','#82c2ff','#5398ed','#3068bf')+
    swatch('tip','#fff8b6','#ffdb52','#ffaf32')+swatch('iris','#0c1a47','#103370','#1580de')+'</defs>';
  const squat=demo==='squat',surprise=id==='surprise',shift=demo==='shift',rock=demo==='rock';
  const foot=demo==='foot',obstacle=id==='obstacle',stop=demo==='stop';
  const paused=i=>stop&&i>=3&&(id==='freeze'||i<6);
  const lifted=i=>foot&&i>=2&&i<=4||obstacle&&(i===6||i===7);
  const lean=shift||foot?[0,5,7,7,7,4,0]:surprise?[0,-4,0,-6,0,0,0]:rock?[0,-6,0,6,0,-6,0]:zero;
  const drop=squat?[0,10,3,0,10,3,0]:zero;
  const walk=walking?(id==='home'?[-24,-18,-12,-6,0,0,0,0,-24]:
    [-20,-13,-6,0,8,17,21,21,-20]).map((v,i)=>paused(i)?0:
      obstacle?Math.min(14,Math.max(-10,v)):id==='guide'?Math.max(-10,v):v):zero;
  let raisedToe='';
  const legs=[-1,1].map(s=>{
    const feet=frames.map((pose,i)=>{
      const step=walking&&!paused(i)&&(pose==='step'||pose==='stride');
      const lift=s===-1&&lifted(i);
      const forward=pose==='step'?s===1:s<0;
      const ankle=lift?46:58+s*(14+(step?6:0));
      const sole=lift?77:step&&forward?86:91;
      return {ankle,sole,lift};
    });
    const paw='<ellipse cx="0" cy="-2" rx="8" ry="5" fill="#326cc0"/>'+
      [-1,0,1].map(i=>dot(i*4.8,0,3.8,fill('pad'))).join('');
    const shoe=group(feet.map(f=>f.ankle),feet.map(f=>f.sole),paw);
    if(s===-1&&(obstacle||foot))raisedToe=tag('g',{opacity:feet.map(f=>Number(f.lift))},shoe);
    return shoe;
  }).join('');
  const strike=[31,54,22,44];
  const arms=frames.map((pose,i)=>{
    if(ball)return pose==='otherHit'?[down,strike]:pose==='hit'?[strike]:[];
    if(surprise)return i>0&&i<5?shapes.guard:i===5?shapes.palm:[];
    if(lifted(i)&&id!=='liftFoot')return shapes.steady;
    if(demo==='guide'||obstacle&&i<3)return shapes.extend;
    if(id==='reconcile'&&i>=4&&i<6)return shapes.palm;
    return shapes[pose]??[];
  });
  // Coude, manchette, paume et indication de contact partagent les
  // mêmes points, y compris dans la pose fixe en mouvement réduit.
  const arm=[0,1].map(j=>{
    const x=v=>j?116-v:v;
    const points=arms.map(pair=>{
      const [ex,ey,hx,hy]=pair[j]??down;
      return {ex:x(ex),ey,hx:x(hx),hy};
    });
    const pad=fill('pad'),out=j?1:-1;
    const paw=dot(0,.5,6.45,pad)+dot(3.1*out,-3.3,3.35,pad)+dot(5*out,.3,3.3,pad)+
      dot(2.6*out,4,3.6,pad)+dot(-2.2*out,-.5,3.5,pad);
    const shoulder=x(34);
    const bend=points.map(({ex,ey,hx,hy})=>
      'M'+shoulder+' 53 L'+(shoulder+ex)/2+' '+(53+ey)/2+
      ' Q'+ex+' '+ey+' '+(hx+ex)/2+' '+(hy+ey)/2+' L'+hx+' '+hy);
    return limb(bend,'#265da9',10,1)+limb(bend,'#488ee9',9,0)+limb(bend,'#78b6ff',3.5,-2)+
      group(points.map(p=>p.hx),points.map(p=>p.hy),paw);
  }).join('');
  const eyes=[48.2,67.8].map((x,j)=>{
    if(id==='pats'||id==='reconcile')return '<path d="M'+(x-7)+' 39q7 -9 14 0" fill="none" stroke="'+
      ink+'" stroke-width="2.1" stroke-linecap="round"/>';
    const pupil=arms.map(([a,b])=>x+(j?-1:1)+(a&&a!==down?-1.35:b?1.35:0));
    return tag('ellipse',{cx:x,cy:37,rx:8.25,ry:8.35,fill:fill('bib'),stroke:ink,'stroke-width':.85})+
      dot(pupil,35.6,5.75,fill('iris'))+dot(pupil,35.5,3.8,'#050e29')+
      dot(pupil.map(v=>v-2),33.4,1.52,'white')+dot(pupil.map(v=>v+3.4),38,.52,'white');
  }).join('');
  const cheeks=[-1,1].map(s=>'<g transform="translate(58 0) scale('+s+' 1)">'+
    '<path d="M24 28Q33 34 39 27Q39 35 33 37Q38 39 41 36Q39 43 34 44Q36 46 39 45Q35 51 24 51Z" fill="'+fill('blue')+'"/>'+
    dot(20,42,1.38,'#ffec75')+dot(23.3,39.4,1.13,'#ffe161')+dot(24.4,43,.98,'#ffdf75')+'</g>').join('');
  const body='<path d="M46 23Q44 13 38 9M65 19Q68 12 74 9" fill="none" stroke="#3476cd" stroke-width="5"/>'+
    dot(37,8.5,5.6,fill('tip'))+dot(75,9,4.35,fill('tip'))+
    '<path fill="'+fill('blue')+'" d="M58 16C81 16 87 29 89 47C92 56 98 68 90 80Q82 92 58 92T26 80C18 69 23 56 26 47C29 27 38 16 58 16Z"/>'+
    '<path fill="'+fill('bib')+'" d="M58 55Q78 52 85 71Q82 91 58 91Q33 91 31 71Q38 53 58 55Z"/>'+
    '<path fill="#dbeaff" opacity=".8" d="M35 67q6 -13 18 -13l-2 -2 9 2 4 -2 -1 2q12 0 18 12Q72 56 65 57l3 3 -8 -4 -6 3 2 -3Q42 56 35 67"/>'+
    '<g transform="rotate(-5 58 40)">'+cheeks+eyes+
    '<path d="M41 28Q46 20 50 24Q44 25 41 28M66 24Q69 19 76 27Q70 24 66 24" fill="'+ink+'"/>'+
    '<path fill="#93ccff" d="M63 16Q57 11 49 12L53 15Q45 13 42 21L52 18Q47 27 56 26Q51 19 63 16"/>'+
    '<path fill="#3c152d" d="M52 46Q58 50 64 46Q63 54 58 54Q53 54 52 46"/>'+
    '<path fill="#ff8098" d="M54.4 51.8Q55.5 50 58 51Q60 49.8 61.6 51.8Q58.4 56.3 54.4 51.8"/></g>'+arm;
  let floor='',marks='',raised='';
  if(suite){
    const touch=sign=>sign==='shoulder'?[34,53]:sign==='elbow'?[23,55]:
      sign==='extend'?[24,52]:sign==='bend'?[24,54]:sign==='other'?[94,47]:sign==='mirror'?[99,30]:
      shapes[sign]?.[0]?.slice(2)??down.slice(2);
    const cue=frames.map((sign,i)=>sign==='rest'||id==='practice'||id==='leader'||
      id==='mirror'&&sign==='mirror'||id==='shoulder'&&sign==='palm'||
      id==='duel'&&sign==='mirror'||id==='finish'&&sign!=='other'?0:i%3===1?.7:1);
    marks+=spot(frames.map(s=>touch(s)[0]),frames.map(s=>touch(s)[1]),cue);
    if(['shoulder','elbow','forearm','resist'].includes(id)){
      marks+=tag('circle',{cx:frames.map(s=>touch(s)[0]),cy:frames.map(s=>touch(s)[1]),r:3.3,
        fill:'#ffcb53',stroke:'#754820','stroke-width':.9,opacity:cue});
    }
    if(suite.length>1){
      suite.forEach((_,i)=>{
        const x=58+(i-(suite.length-1)/2)*10;
        marks+=dot(x,97,2.4,frames.map((s,k)=>Math.floor((k-1)/3)===i?teal:'#ac8264'));
      });
    }
  }else if(walking){
    if(id==='home')floor=ellipse(58,22,'#ac7935');
    else if(stop||id==='come'||id==='guide')floor=ellipse(79,15,teal);
    else for(const [j,x] of [30,58,86].entries()){
      floor+=ellipse(x,13,'#98622a');
      if(demo==='tiles')floor+=ellipse(x,13,teal,walk.map((v,i)=>Number(i>0&&i<8&&58+v>x-11)));
    }
    if(id==='guide'||obstacle)marks+=spot(18,49,frames.map((_,i)=>Number(!obstacle||i<3)));
    if(stop)marks+=tag('path',{d:'M88 24v14 M95 24v14',stroke:gold,'stroke-width':4,
      opacity:frames.map((_,i)=>paused(i)?1:0)});
    if(id==='turn')marks+=tag('path',{d:'M79 32q0 -13 18 -13h6 M97 13l6 6 -6 6',fill:'none',stroke:gold,'stroke-width':3});
    if(obstacle)marks+=spot(46,77,frames.map((_,i)=>Number(lifted(i))));
  }else if(ball){
    const moving=id==='moving'||id==='cooperative';
    const series=values=>frames.map((_,i)=>values[i%6]);
    const cx=series([10,16,20,12,8,7]),cy=series([40,41,42,40,39,39]);
    const hoop=demo==='hoop'?tag('ellipse',{cx:moving?series([10,12,15,16,14,12]):13,cy:43,
      rx:6,ry:id==='cooperative'?14:17,stroke:teal,'stroke-width':3,fill:'none'}):'';
    const pendulum=hoop+tag('line',{x1:19,y1:0,x2:cx,y2:cy,stroke:'#806757'})+dot(cx,cy,6.6,gold);
    if(alternate){
      const other=frames.map((_,i)=>Number(i>=6&&i<12));
      marks+=tag('g',{opacity:other.map(k=>1-k)},pendulum)+
        '<g transform="translate(116 0) scale(-1 1)">'+tag('g',{opacity:other},pendulum)+'</g>';
    }else marks+=pendulum;
  }else if(foot){
    floor+=ellipse(66,14,teal);
    marks+=spot(46,77,frames.map((_,i)=>Number(lifted(i))));
  }else if(shift||rock){
    if(shift)floor=ellipse(66,15,teal);
    marks+=spot(lean.map(v=>58+v),62,surprise?[0,1,0,1,0,0,0]:1);
    if(surprise)marks+=spot(58,18,[0,0,0,0,0,1,0]);
  }else if(squat)raised=spot(down[2],down[3]);
  else{
    marks+=spot([48,54,62,68,58,58,48],id==='pats'?[19,18,18,19,17,18,19]:18,
      id==='pats'?[.75,1,1,1,.4,1,.75]:[.6,1,1,1,0,0,.6]);
    if(id==='reconcile')marks+=spot(22,47,[0,0,0,0,1,1,0]);
  }
  // Compress from the crown down. The pads stay planted on the floor.
  const scale=drop.map(v=>'1 '+(1-v/92));
  const coat=squat?'<g transform="scale('+scale[atRest]+')">'+animate('transform',scale,'scale')+body+raised+'</g>':body+raised;
  const figure=group(walk,zero,legs+group(lean,drop,coat)+raisedToe+marks);
  const flip=demo==='left'?' transform="translate(116 0) scale(-1 1)"':'';
  return '<svg class="example" viewBox="0 0 116 102" role="img" aria-label="Démonstration · '+item.title+'">'+colors+
    '<rect width="116" height="102" rx="14" fill="'+fill('room')+'"/>'+
    '<ellipse cx="58" cy="93" rx="'+(walking?46:35)+'" ry="5" fill="#75432720"/>'+
    floor+'<g'+flip+'>'+figure+'</g></svg>';
}
