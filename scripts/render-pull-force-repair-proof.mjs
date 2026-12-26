import {renderPullProof} from './pull-contact-sheet.mjs';

await renderPullProof(process.argv[2], ({newTicks, summary}, rows) => ({
  title: `Préparation physique — ${newTicks} ticks, aucun pas qualifié`,
  subtitle: 'Relecture de géométries réellement enregistrées à 40 Hz · aucun rejeu physique',
  times: [rows[0].t, summary.recoveredAt ?? rows[Math.floor(rows.length / 2)].t, rows.at(-1).t],
  captions: ['Checkpoint8232 repris, aucun rejeu', 'Après retour observé des genoux', row => `Phase finale : ${row.phase}`],
}));
