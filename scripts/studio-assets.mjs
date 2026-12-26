import {copyFile,readFile,writeFile} from 'node:fs/promises';

export const studio=['waiting.js','stage.js','challenge.js','game-ui.js','recorder.js','plot.js','overlay.js','contact-feedback.js','glove.js','mitten.webp','pointer.js','push-pad.js','inspector.js','r30.js','mark.svg','credits.txt',
 'balance.js','balance-meter.js','plantar-motion.js','movement-state.js','movement-observer.js','motion-reference.js','gait-analysis.js',
 'guided-balance.js','coordination.js','gait-profile.js','cmu-profile.js','coordination-ui.js','command-replay.js','manual-interaction.js','manual-interaction-v1.js','manual-replay.js',
 'reference-bank.js','cmu-validation.json.gz','coordination-player.js','coordination-file.js',
 'walk-trial.js','walk-ui.js','balance-dynamics.js','balance-getup.js','pull-gait.js','turn-recovery.js','r28-inverse.js',
 'gesture-ui.js','courbe.geste.json','quart-de-tour.geste.json','virage-45.geste.json','expression.js','mannequin.js','human-rig.js','human-material.js','human.js','companion.js','companion-face.js','companion-fur.js','display-choice.js','playroom.js','playroom.webp','nunito.woff2','nunito-LICENSE.txt','companion-pose.js','portrait.js','human-canvas.js',
 'companion-brush.js','terrain.js','terrain-walk.js','terrain-view.js','terrain-ui.js',
 'arm-correction.js','adaptive-balance.js','morphology.js','compact.js','live-session.js','hand-intent.js','hand-trial.js',
 'mobile-performance.js','adaptation-ui.js','adaptation-meter.js','wasm-views.js',
 'presence.html','presence.css','presence.js','presence-scene.js','presence-room.js','presence-attention.js','presence-interaction.js','presence-touch.js',
 'presence-catalog.js','presence-experience.js','presence-activities.js','presence-activity.js','presence-limbs.js','presence-field.js','presence-guide.js','presence-demo.js',
 'presence-body-games.js','presence-sequences.js','presence-routes.js','presence-rally.js',
 'presence-toy.js','presence-balloon.js','presence-wobbler.js','presence-toy-view.js','presence-bat.js','presence-curiosity.js','presence-firefly.js',
 'presence-behavior.js','presence-ball.js','presence-collision.js','presence-stride.js','presence-memory.js','presence-relationship.js','presence-journal.js','rooms.js'];
export const resources={
 'vendor/three.module.min.js':'three/build/three.module.min.js',
 'vendor/three.core.min.js':'three/build/three.core.min.js',
 'vendor/inter.woff2':'@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
 'vendor/three-LICENSE.txt':'three/LICENSE',
 'vendor/inter-LICENSE.txt':'@fontsource-variable/inter/LICENSE',
 'vendor/lucide-LICENSE.txt':'lucide-static/LICENSE'
};

export async function buildStudio(out) {
 for(const f of studio)await copyFile('web/mujoco/'+f,out+'/'+f);
 for(const [f,source] of Object.entries(resources))await copyFile('node_modules/'+source,out+'/'+f);
 const svg=[];
 for(const name of ('mountain circle-help trophy history cpu blocks camera download box maximize minimize mouse-pointer-2 orbit hand layers scan plus minus focus mouse sliders-horizontal chart-no-axes-combined activity info move-right move-left zap settings-2 git-compare-arrows rotate-ccw play pause step-forward footprints route timer person-standing table-2 x move chevron-right flip-horizontal-2 arrow-left book-heart heart move-down smile sparkles handshake').split(' ')){
   const raw=await readFile('node_modules/lucide-static/icons/'+name+'.svg','utf8');
   svg.push('<symbol id="'+name+'" viewBox="0 0 24 24">'+raw.match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1]+'</symbol>');
 }
 await writeFile(out+'/icons.svg','<svg xmlns="http://www.w3.org/2000/svg">'+svg.join('')+'</svg>');
}
