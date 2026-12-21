import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {parseBVH,separate,evidence} from '../scripts/coordination/bvh.mjs';
import {convert} from '../scripts/coordination/cycles.mjs';
import {humanoid} from '../scripts/coordination/kinematics.mjs';
import {profile} from '../scripts/coordination/profile.mjs';
import {independent} from '../scripts/coordination/convert.mjs';
import {newLabel} from '../scripts/coordination/labels.mjs';
import {references,checkGroups,checkLabels} from '../scripts/p1/references.mjs';
import {read,directory} from '../scripts/p1/plan.mjs';

const manifest=read(evidence+'/cmu-manifest.json').rows;
const extra=read(directory+'/run-candidates.json').rows;
const fixture=id=>gunzipSync(readFileSync('tests/fixtures/coordination/'+id+'.bvh.gz'));
const target=await humanoid();
const banks=await references();

test('CMU · sélection, séparation et empreintes des trois banques',()=>{
  const {stats:s}=banks;
  assert.deepEqual([s.candidates,s.duplicates.length,s.development.cycles,s.validation.cycles],[194,7,389,349]);
  assert.deepEqual([s.extension.candidates,s.extension.independent,s.extension.screened,s.extension.cycles],[92,85,793,7]);
  assert.deepEqual(s.extension.subjects,[56,86]);
  assert.equal(s.profile,'cmu-v1-25f7d1770884');
  assert.throws(()=>profile(target,banks.validation.cycles));
});

test('Les descriptions accolées ajoutent 24 prises, sans cycle indépendant à vitesse compatible',()=>{
  for(const name of ['RunningStraight','JogThrough','StartRun'])assert(newLabel(name));
  for(const name of ['Running straight','DrunkWalk','roadrunner','run/jog'])assert(!newLabel(name));
  const {labels:r}=banks.stats;
  assert.deepEqual(r.recordings,{validation:6,duplicate:5,'linked-development':13});
  assert.deepEqual(r.reasons,{incompatible:7,turn:1});
  assert.equal(r.cycles,0);
  const damaged=read(directory+'/running-screen.json');
  damaged.rows[0].audit[0].reason=null;
  assert.throws(()=>checkLabels(damaged,target));
});

for(const id of ['02_01','111_24'])test('CMU · reconstruire depuis les canaux BVH de '+id,()=>{
  const row=manifest.find(q=>q.id===id);
  const bvh=parseBVH(fixture(id));
  for(const key of ['sha256','motionSHA256','skeletonSHA256','frames','dt'])assert.equal(bvh[key],row[key]);
  const {summary,cycles}=convert(bvh,row,target);
  assert.deepEqual(summary,read(evidence+'/'+row.split+'.json').summary.find(r=>r.id===id));
  const expected=banks[row.split].cycles.filter(c=>c.id==='cmu-'+id);
  assert(expected.length>0);
  assert.deepEqual(cycles,expected);
});

test('BVH · refuser les canaux permutés, une durée incohérente et les trames tronquées',()=>{
  const text=fixture('02_01').toString();
  for(const modified of [
    text.replace('Zrotation Yrotation','Yrotation Zrotation'),
    text.replace(/Frame Time:.+/,'Frame Time: 0'),
    text.trim().split('\n').slice(0,-1).join('\n'),text.replace('MOTION','MOTION\nMOTION')
  ])assert.throws(()=>parseBVH(Buffer.from(modified)));
  const x=parseBVH(fixture('02_01'));
  const other=Buffer.from(text.replace(/(Frame Time:.*\n\s*)\S+/,'$1-777'));
  const y=parseBVH(other);
  assert.notEqual(x.sha256,y.sha256);
  assert.equal(x.motionSHA256,y.motionSHA256);
  assert.equal(x.skeletonSHA256,y.skeletonSHA256);
});

test('CMU · fermer les liens de sujet et squelette avant de retirer les doublons',()=>{
  const r=(subject,m,s)=>({id:subject+'_'+m,subject,motionSHA256:m,skeletonSHA256:s});
  const chain=[r(1,'a','w'),r(2,'b','w'),r(3,'b','x'),r(4,'z','x'),r(5,'c','y')];
  const split=separate(chain,[4]);
  assert.deepEqual(split.map(s=>s.split),['validation','validation','duplicate','validation','development']);
  assert.equal(split[2].duplicateOf,'2_b');
  const more=independent(split,[r(6,'j','y'),r(7,'a','q'),r(8,'e','k')]);
  assert.deepEqual(more.map(x=>x.split),['linked-development','duplicate','validation']);
});

test('CMU · refuser les étiquettes et liens falsifiés avant tout appariement',()=>{
  const changed=structuredClone(manifest);
  changed[0].split='validation';
  assert.throws(()=>checkGroups(changed,extra));
  const copy=structuredClone(extra);
  copy.find(r=>r.split==='validation').skeletonSHA256=manifest[0].skeletonSHA256;
  assert.throws(()=>checkGroups(manifest,copy));
});
