// Format de la conversion Hahne 2010. Refuser un autre ordre des canaux
// plutôt que d'attribuer des rotations aux mauvais segments.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {endianness} from 'node:os';

export const sha=data=>createHash('sha256').update(data).digest('hex');
export const evidence='docs/evidence/coordination';
const source=readFileSync(join(evidence,'protocol.json'));
export const protocol=JSON.parse(source);
export const protocolSHA256=sha(source);
const {cmu}=protocol;
const numeric=line=>{
  const numbers=line.trim().split(/\s+/).map(Number);
  assert(numbers.every(Number.isFinite),'Canal BVH non fini');
  return numbers;
};

export function parseBVH(bytes){
  const [hierarchy,motion,...extra]=bytes.toString('utf8').split(/\bMOTION\b/);
  assert(motion&&extra.length===0,'Section MOTION absente ou répétée');
  const nodes=[],stack=[],seen=new Set();
  let width=0,node;
  for(const raw of hierarchy.trim().split(/\r?\n/)){
    const line=raw.trim();
    if(!line||line==='HIERARCHY')continue;
    if(/^(ROOT|JOINT) /.test(line)){
      const name=line.split(/\s+/)[1],parent=stack.at(-1)??null;
      assert(!seen.has(name)&&!!parent===line.startsWith('JOINT')&&(!nodes.length||parent));
      seen.add(name);
      node={name,parent:parent?.name??null,index:nodes.length,up:parent?.index??-1};
      nodes.push(node);
    }else if(line==='End Site')node={end:true};
    else if(line==='{')stack.push(node);
    else if(line==='}'){assert(stack.pop());node=stack.at(-1)}
    else if(line.startsWith('OFFSET ')){
      const offset=numeric(line.slice(7));
      assert.equal(offset.length,3);
      if(node.end)stack.at(-2).endOffset=offset;
      else node.offset=offset;
    }else if(line.startsWith('CHANNELS ')){
      const expected=node.parent?'3 ':'6 Xposition Yposition Zposition ';
      assert.equal(line.replace(/\s+/g,' '),'CHANNELS '+expected+'Zrotation Yrotation Xrotation');
      node.column=width+(node.parent?0:3);
      width=node.column+3;
    }else throw Error('Déclaration BVH inconnue · '+line);
  }
  assert(!stack.length&&nodes.length>0&&nodes.every(n=>n.offset&&n.column!=null));
  const lines=motion.trim().split(/\r?\n/);
  const count=Number(lines[0].match(/^Frames:\s*(\d+)\s*$/)?.[1]);
  const dt=Number(lines[1].match(/^Frame Time:\s*(\S+)\s*$/)?.[1]);
  assert(Number.isFinite(dt)&&dt>0&&lines.length===count+2&&count>cmu.discardCalibrationFrames,'Durée BVH invalide');
  const frames=count-cmu.discardCalibrationFrames,values=new Float64Array(frames*width);
  for(let i=0;i<count;i++){
    const row=numeric(lines[i+2]);
    assert.equal(row.length,width,'Largeur BVH · trame '+i);
    if(i>=cmu.discardCalibrationFrames)values.set(row,(i-cmu.discardCalibrationFrames)*width);
  }
  const skeleton=nodes.map(n=>[n.name,n.parent,n.offset]);
  const raw=Buffer.from(values.buffer);
  if(endianness()==='BE')raw.swap64();
  const motionSHA256=sha(raw);
  if(endianness()==='BE')raw.swap64();
  return {nodes,values,width,sha256:sha(bytes),motionSHA256,skeletonSHA256:sha(JSON.stringify(skeleton)),frames,dt};
}

// Fermeture transitive par identifiant de sujet, squelette et mouvement.
// La suppression des doublons intervient après cette séparation.
export function separate(rows,reserved){
  const held=new Set(reserved),linked=new Set(),first=new Map();
  let changed=true;
  while(changed){
    changed=false;
    for(const {subject,motionSHA256:m,skeletonSHA256:s} of rows){
      if(!held.has(subject)&&!linked.has(m)&&!linked.has(s))continue;
      if(!held.has(subject)||!linked.has(m)||!linked.has(s))changed=true;
      held.add(subject);linked.add(m);linked.add(s);
    }
  }
  return rows.map(row=>{
    const duplicateOf=first.get(row.motionSHA256);
    if(duplicateOf)return {...row,duplicateOf,split:'duplicate'};
    first.set(row.motionSHA256,row.id);
    return {...row,split:held.has(row.subject)?'validation':'development'};
  });
}

export function selection(root,additional){
  const index=readFileSync(join(root,'cmu-mocap-index-text.txt'));
  assert.equal(sha(index),cmu.indexSHA256,'Index CMU');
  assert.equal(sha(readFileSync(join(root,'READMEFIRST.txt'))),cmu.permissionsSHA256,'Notice CMU');
  const primary=new RegExp(cmu.description,'i'),rows=[],supplement=[];
  for(const line of index.toString('utf8').split(/\r?\n/)){
    const match=line.match(/^((\d+)_\d+)\s+(.+)$/);
    if(!match)continue;
    const [,id,number,text]=match,subject=Number(number),description=text.trim();
    const selected=primary.test(description);
    if(!selected&&!additional?.test(description))continue;
    const path='data/'+number.padStart(3,'0')+'/'+id+'.bvh';
    const gait=/run|jog|trot/i.test(description)?'run':'walk';
    (selected?rows:supplement).push({id,subject,description,gait,path});
  }
  assert.equal(rows.length,cmu.candidates);
  return {rows,supplement};
}

export function identify(root,entry){
  const {sha256,motionSHA256,skeletonSHA256,frames,dt}=parseBVH(readFileSync(join(root,entry.path)));
  return {...entry,sha256,motionSHA256,skeletonSHA256,frames,dt};
}

export function manifest(root){
  const rows=selection(root).rows.map(entry=>identify(root,entry));
  return {protocolSHA256,revision:cmu.revision,rows:separate(rows,cmu.validationSubjects)};
}
