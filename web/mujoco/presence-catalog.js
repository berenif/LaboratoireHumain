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
  ['highFive','Tape m’en cinq','Quand il lève la main, attendez son signal puis touchez sa paume.','M ou Maj + M','five'],
  ['shoulder','Une tape sur l’épaule','Touchez le point doré sur son épaule. Il vous tendra la main de ce côté.','E ou Maj + E','shoulder'],
  ['forearm','Guider l’avant-bras','Posez le doigt sur le point doré de son avant-bras. Soulevez un peu puis relâchez.','Maintenir A','arm'],
  ['elbow','Guider le coude','Écartez doucement son coude en partant du point doré. Attendez que l’autre épaule bouge.','Maintenir D','elbow'],
  ['pats','Caresses et tapotements','Gardez la main une seconde sur sa tête. Relâchez puis donnez deux petites tapes rapprochées.','C puis T, T','head'],
  ['rock','Balancement','Faites-le doucement osciller en poussant son torse à gauche, à droite, puis à gauche.','Q, S, Q','rock'],

  ['liftFoot','Lever un pied','Soulevez doucement un pied. Quand son poids passe sur l’autre jambe, lâchez au signal.','Maintenir L','foot'],
  ['oneLeg','Sur un pied','Levez un pied et lâchez-le dès qu’il décolle. Voyez combien de temps il tient tout seul.','Maintenir L puis lâcher','foot'],
  ['weight','Changer d’appui','Glissez sur son torse vers le pied indiqué. Gardez une légère pression jusqu’au signal.','Q ou S','shift'],
  ['squats','Flexions à deux','Baissez sa main puis lâchez-la. Attendez qu’il se redresse pour recommencer.','Maintenir ↓ deux fois','squat'],
  ['resist','Résister puis relâcher','Depuis le point doré, tirez doucement son avant-bras sur le côté. Relâchez au signal.','Maintenir X','arm'],
  ['freeze','Statue','Tirez une main sur le côté pour le faire marcher. Pendant qu’il bouge, choisissez « Stop ».','Maintenir ← puis Entrée','stop'],

  ['double','Double salut','Donnez deux petites tapes rapprochées, sur une paume ou les deux. À lui de vous imiter.','M ou Maj + M, deux fois','tap'],
  ['mirror','Jeu du miroir','Levez sa main un instant puis lâchez-la. Il essaie à son tour avec l’autre bras.','Maintenir ↑ ou Maj + ↑','lift'],
  ['rhythm','À votre rythme','Tapotez les deux paumes en alternance, trois à six fois. Marquez une pause et observez le rythme de ses gestes.','Alterner M et Maj + M','rhythm'],
  ['leader','Suivez le guide','Regardez ses deux gestes, puis refaites-les dans l’ordre. Sa main droite est à votre gauche.','↑ ou M, Maj pour sa gauche','sequence'],
  ['reverse','À l’envers','Il reprend votre dernière suite en sens inverse. Pour une première fois, montrez-lui deux gestes.','↑ ou M','reverse'],
  ['finish','À vous de finir','Il commence votre suite. À vous de faire le dernier geste. La première fois, montrez-lui deux gestes.','↑ ou M','sequence'],

  ['come','Viens ici','Touchez le sol à quelques pas de lui. Il vous rejoint et s’arrête sur ses deux pieds.','Flèches puis Entrée','walk'],
  ['guide','Main dans la main','Touchez le sol puis tirez sa main vers ce repère. Après le premier pas, lâchez-la. Il finit seul.','Entrée puis ← ou →','guide'],
  ['path','Suivre un chemin','Posez deux à quatre repères au sol. Choisissez « Partir » pour le voir suivre votre chemin.','Flèches · Entrée · V','path'],
  ['stopGo','Stop et encore','Visez un point un peu éloigné. Après son premier pas, choisissez « Stop ». Quand il s’arrête, choisissez « Repartir ».','Entrée à chaque signal','stop'],
  ['turn','Changer de direction','Touchez le sol un peu plus loin. Après son premier pas, touchez un point sur le côté pour le faire tourner.','Flèches puis Entrée','path'],
  ['home','Retour au cercle','Laissez-le retrouver le centre du cercle. S’il y est déjà, indiquez-lui où aller avant de revenir.','Entrée','home'],

  ['leftBall','De la main gauche','Attendez que la balle arrive près de sa main gauche. Tirez-la vers lui et lâchez-la.','B','left'],
  ['rally','Une main puis l’autre','Lancez la balle vers lui. Après son renvoi, attendez qu’elle change de côté, puis relancez.','B à chaque lancer','ball'],
  ['target','Viser le cerceau','Déplacez le cerceau par sa poignée verte. Lancez-lui la balle et regardez s’il la renvoie à travers.','Flèches puis B','hoop'],
  ['gentle','Renvoi tout doux','Tirez la balle vers lui sur une petite distance puis lâchez. Le but est qu’il vous la renvoie tout doucement.','B','ball'],
  ['moving','Cible mobile','Suivez le cerceau des yeux. Lancez la balle vers lui et regardez comme il ajuste son bras.','B','hoop'],
  ['tiles','Dalles lumineuses','Posez une à quatre dalles et choisissez « Partir ». Chaque dalle s’allume sous le poids de son pas.','Flèches · Entrée · V','tiles'],

  ['invite','Invitation à jouer','Laissez-le choisir un jeu. Acceptez, demandez une autre idée ou choisissez « Plus tard » pour jouer librement.','Entrée · V · Échap','invite'],
  ['greeting','Notre salut','Regardez son salut et répondez au dernier signe. Il peut aussi commencer un rituel appris ensemble.','M, ↑ ou C','tap'],
  ['teach','Apprendre une suite','Montrez deux à quatre gestes. Levez sa main, touchez sa paume ou demandez « Tape m’en cinq ». Puis choisissez « Terminer ».','↑, M ou H puis V','sequence'],
  ['practice','Il s’entraîne','Laissez-le essayer un geste qu’il connaît ou une suite apprise ensemble. Pour une première fois, il vous salue.','Échap pour arrêter','lift'],
  ['reconcile','Se réconcilier','Caressez lentement sa tête. Laissez-le souffler, puis offrez-lui une seconde caresse ou touchez sa paume.','C puis C ou M','head'],
  ['ritual','Notre rituel','Il vous propose un jeu qu’il aime refaire avec vous. À la première visite, découvrez ensemble ce qui lui plaît.','Entrée · V · Échap','invite']
];

export const activities=entries.map(([id,title,help,keys,demo],i)=>({
  id,title,help,keys,demo,family:families[Math.floor(i/6)][0]
}));
export const challenges=[
  ['secret','La poignée de main secrète','Levez sa main droite, puis tapotez sa paume gauche. Quand il présente la droite, tapez dedans. À lui d’essayer.','↑ · Maj + M · M','sequence'],
  ['obstacle','Le parcours d’équilibre','Posez trois dalles. Tenez sa main jusqu’à la première, puis laissez-le marcher. Sur la dernière dalle, levez-lui un pied puis lâchez.','Entrée × 3 · → · L','tiles'],
  ['cooperative','Ensemble au cerceau','Validez le cerceau avec « Choisir la cible ». Touchez le sol et guidez-le par la main. Visez trois renvois en alternant les côtés.','Flèches · Entrée · → · B','hoop'],
  ['duel','Le duel d’imitation','Inventez deux gestes. Il vous imite et ajoute un signe. Refaites toute la suite et ajoutez un signe à votre tour, jusqu’à six.','↑ ou M, Maj pour sa gauche','sequence'],
  ['surprise','Une réaction inattendue','Deux poussées brusques le surprennent. Prenez le temps de le rassurer avec une caresse, puis un salut.','P, P puis C et M','rock']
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
