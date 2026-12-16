// Relecture indépendante de V1. Les mêmes mesures sont consultables
// depuis les versions qui font évoluer la commande de marche.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {readReport,sha} from './movement-report.mjs';
import {verifyCampaign} from './verify-movement.mjs';

const root=new URL('../',import.meta.url);
const data=readReport(fileURLToPath(new URL('docs/evidence/mouvement/avant',root)));
verifyCampaign(data);
const {observerPairs,results:{direct,assisted},sources,revision}=data.report;
assert.equal(observerPairs,560);
assert.equal(data.report.series,'all');
assert.match(revision,/^[0-9a-f]{40}$/);
for(const name of ['movement-observer.js','plantar-motion.js','movement-state.js','motion-reference.js',
 'balance-meter.js','engine.js','balance-getup.js','push-pad.js','vendor/mujoco.wasm','humanoid.xml']){
 const path='web/dist/'+name;
 assert.equal(sha(readFileSync(new URL(path,root))),sources[path],path);
}
for(const mode of [direct,assisted]){
 assert.equal(mode.trials,280);
 assert(Object.values(mode.series).every(s=>s.matchesArchive===true));
 const n=mode.groups.reduce((sum,g)=>sum+g.events,0);
 for(const groups of Object.values(mode.by))assert.equal(groups.reduce((sum,g)=>sum+g.events,0),n);
}
const turnsAndMirrors=direct.series.turns.falls+direct.series.mirrors.falls;
assert.deepEqual([direct.passed,direct.falls,turnsAndMirrors,assisted.passed],[198,78,62,280]);
assert(data.rows.every(r=>!r.movement.reference.humanAvailable));
console.log(JSON.stringify({revision,observerPairs,direct:{passed:direct.passed,falls:direct.falls,
 turnsAndMirrors,requestedTicks:direct.requestedTicks,maxErrorN:direct.maxErrorN},
 assisted:{passed:assisted.passed,appliedTicks:assisted.appliedTicks},humanReference:false}));
