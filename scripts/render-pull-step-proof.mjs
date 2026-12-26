import {renderPullProof} from './pull-contact-sheet.mjs';

await renderPullProof(process.argv[2], ({protocol, restoration, newTicks}, rows) => {
  const nativeLaw = protocol?.maxLocalCandidates === 2;
  const wholeBody = protocol?.interpretation?.startsWith('Approximate whole-body');
  const wholeTitle = newTicks ? 'Traction du bras — transfert observé, aucune levée'
    : 'Traction du bras — calcul corps entier arrêté, aucun pas';
  if (nativeLaw || protocol?.forwardsPerTick === 23 || (wholeBody && newTicks === 0)) {
    let title = 'Traction du bras — observation courte arrêtée, aucun pas';
    let last = 'Appuis conservés ; arrêt avant tick suivant';
    if (nativeLaw) {
      title = 'Traction du bras — 20 ms observées, aucune levée';
      last = 'Arrêt : deux modèles locaux non qualifiés';
    } else if (wholeBody) {
      title = wholeTitle;
      last = 'Arrêt KKT ; aucune commande appliquée';
    }
    return {
      title,
      subtitle: `Relecture début / fin des géométries enregistrées · ${newTicks} ticks appliqués · arrêt avant commande suivante`,
      captions: ['Départ natif restauré, avant activation', last],
    };
  }

  const start = rows[0].t, end = rows.at(-1).t;
  const subtitle = 'Relecture exacte de géométries enregistrées à 40 Hz · aucune simulation rejouée';
  const times = restoration
    ? Array.from({length: 6}, (_, i) => start + (end - start) * i / 5)
    : [0, 10, 10.05, 10.125, 10.2, end];
  if (wholeBody || restoration) {
    const middle = wholeBody ? 'Transfert en cours, pied encore chargé' : 'Transfert demandé, pied chargé';
    const last = wholeBody ? 'Arrêt numérique avant commande suivante' : 'Arrêt : inclinaison > 20°';
    return {
      title: wholeBody ? wholeTitle : 'Traction du bras — limite d’inclinaison, aucun pas',
      subtitle, times,
      captions: ['État natif restauré, raccord déclaré', ...Array(4).fill(middle), last],
    };
  }
  return {
    title: 'Traction du bras — arrêt avant transfert, aucun pas',
    subtitle, times,
    captions: ['Départ Reset', 'Debout avant traction', ...Array(3).fill('Traction réelle, pied encore chargé'),
      'Arrêt : référence ROM refusée'],
  };
});
