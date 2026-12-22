// Répertoire commun au guide, aux invitations et aux souvenirs. Les défis
// composent les gestes des six familles et restent accessibles dès l'arrivée.
export const families=[
  ['contact','Contact et mouvement','hand'],
  ['balance','Équilibre et coordination','person-standing'],
  ['imitation','Signes et imitation','flip-horizontal-2'],
  ['travel','Marche et exploration','footprints'],
  ['objects','Balle et dalles','orbit'],
  ['company','Habitudes et complicité','heart']
];

const entries=[
  ['highFive','Tape m’en cinq','Attendez que sa paume se lève et touchez-la au sommet.','M ou Maj + M','five'],
  ['shoulder','Une tape sur l’épaule','Touchez le haut de son bras. Il se tourne et vous tend la main du même côté.','E','shoulder'],
  ['forearm','Guider l’avant-bras','Soulevez doucement son avant-bras. Tirez trop loin et vous sentirez sa résistance.','Maintenir A','arm'],
  ['elbow','Guider le coude','Déplacez son coude vers l’extérieur. Observez la compensation de l’autre épaule.','Maintenir D','elbow'],
  ['pats','Caresses et tapotements','Effleurez sa tête, puis tapotez-la deux fois. Une série trop longue le lasse.','C puis T, T','head'],
  ['rock','Balancement','Poussez doucement son torse à gauche, à droite, puis à gauche. Il prépare le mouvement suivant.','Q, S, Q','rock'],

  ['liftFoot','Lever un pied','Tirez un pied vers le haut. Attendez le transfert du poids sur l’autre jambe avant de lâcher.','Maintenir L','foot'],
  ['oneLeg','Sur un pied','Soulevez un pied. Lâchez dès qu’il décolle et observez combien de temps il tient seul.','L puis relâcher','foot'],
  ['weight','Changer d’appui','Glissez sur le torse vers le pied indiqué. Gardez une légère pression jusqu’au transfert.','Q ou S','shift'],
  ['squats','Flexions à deux','Abaissez une main et lâchez-la. Laissez-le se redresser avant la deuxième flexion.','Maintenir ↓ deux fois','squat'],
  ['resist','Résister puis relâcher','Tirez franchement un avant-bras, sans partir en marche. Relâchez quand il se raidit.','Maintenir X','arm'],
  ['freeze','Statue','Lancez un mouvement, puis donnez le signal « Stop ». Il doit freiner et retrouver ses appuis.','← puis Entrée','stop'],

  ['double','Double salut','Tapotez deux fois ses paumes, du même côté ou en alternant. Il reprend vos deux signes.','M ou Maj + M','tap'],
  ['mirror','Jeu du miroir','Levez une main et relâchez. Il essaie votre mouvement avec l’autre bras.','Maintenir ↑','lift'],
  ['rhythm','À votre rythme','Donnez trois à six tapes en alternant les paumes. Marquez de petites pauses, puis observez le rythme de ses gestes.','M et Maj + M','rhythm'],
  ['leader','Suivez le guide','Regardez ses deux mouvements puis reproduisez-les dans le même ordre, de son point de vue.','↑ et M','sequence'],
  ['reverse','À l’envers','Il refait la dernière suite apprise à rebours. Sans souvenir, montrez-lui d’abord deux gestes.','↑ ou M','reverse'],
  ['finish','À vous de finir','Il commence une suite connue et vous laisse son dernier geste. Sinon, montrez-lui deux gestes.','↑ ou M','sequence'],

  ['come','Viens ici','Choisissez un point proche sur le sol. Il marche vers vous, puis freine sur ses deux pieds.','Flèches · Entrée','walk'],
  ['guide','Main dans la main','Marquez le sol. Tirez une main vers la cible jusqu’au premier pas, puis lâchez pour le laisser finir.','Entrée puis ← ou →','guide'],
  ['path','Suivre un chemin','Posez de deux à quatre repères au sol. Choisissez « Partir » pour le voir rejoindre chacun à son tour.','Flèches · Entrée · V','path'],
  ['stopGo','Stop et encore','Désignez un point. Donnez le signal d’arrêt pendant la marche, puis celui du départ après le freinage.','Entrée à chaque signal','stop'],
  ['turn','Changer de direction','Choisissez un premier point, puis un autre sur le côté pendant sa marche. Il ralentit pour tourner.','Flèches · Entrée','path'],
  ['home','Retour au cercle','Il regagne le centre du cercle. S’il y est déjà, indiquez une première destination pour l’aller.','Entrée','home'],

  ['leftBall','De la main gauche','Laissez le chariot passer à sa gauche. Tirez la balle vers lui, puis lâchez-la.','B','left'],
  ['rally','Une main puis l’autre','Lancez la balle. Après un renvoi, laissez le fil changer de côté et relancez.','B deux fois','ball'],
  ['target','Viser le cerceau','Déplacez le cerceau avant le lancer. La balle doit le traverser après un renvoi de la paume.','Flèches puis B','hoop'],
  ['gentle','Renvoi tout doux','Lancez sans trop tendre le fil. À la sortie de sa main, la balle doit filer entre 0,25 et 1,10 m/s.','B','ball'],
  ['moving','Cible mobile','Observez le lent va-et-vient du cerceau. Il ajuste son bras en anticipant son passage.','B','hoop'],
  ['tiles','Dalles lumineuses','Placez une à quatre dalles. Lancez le parcours. Seul un pied qui prend appui allume une dalle.','Flèches · Entrée · V','tiles'],

  ['invite','Invitation à jouer','Suivez son regard. Acceptez sa proposition pour jouer ensemble ou laissez-le choisir une autre fois.','Entrée ou Échap','invite'],
  ['greeting','Notre salut','Il vous reconnaît à votre main préférée ou à une suite familière. Répondez à son dernier signe.','M ou ↑','tap'],
  ['teach','Apprendre une suite','Montrez deux à quatre gestes. Levez une main, tapotez une paume ou demandez « Tape m’en cinq ». Terminez pour le voir essayer.','↑, M ou H puis V','sequence'],
  ['practice','Il s’entraîne','Regardez-le reprendre une suite ou un geste connu. Sans souvenir, il essaie un premier salut.','Échap pour interrompre','lift'],
  ['reconcile','Se réconcilier','Après une frayeur, caressez lentement sa tête. Laissez-le souffler, puis offrez-lui un autre contact doux.','C deux fois','head'],
  ['ritual','Notre rituel','Il propose de rejouer à une activité que vous réussissez souvent. Sans habitude, choisissez ensemble par un premier essai.','Entrée','invite']
];

export const activities=entries.map(([id,title,help,keys,demo],i)=>({
  id,title,help,keys,demo,family:families[Math.floor(i/6)][0]
}));
export const challenges=[
  ['secret','La poignée de main secrète','Levez sa main droite, tapotez la gauche et tapez dans sa paume droite levée. Laissez-le essayer. À force de réussir, il prendra les devants.','↑ · Maj + M · M','sequence'],
  ['obstacle','Le parcours d’équilibre','Placez trois dalles. Guidez-le à la première, laissez-le rejoindre les deux autres, puis levez un pied sur la dernière.','Entrée · → · L','tiles'],
  ['cooperative','Ensemble au cerceau','Réglez la cible, indiquez une place au sol et guidez-le par la main. Après chaque renvoi réussi, le jeu change de main et le cercle se resserre puis se déplace.','Flèches · Entrée · → · B','hoop'],
  ['duel','Le duel d’imitation','Montrez deux gestes. Il reprend la suite et ajoute un geste. Refaites toute la suite et ajoutez-en un à votre tour, jusqu’à six.','↑ et M','sequence'],
  ['surprise','Une réaction inattendue','Deux poussées brusques le rendent prudent. Observez sa réaction, puis retrouvez sa confiance par des gestes doux et un salut.','P, P puis C et M','rock']
].map(([id,title,help,keys,demo])=>({id,title,help,keys,demo,family:'challenges'}));

export const catalogue=new Map([...activities,...challenges].map(item=>[item.id,item]));
// Après une réussite, une seule suggestion facultative. Toutes les fiches
// restent disponibles indépendamment de ce chemin dans le guide.
const next={
  highFive:'double',shoulder:'highFive',forearm:'resist',elbow:'mirror',pats:'greeting',rock:'weight',
  liftFoot:'oneLeg',oneLeg:'obstacle',weight:'liftFoot',squats:'freeze',resist:'forearm',freeze:'stopGo',
  double:'rhythm',mirror:'leader',rhythm:'teach',leader:'duel',reverse:'finish',finish:'greeting',
  come:'guide',guide:'path',path:'tiles',stopGo:'turn',turn:'home',home:'come',
  leftBall:'rally',rally:'target',target:'moving',gentle:'target',moving:'cooperative',tiles:'obstacle',
  greeting:'secret',teach:'reverse',practice:'finish',reconcile:'greeting',
  secret:'finish',obstacle:'home',cooperative:'gentle',duel:'teach',surprise:'ritual'
};
export function continuation(id,life){
  if(life.wary&&id!=='reconcile')return catalogue.get('reconcile');
  if(life.traits.energy<.25&&id!=='pats')return catalogue.get('pats');
  return catalogue.get(next[id]);
}
export const sideName=body=>[7,11,12,13].includes(body)?'droite':'gauche';
export function signName({kind,body}){
  if(kind==='stroke')return 'Caresse sur la tête';
  const name=kind==='lift'?'Lever':kind==='five'?'Tape m’en cinq':'Paume';
  return name+' · '+sideName(body);
}
