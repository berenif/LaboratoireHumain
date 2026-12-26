import {renderPullProof} from './pull-contact-sheet.mjs';

await renderPullProof(process.argv[2], ({newTicks}) => ({
  title: `Récupération initiale — arrêt après ${newTicks} ticks, aucun pas`,
  subtitle: 'Relecture des géométries enregistrées · 2,5 ms réelles · enveloppe de récupération non tenue',
  captions: ['État natif 001 restauré, avant commande', 'Arrêt au second tick, genoux encore sortants'],
}));
