import {renderPullProof} from './pull-contact-sheet.mjs';

await renderPullProof(process.argv[2], () => ({
  title: 'Préparation dynamique — préflight arrêté, aucun tick',
  subtitle: 'Géométries de l’état restauré · 0 tick · conflit raccord continu / garde prédictive des genoux',
  captions: ['État natif 001 restauré, pose mesurée', 'Même état : aucun mouvement intégré'],
}));
