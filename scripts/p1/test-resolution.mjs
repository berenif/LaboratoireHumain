// Limiter la substitution au banc et aux essais qui importent directement
// Balance. Aucune réécriture du code des essais ni du solveur.
const lab=new URL('../check-balance.mjs',import.meta.url).href;
const tests=new URL('../../tests/',import.meta.url).href;
const base=new URL('../../web/dist/balance.js',import.meta.url).href;
const guided=new URL('./test-guided.mjs',import.meta.url).href;

export async function resolve(specifier,context,next){
  const found=await next(specifier,context);
  const parent=context.parentURL;
  if(found.url===base&&(parent===lab||parent?.startsWith(tests)))return {...found,url:guided};
  return found;
}
