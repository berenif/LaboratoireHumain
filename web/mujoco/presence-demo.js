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
const blue='#24579e',ink='#153b71',gold='#ec791d',teal='#19836f';

// Coordonnées de chaque coude et de chaque main dans le repère du torse.
const down=[45,52,43,64],palm=[36,47,28,37],raise=[33,38,28,25];
const shapes={
  rest:[],shoulder:[],palm:[palm],other:[down,palm],open:[palm,palm],
  raise:[raise],mirror:[down,raise],wave:[[37,34,41,20]],
  five:[[34,34,30,15]],elbow:[[30,49,41,59],[43,50,36,61]],
  extend:[[34,40,19,44],[41,51,42,63]],bend:[[39,51,27,45]],
  steady:[[35,43,22,47],[35,43,22,47]],guard:[[43,49,53,43],[43,49,53,43]]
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
  function animate(attr,values){
    if(reduced||values.every(v=>v===values[0]))return '';
    const transform=attr==='transform';
    return '<'+(transform?'animateTransform type="translate"':'animate')+' attributeName="'+attr+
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
  const limb=d=>tag('path',{d,stroke:blue,'stroke-width':6.5,'stroke-linecap':'round','stroke-linejoin':'round',fill:'none'});
  const dot=(cx,cy,r,fill)=>tag('circle',{cx,cy,r,fill});
  const spot=(cx,cy,opacity=1)=>tag('circle',{cx,cy,r:8,stroke:'#ad510d',fill:'#ffbf3a55','stroke-width':1.8,opacity});
  const ellipse=(cx,rx,color,opacity=1)=>tag('ellipse',{cx,cy:93,rx,ry:4,fill:color+'40',stroke:color,opacity,'stroke-width':1.6});
  const squat=demo==='squat',surprise=id==='surprise',shift=demo==='shift',rock=demo==='rock';
  const foot=demo==='foot',obstacle=id==='obstacle',stop=demo==='stop';
  const paused=i=>stop&&i>=3&&(id==='freeze'||i<6);
  const lifted=i=>foot&&i>=2&&i<=4||obstacle&&(i===6||i===7);
  const lean=shift||foot?[0,5,7,7,7,4,0]:surprise?[0,-4,0,-6,0,0,0]:rock?[0,-6,0,6,0,-6,0]:zero;
  const drop=squat?[0,10,3,0,10,3,0]:zero;
  const walk=walking?(id==='home'?[-24,-18,-12,-6,0,0,0,0,-24]:
    [-20,-13,-6,0,8,17,21,21,-20]).map((v,i)=>paused(i)?0:
      obstacle?Math.min(14,Math.max(-10,v)):id==='guide'?Math.max(-10,v):v):zero;
  const legs=[-1,1].map(s=>limb(frames.map((pose,i)=>{
    const step=walking&&!paused(i)&&(pose==='step'||pose==='stride');
    const lift=s===-1&&lifted(i);
    const x=58+lean[i],y=62+drop[i];
    const knee=lift?44:x+s*(7+(step?6:squat?drop[i]*.7:0));
    const ankle=lift?54:58+s*(8+(step?10:0));
    return 'M'+(x+5*s)+' '+y+' L'+knee+' '+(lift?70:77+drop[i]*.4)+' L'+ankle+' '+(lift?79:91);
  }))).join('');
  const strike=[36,47,26,41];
  const arms=frames.map((pose,i)=>{
    if(ball)return pose==='otherHit'?[down,strike]:pose==='hit'?[strike]:[];
    if(surprise)return i>0&&i<5?shapes.guard:i===5?shapes.palm:[];
    if(lifted(i)&&id!=='liftFoot')return shapes.steady;
    if(demo==='guide'||obstacle&&i<3)return shapes.extend;
    if(id==='reconcile'&&i>=4&&i<6)return shapes.palm;
    return shapes[pose]??[];
  });
  const arm=[0,1].map(j=>limb(arms.map(pair=>{
    const [ex,ey,hx,hy]=pair[j]??down;
    const x=v=>j?116-v:v;
    return 'M'+x(48)+' 38 L'+x(ex)+' '+ey+' L'+x(hx)+' '+hy;
  }))).join('');
  const eyes=[54,62].map(x=>tag('ellipse',{cx:x,cy:22,rx:3.6,ry:4.3,fill:'white'})+
    dot(arms.map(([a,b])=>x+(a&&a!==down?-1.35:b?1.35:0)),23,1.9,ink)).join('');
  const body='<path fill="'+blue+'" d="M47 35Q58 32 69 35L65 56Q69 68 58 68Q47 68 51 56Z"/>'+arm+
    '<path d="M54 15l-3 -6 M62 15l3 -6" stroke="'+blue+'" stroke-width="2.5"/>'+
    dot(51,8,2.4,'#e1ae21')+dot(65,8,2.4,'#e1ae21')+
    '<ellipse cx="58" cy="23" rx="12" ry="11" fill="#367ad3"/>'+eyes+
    '<path d="M55 29q3 2 6 0" fill="none" stroke="'+ink+'" stroke-linecap="round"/>';
  let floor='',marks='',raised='';
  if(suite){
    const touch=sign=>sign==='shoulder'?[48,37]:sign==='elbow'?[30,49]:
      sign==='bend'?[33,48]:sign==='other'?[88,37]:sign==='mirror'?[88,25]:
      shapes[sign]?.[0]?.slice(2)??[43,64];
    const cue=frames.map((sign,i)=>sign==='rest'||id==='practice'||id==='leader'||
      id==='mirror'&&sign==='mirror'||id==='shoulder'&&sign==='palm'||
      id==='duel'&&sign==='mirror'||id==='finish'&&sign!=='other'?0:i%3===1?.7:1);
    marks+=spot(frames.map(s=>touch(s)[0]),frames.map(s=>touch(s)[1]),cue);
    if(suite.length>1){
      suite.forEach((_,i)=>{
        const x=58+(i-(suite.length-1)/2)*10;
        marks+=dot(x,97,2.4,frames.map((s,k)=>Math.floor((k-1)/3)===i?gold:'#8098b1'));
      });
    }
  }else if(walking){
    if(id==='home')floor=ellipse(58,22,'#ac7935');
    else if(stop||id==='come'||id==='guide')floor=ellipse(79,15,teal);
    else for(const [j,x] of [30,58,86].entries()){
      floor+=ellipse(x,13,'#98622a');
      if(demo==='tiles')floor+=ellipse(x,13,teal,walk.map((v,i)=>Number(i>0&&i<8&&58+v>x-11)));
    }
    if(id==='guide'||obstacle)marks+=spot(19,44,frames.map((_,i)=>Number(!obstacle||i<3)));
    if(stop)marks+=tag('path',{d:'M88 24v14 M95 24v14',stroke:gold,'stroke-width':4,
      opacity:frames.map((_,i)=>paused(i)?1:0)});
    if(id==='turn')marks+=tag('path',{d:'M79 32q0 -13 18 -13h6 M97 13l6 6 -6 6',fill:'none',stroke:gold,'stroke-width':3});
    if(obstacle)marks+=spot(54,79,frames.map((_,i)=>Number(lifted(i))));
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
    marks+=spot(54,79,frames.map((_,i)=>Number(lifted(i))));
  }else if(shift||rock){
    if(shift)floor=ellipse(66,15,teal);
    marks+=spot(lean.map(v=>58+v),45,surprise?[0,1,0,1,0,0,0]:1);
    if(surprise)marks+=spot(58,13,[0,0,0,0,0,1,0]);
  }else if(squat)raised=spot(43,64);
  else{
    marks+=spot([48,54,62,68,58,58,48],id==='pats'?[14,12,12,14,8,14,8]:13,
      id==='pats'?[.75,1,1,1,.4,1,.75]:[.6,1,1,1,0,0,.6]);
    if(id==='reconcile')marks+=spot(28,37,[0,0,0,0,1,1,0]);
  }
  const figure=group(walk,zero,legs+group(lean,drop,body+raised)+marks);
  const flip=demo==='left'?' transform="translate(116 0) scale(-1 1)"':'';
  return '<svg class="example" viewBox="0 0 116 102" role="img" aria-label="Démonstration · '+item.title+'">'+
    '<ellipse cx="58" cy="93" rx="'+(walking?43:28)+'" ry="5" fill="#29496518"/>'+
    floor+'<g'+flip+'>'+figure+'</g></svg>';
}
