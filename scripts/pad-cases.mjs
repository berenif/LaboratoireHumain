// Angles dans le plan du disque en degrés, azimut de la caméra en radians.
// Le mannequin est placé dans le même repère à chaque essai.
const cardinal=[0,90,180,270];
const basic=[
 ...cardinal.flatMap(from=>[35,45].map(force=>({start:0,yaw:.94,from,force}))),
 ...[45,-45,90,-90,180].map(to=>({from:0,to,force:45,delay:.105})),
 ...[90,-90,180,-180].map(to=>({from:0,to,force:45,delay:1,turn:1.2,duration:4})),
 ...[90,-90,180,-180].map(to=>({from:0,to,force:35,delay:1,turn:.3,duration:3.5})),
 ...cardinal.map(from=>({from,force:15,duration:.15})),
];
const turns=[
 ...[.25,.6,1.05,2.3].flatMap(delay=>[25,-25,90,-90,180].map(to=>({from:0,to,force:45,delay,duration:delay+3}))),
 ...[.105,.65].flatMap(delay=>[25,-25,90,-90,180].map(a=>({from:90,to:90+a,force:35,delay,duration:delay+3}))),
 ...[90,180,270].flatMap(from=>[30,-30,180].map(a=>({from,to:from+a,force:45,delay:1,duration:4}))),
];

// Deux côtés, six secteurs. Le couple conserve la force et le délai, mais
// inverse la direction initiale et le changement de cap.
const mirrors=Array.from({length:36},(_,i)=>{
 const row=Math.floor(i/6),col=i%6;
 const force=35+5*((col+row)%3),from=30*row+(i*11%29)+.75;
 const delta=[40,55,70,90,120,160][col]*(row%2?-1:1);
 const delay=(80+(i*139%1613))/800;
 return [-1,1].map(side=>({from:side*from,to:side*(from+delta),force,delay,duration:delay+3}));
}).flat();
// Arcs lents (½ tour en 4 s) et plus soutenus (2,5 s), avec deux
// intensités. Franchir les frontières entre quadrants dans les deux sens.
const curves=[0,45,90,135].flatMap(from=>[35,45].flatMap(force=>[2.5,4].flatMap(turn=>
 [-1,1].map(s=>({from,to:from+s*180,force,delay:.85,turn,duration:turn+2.35})))));
const ramps=[0,45,90,135,180,225,270,315].flatMap(from=>[
 {initial:6,force:45,delay:.2,turn:.7},
 {initial:45,force:12,delay:2.2,turn:.55},
 {initial:25,force:45,delay:1.2,turn:.06},
 {initial:40,force:18,delay:1.5,turn:.96}
].map(c=>({from,...c,duration:4.5})));
// Petit geste depuis la pose de départ ou une fois les appuis pris.
const fine=[0,1.5,4,9].flatMap((start,k)=>Array.from({length:8},(_,i)=>({
 start,from:45*i+11,force:[11,18,21,24][(k+i)%4],duration:2.5,
})));
// Positions successives d'un doigt, mesurées entre deux affichages.
// La simulation et le lâcher restent à 800 Hz.
const jobs=(make)=>Array.from({length:16},(_,i)=>{
 const index=i%8,fast=i<8;
 const from=11+45*index,yaw=index%2 ? .94 : -.63;
 return {from,to:from,yaw,rate:fast?30:60,...make({index,from,fast,s:index%2?1:-1})};
});
// Du centre au bord, puis position maintenue.
const launch=jobs(({index,fast})=>({
 initial:2,force:index%3?45:35,delay:0,turn:fast ? .16 : .46,duration:3
}));
// Lâcher en plein virage sans stabiliser la direction.
const bend=jobs(({index,fast,from,s})=>({
 force:index%3?45:35,delay:.55+index*.05,turn:fast?1.25:2.1,duration:fast?1.8+index*.05:2.65+index*.05,to:from+s*90
}));
// Changer la force et la direction à la fois puis continuer à marcher.
const mixed=jobs(({index,fast,from,s})=>({
 initial:35,force:45,delay:.48+index*.1,turn:fast ? .09 : .44,duration:3.75,to:from+s*28
}));

const gestures={basic,turns,mirrors,curves,ramps,fine,launch,bend,mixed};
export const padSeries=Object.keys(gestures);

export function padCases(series){
 if(!padSeries.includes(series))throw Error('--series='+padSeries.join('|'));
 return gestures[series].map(sample=>({
   start:2,yaw:0,delay:0,turn:0,duration:3,to:sample.from,...sample
 }));
}
