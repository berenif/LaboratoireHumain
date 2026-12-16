// Lecture seule des images Recorder. Toutes les coordonnées sont en pixels CSS.
const ink = '#4e5e74', blue = '#2356de', green = '#008775', amber = '#c25212';
const fields = {
  loads: {title:'Charges plantaires', unit:'N', decimals:1, minSpan:10, series:[
    ['Gauche', 'G', f=>f.left], ['Droite', 'D', f=>f.right]
  ]},
  slip: {title:'Glissement sur 0,5 s', unit:'mm', decimals:2, minSpan:1, series:[
    ['Gauche', 'G', f=>f.measurement?.leftSlip], ['Droite', 'D', f=>f.measurement?.rightSlip]
  ]},
  pressure: {title:'Du talon à la pointe', unit:'mm', decimals:1, minSpan:10, series:[
    ['Gauche', 'G', f=>f.measurement?.feet[10].copX], ['Droite', 'D', f=>f.measurement?.feet[7].copX]
  ]},
  clear: {title:'Garde au sol', unit:'mm', decimals:2, minSpan:1, series:[
    ['Gauche', 'G', f=>mm(f.leftClear)], ['Droite', 'D', f=>mm(f.rightClear)]
  ]},
  margin: {title:'Marges estimées', unit:'mm', decimals:1, minSpan:1, series:[
    ['DCM', 'DCM', f=>mm(f.margin)], ['Prévision à 100 ms', '+100 ms', f=>mm(f.forecast)]
  ]},
  force: {title:'Force extérieure résultante', unit:'N', decimals:1, minSpan:1,
    series:[['Résultante', 'Force', f=>f.force]]},
  pad: {title:'Demande du disque et force extérieure', unit:'N', decimals:1, minSpan:1, series:[
    ['Demande', 'Disque', f=>f.measurement?.intent?Math.hypot(...f.measurement.intent):null],
    ['Résultante', 'Force', f=>f.force]
  ]},
  velocity: {title:'Vitesse du centre de masse', unit:'m/s', decimals:3, minSpan:.01,
    series:[['Vitesse du centre de masse', 'Vitesse', f=>f.velocity && Math.hypot(...f.velocity)]]},
  tilt: {title:'Inclinaison du tronc', unit:'°', decimals:2, minSpan:1,
    series:[['Inclinaison du tronc', 'Tronc', f=>Number.isFinite(f.tilt) ? f.tilt*180/Math.PI : null]]}
};
const mm = value => Number.isFinite(value) ? value*1000 : null;
const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
const font = (size,weight=500) => weight+' '+size+'px Inter, system-ui, sans-serif';
const epsilon = 1e-9;

function number(x,decimals) {
  if (!Number.isFinite(x)) return '—';
  const rounded = x.toFixed(decimals);
  return (+rounded===0 ? (0).toFixed(decimals) : rounded).replace('.',',').replace('-','−');
}

// Même convention que Recorder.at, sans prolonger un essai plus court.
function at(frames,t) {
  if (!frames?.length || t<frames[0].t-epsilon || t>frames.at(-1).t+epsilon) return null;
  let lo=0, hi=frames.length;
  while (lo<hi) {
    const mid=(lo+hi)>>>1;
    if (frames[mid].t<=t+epsilon) lo=mid+1; else hi=mid;
  }
  return frames[lo-1]??null;
}

function niceStep(span) {
  const scale=10**Math.floor(Math.log10(span));
  return scale*[1,2,2.5,4,5,10].find(n=>n*scale>=span*(1-epsilon));
}

// Inclure le demi-pas, notamment 2,5 s ou 0,025 s.
function precision(step) {
  const [mantissa,power]=step.toExponential().split('e');
  return Math.max(0,(+mantissa===2.5 ? 1 : 0)-Number(power));
}

function style(index, forecast, reference) {
  if (reference) return index
    ? {color:'#962252',dash:[6,3,1,3]}
    : {color:'#bf3975',dash:[2,3]};
  if (forecast) return {color:amber,dash:[5,3]};
  return {color:index ? green : blue,dash:[]};
}

function marker(ctx,x,y,color,index) {
  ctx.fillStyle=color;
  ctx.strokeStyle='#fff';
  ctx.lineWidth=1.5;
  ctx.beginPath();
  if (index) ctx.rect(x-3.1,y-3.1,6.2,6.2);
  else ctx.arc(x,y,3.8,0,Math.PI*2);
  ctx.fill();
  ctx.stroke();
}

function legend(ctx, series, y, width, group, unit) {
  const cell=width/series.length;
  series.forEach(({label,short,value,color,dash},i)=>{
    const x=i*cell+2;
    ctx.strokeStyle=color;
    ctx.lineWidth=2;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+17,y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!dash.length) marker(ctx,x+8.5,y,color,i);

    const full=group ? 'Réf. '+short : label;
    const compact=group ? 'Réf. '+short : short;
    ctx.textAlign='left';
    ctx.fillStyle=ink;
    ctx.font=font(12);
    const available=cell-32;
    const valueText=value+(unit==='°' ? '' : ' ')+unit;
    const valueWidth=ctx.measureText(valueText).width+5;
    const name=ctx.measureText(full).width+valueWidth+7<=available ? full : compact;
    const nameWidth=Math.min(ctx.measureText(name).width,available-valueWidth-5);
    ctx.fillText(name,x+23,y,nameWidth);
    ctx.font=font(12,650);
    // Garder le contraste du petit texte au-dessus de 4,5:1 sur blanc.
    ctx.fillStyle=color===green ? '#007969' : color;
    ctx.fillText(valueText,x+29+nameWidth,y,available-nameWidth-6);
  });
}

// Le domaine horizontal appartient toujours à l'essai actif. Une fenêtre
// explicite permet d'étudier une perturbation après un impact initial.
export function drawPlot(canvas,{frames=[],reference,field='loads',t,hover,range}) {
  const ctx=canvas.getContext('2d');
  const w=canvas.clientWidth, h=canvas.clientHeight;
  const ratio=window.devicePixelRatio || 1;
  const hasIntent=f=>f.measurement?.intent;
  const pad=field==='force'&&(frames.some(hasIntent)||reference?.some(hasIntent));
  const spec=pad?fields.pad:fields[field];
  const first=frames[0]?.t??0, last=frames.at(-1)?.t??first;
  const start=clamp(range?.[0]??first,first,last);
  const end=clamp(range?.[1]??last,start,last);
  const requested=clamp(hover??t??end,start,end);
  const focus=Math.max(start,at(frames,requested)?.t??requested);
  if (!w || !h) return {timeAt:()=>start,start,end};
  const W=Math.round(w*ratio), H=Math.round(h*ratio);
  if (canvas.width!==W) canvas.width=W;
  if (canvas.height!==H) canvas.height=H;
  ctx.setTransform(W/w,0,0,H/h,0,0);
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,w,h);
  ctx.textBaseline='middle';

  let low=0, high=0, count=0;
  const runs=reference?.length ? [frames,reference] : [frames];
  const groups=runs.map((run,j)=>{
    // Même si les captures ne sont pas synchrones, ne jamais afficher
    // une observation future de la référence à l'instant de l'image active.
    const cursor=run.length && requested>run.at(-1).t+epsilon ? null : at(run,focus);
    return spec.series.map(([label,short,read],i)=>{
      for (const f of run) {
        if (f.t<start-epsilon || f.t>end+epsilon) continue;
        const v=read(f);
        if (Number.isFinite(v)) {
          low=Math.min(low,v);
          high=Math.max(high,v);
          ++count;
        }
      }
      const sample=cursor && cursor.t>=start-epsilon ? read(cursor) : null;
      return {run,read,label,short,sample,when:cursor?.t,value:number(sample,spec.decimals),
        ...style(i,field==='margin' && i===1,j)};
    });
  });
  const timestamp=number(focus,3)+' s';
  const values=groups.map((series,j)=>(j?'Référence, ':'')+series
    .map(s=>s.label+' '+s.value+' '+spec.unit).join(', ')).join('. ');
  const description=spec.title+' à '+timestamp+'. '+values;
  if (canvas.getAttribute('aria-label')!==description) canvas.setAttribute('aria-label',description);
  groups.forEach((g,j)=>legend(ctx,g,13+22*j,w,j,spec.unit));

  const step=niceStep(Math.max(high-low,spec.minSpan)/4);
  const min=Math.floor(low/step);
  const max=Math.max(min+Math.round(spec.minSpan/step),Math.ceil(high/step));
  const digits=precision(step);
  const ticks=Array.from({length:max-min+1},(_,i)=>number((min+i)*step,digits));
  ctx.font=font(11);
  const left=Math.max(26,...ticks.map(s=>Math.ceil(ctx.measureText(s).width)+9));
  const right=w-10, top=18+22*groups.length, bottom=h-29;
  const xFor=time=>left+(right-left)*(time-start)/(end-start||1);
  const yFor=value=>bottom-(bottom-top)*(value/step-min)/(max-min);
  const timeAt=x=>start+clamp((x-left)/(right-left),0,1)*(end-start);
  const result={start,end,timeAt};
  ctx.fillStyle=ink;
  if (end-start<epsilon || !count) {
    ctx.textAlign='center';
    ctx.font=font(12);
    const message=end-start<epsilon ? 'Démarrez pour tracer les mesures' : 'Aucune mesure sur cet intervalle';
    ctx.fillText(message,w/2,(top+bottom)/2,w-16);
    canvas.setAttribute('aria-label',spec.title+'. '+message);
    return result;
  }

  ctx.lineWidth=1;
  ctx.textAlign='right';
  for (let i=min; i<=max; ++i) {
    const y=yFor(i*step);
    ctx.fillText(ticks[i-min],left-8,y);
    ctx.strokeStyle=i===0 ? '#b5c3d6' : '#e5eaf2';
    ctx.beginPath();
    ctx.moveTo(left,y);
    ctx.lineTo(right,y);
    ctx.stroke();
  }

  // Remplacer toute graduation que cacherait le cartouche du curseur.
  const cursorX=xFor(focus);
  ctx.font=font(11,600);
  const badge=ctx.measureText(timestamp).width+14;
  const mid=clamp(cursorX,badge/2,w-badge/2);
  ctx.font=font(11);
  ctx.textAlign='center';
  const timeStep=niceStep((end-start)/Math.max(3,Math.floor((right-left)/50)));
  let labelEnd=-Infinity;
  for (let i=Math.ceil((start-epsilon)/timeStep);i<=(end+epsilon)/timeStep;i++) {
    const x=xFor(i*timeStep);
    const text=number(i*timeStep,precision(timeStep))+' s';
    const width=ctx.measureText(text).width;
    const labelX=clamp(x,width/2+2,w-width/2-2);
    if (Math.abs(labelX-mid)>(badge+width)/2+4 && labelX-width/2>labelEnd+6) {
      ctx.fillText(text,labelX,h-12);
      labelEnd=labelX+width/2;
    }
    ctx.strokeStyle='#edf1f7';
    ctx.beginPath(); ctx.moveTo(x,top); ctx.lineTo(x,bottom); ctx.stroke();
  }
  ctx.fillStyle='#30435f';
  ctx.beginPath();
  ctx.roundRect(mid-badge/2,h-23,badge,22,5);
  ctx.fill();
  ctx.fillStyle='#fff';
  ctx.font=font(11,600);
  ctx.fillText(timestamp,mid,h-12);

  // Tracer chaque série sans combler les lacunes ni lisser les impacts.
  ctx.save();
  ctx.lineJoin='round';
  for (const [j,group] of groups.entries()) {
    for (const s of group) {
      ctx.strokeStyle=s.color;
      ctx.lineWidth=j ? 1.6 : 1.9;
      ctx.setLineDash(s.dash);
      ctx.beginPath();
      let length=0, x, y;
      const isolated=()=>{
        if (length===1) ctx.fillRect(x-1.5,y-1.5,3,3);
        length=0;
      };
      ctx.fillStyle=s.color;
      for (const f of s.run) {
        if (f.t<start-epsilon || f.t>end+epsilon) continue;
        const v=s.read(f);
        if (!Number.isFinite(v)) { isolated(); continue; }
        x=xFor(f.t);
        y=yFor(v);
        if (length) ctx.lineTo(x,y);
        else ctx.moveTo(x,y);
        ++length;
      }
      isolated();
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle='#526783';
  ctx.beginPath();ctx.moveTo(cursorX,top-5);ctx.lineTo(cursorX,h-23);ctx.stroke();
  for (const group of groups) group.forEach((s,i)=>{
    if (Number.isFinite(s.sample)) marker(ctx,xFor(s.when),yFor(s.sample),s.color,i);
  });
  return result;
}
