// Le même contrôle s’applique au studio et au document autonome.
// Exiger une origine qui permet le chargement vérifié de GetUp. L’absence
// de relevage après la chute modifie les mesures des quatre dernières secondes.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readReport} from './movement-report.mjs';

export async function checkRecoveryPair(page,state){
 assert(await page.evaluate(()=>isSecureContext&&typeof crypto.subtle?.digest==='function'),
  'La vérification des ressources de GetUp demande une origine sécurisée.');
 await page.waitForSelector('#pad:enabled');
 await page.click('#walk');
 await page.click('#choose-gesture');
 await page.click('[data-gesture="virage-45"]');
 await page.waitForSelector('#loaded-gesture:visible');
 for(const selector of ['#adaptive-recovery','#load-adaptive','#try-adaptive'])assert(await page.isChecked(selector));
 assert.equal(await page.inputValue('#gesture-start'),'1600');
 await page.press('#gesture-timepoint','ArrowRight');
 assert.equal(await page.inputValue('#gesture-timepoint'),'200');
 assert.equal(await page.textContent('#gesture-demand'),'45,0 N · 90,0°');
 await page.click('#load-direct');
 const runs=[];
 for(const adaptive of [true,false]){
  await page.waitForFunction(on=>{
   const m=window.__lhMujoco.state.movement;
   return m?.adaptiveRecovery===on&&m.complete;
  },adaptive);
  const {movement:m,measurement:r}=await state();
  assert.equal(m.turnCount,1);
  assert.equal(m.turns[0].tick,200);
  assert.equal(r.assist,false);
  assert.equal(r.fall,!adaptive);
  if(adaptive)assert(r.stop);
  assert.equal(m.behaviour.force.appliedTicks,2600);
  assert.equal(m.behaviour.force.maxErrorN,0);
  const report=new URL('../docs/evidence/mouvement/'+(adaptive?'apres':'avant'),import.meta.url);
  const {movement:ref}=readReport(fileURLToPath(report)).rows.find(t=>!t.assist&&t.id==='turns/2');
  assert.equal(m.physical.saturationTicks,ref.physical.saturationTicks);
  assert.equal(m.turns[0].stableSupportS,ref.turns[0].stableSupportS);
  assert(Math.abs(m.physical.peakSlipMm-ref.physical.peakSlipMm)<1e-5);
  assert(Math.abs(m.quality.armLegCorrelation-ref.quality.armLegCorrelation)<1e-6);
  runs.push(m);
  await page.click('#balance-result');
  assert(!await page.isVisible('#gesture-report'));
  assert.equal(await page.isVisible('#recovery-report'),!adaptive);
  if(adaptive){
   await page.click('#retry-gesture summary');
   await page.uncheck('#try-adaptive');
   assert(!await page.isChecked('#adaptive-recovery'));
   assert(!await page.isChecked('#load-adaptive'));
   await page.click('#try-direct');
  }
 }
 assert.deepEqual(runs[0].turns[0].loadsN,runs[1].turns[0].loadsN);
 assert.deepEqual(runs[0].behaviour.force,runs[1].behaviour.force);
 await page.click('#recovery-report summary');
 assert.deepEqual(await page.locator('#recovery-measures tr:first-child td').allTextContents(),['Chute','Stable']);
 const row=text=>page.locator('#recovery-measures tr').filter({hasText:text}).locator('td').allTextContents();
 assert.deepEqual(await row('Intervalles poussés'),['2600','2600']);
 assert.deepEqual(await row('Écart maximal'),['0,00','0,00']);
 assert.match(await page.textContent('#recovery-note'),/2600 intervalles à 800 Hz/);
 assert.equal(await page.textContent('#recovery-report th[aria-current=true]'),'Initial');
 for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:800});
  assert(await page.locator('#balance-report').evaluate(el=>el.scrollWidth===el.clientWidth));
 }
 console.log('45 N directs pendant 2 600 intervalles, même virage et comparaison des contrôleurs');
}
