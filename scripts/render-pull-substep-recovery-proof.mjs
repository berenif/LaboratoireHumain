import {renderPullProof} from './pull-contact-sheet.mjs';

await renderPullProof(process.argv[2], ({newTicks}) => ({
  title: `Récupération bornée — arrêt logiciel après ${newTicks} ticks`,
  subtitle: 'Relecture des géométries enregistrées · 35 ticks / 43,75 ms · aucun rejeu physique',
  captions: ['Reprise du checkpoint, sans rejouer001', 'Arrêt logiciel −0 / +0, aucune levée'],
}));
