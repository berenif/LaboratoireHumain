// Le budget ne change ni dt, ni le nombre d'intervalles d'un essai.
// En surcharge le temps simulé peut avancer moins vite que le temps réel.
export class FrameBudget {
  tier=1;
  slow=0;
  fast=0;
  sample(intervalMS,costMS){
    this.slow=intervalMS>35||costMS>28?this.slow+1:0;
    this.fast=intervalMS<21&&costMS<13?this.fast+1:0;
    if(this.slow>=5&&this.tier<2){
      this.tier++;
      this.slow=0;
    }else if(this.fast>=90&&this.tier>0){
      this.tier--;
      this.fast=0;
    }
  }
  // Réserver du temps aux entrées et à la peinture même si la file
  // d’attente contient 80 pas. Le dernier pas reste observé et enregistré.
  lastStep(steps,elapsedMS,between=false){
    if(between)return steps>=16||steps%4===0&&elapsedMS>=10;
    const slow=this.tier===2;
    return steps>=(slow?48:32)||steps%4===0&&elapsedMS>=(slow?31:19);
  }
}

export function distribution(values){
  const n=values.length;
  if(!n)return {n:0,p50:null,p95:null,p99:null,max:null};
  const sorted=values.slice().sort((a,b)=>a-b);
  const at=q=>sorted[Math.ceil(q*n)-1];
  return {n,p50:at(.5),p95:at(.95),p99:at(.99),max:sorted[n-1]};
}

class Ring {
  constructor(limit){this.limit=limit}
  count=0;
  data=[];
  add(value){this.data[this.count++%this.limit]=value}
  ordered(){
    const first=this.count%this.limit;
    return this.count>this.limit?this.data.slice(first).concat(this.data.slice(0,first)):this.data.slice();
  }
}

// Conserver les mesures dans cette page uniquement. Aucun point de
// saisie, identifiant matériel ni texte saisi n'est enregistré par la boucle.
export class PerformanceLog {
  frames=new Ring(4096);
  inputs=new Ring(2048);
  received=0;
  pending=[];
  constructor(now=performance.now()){this.resume(now)}
  resume(now){
    this.last=now;
    this.pending.length=0;
  }
  input(event,now,origin){
    if(!event.isTrusted||event.type==='pointermove'&&!event.buttons)return;
    // Compter aussi une horloge incompatible, une file pleine ou un geste
    // resté sans rendu à la pause. Ils n'ont pas de latence mesurable.
    this.received++;
    const time=event.timeStamp>1e12?event.timeStamp-origin:event.timeStamp;
    if(!Number.isFinite(time)||time<=0||time>now+1||this.pending.length>=256)return;
    this.pending.push({type:event.type,pointer:event.pointerType||'keyboard',time,
      dispatchMS:Math.max(0,now-time)});
  }
  record(start,physicsEnd,end,steps,simS,tier,speed,betweenMS=0){
    const intervalMS=end-this.last;
    this.last=end;
    this.frames.add({intervalMS,loopMS:end-start+betweenMS,physicsMS:physicsEnd-start+betweenMS,betweenMS,
      renderMS:end-physicsEnd,steps,simS,tier,speed});
    for(const {time,...rest} of this.pending){
      this.inputs.add({...rest,frame:this.frames.count,submissionMS:Math.max(0,end-time)});
    }
    this.pending.length=0;
  }
  report(){
    const frames=this.frames.ordered(),inputs=this.inputs.ordered();
    const first=this.frames.count-frames.length+1;
    const events=inputs.filter(e=>e.frame>=first);
    const sum=key=>frames.reduce((n,f)=>n+f[key],0);
    const collect=(rows,key)=>distribution(rows.map(r=>r[key]));
    const wallS=sum('intervalMS')/1000,simS=sum('simS');
    const rate=value=>wallS>0?value/wallS:null;
    return {
      format:'laboratoire-humain/performance-v1',
      wallS,simS,fps:rate(frames.length),hz:rate(sum('steps')),realTime:rate(simS),
      intervalMS:collect(frames,'intervalMS'),loopMS:collect(frames,'loopMS'),
      physicsMS:collect(frames,'physicsMS'),renderMS:collect(frames,'renderMS'),
      inputDispatchMS:collect(events,'dispatchMS'),inputSubmissionMS:collect(events,'submissionMS'),
      omittedFrames:first-1,omittedInputs:this.received-events.length,frames,inputs:events
    };
  }
}
