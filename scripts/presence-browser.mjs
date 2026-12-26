import assert from 'node:assert/strict';

// WebKit bloque même file:// avec l'émulation hors ligne de Playwright.
// Les deux parcours ont déjà interdit les requêtes HTTP(S) avec page.route.
// Seule la relecture du même fichier local demande de lever l'émulation.
export async function reloadRoom(page,engine){
  const url=page.url();
  if(engine.name()!=='webkit'||!url.startsWith('file://'))return page.reload();
  const context=page.context();
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  await context.setOffline(false);
  try{await page.reload()}
  finally{await context.setOffline(true)}
  assert.equal(page.url(),url);
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
}
