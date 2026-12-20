// Chargé par --import. Le module guidé importe sa classe de base d'origine
// avant que les tests ne demandent leur contrôleur.
import {register} from 'node:module';
export {GuidedBalance as Balance} from '../../web/dist/guided-balance.js';
register('./test-resolution.mjs',import.meta.url);
