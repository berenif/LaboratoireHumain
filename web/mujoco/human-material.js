import * as THREE from './vendor/three.module.min.js';

// Visual extents in metres for the compact coat, independent of contacts.
export const crownRadius=.448;
export function coatRadius(body,radius){
  if(body===2)return crownRadius;
  if(body===4)return .467;
  if(body===13||body===16)return .186;
  return radius;
}

// All vertices have at most two influences. Bind space is world space.
const vertexShader=`
  #include <skinning_pars_vertex>
  attribute vec3 tint;
  attribute float part;
  attribute float finish;
  uniform float floorZ;
  uniform float selected;
  uniform float highlight;
  varying vec3 n;
  varying vec3 c;
  varying vec3 eye;
  varying vec4 coat;
  varying float side;
  varying float height;
  void main(){
    mat4 skin=skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y);
    vec4 world=skin*vec4(position,1.);
    world.z=max(world.z,floorZ);
    height=world.z-floorZ;
    vec4 p=modelViewMatrix*world;
    n=normalMatrix*mat3(skin)*normal;
    eye=-p.xyz;
    coat=vec4(part==2. ? position*2.7 : position,finish);
    side=normal.y*normal.y;
    c=tint;
    if(part==selected)c=mix(c,vec3(.14,.80,.99),.65);
    if(part==highlight)c=mix(tint,vec3(1.,.51,.10),.77);
    gl_Position=projectionMatrix*p;
  }
`;

// One small, repeatable grain tile per renderer. Mipmaps fade the fine
// strands at a distance and on the lower resolution mobile tiers.
function grain(){
  const data=new Uint8Array(128*128);
  let seed=23;
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    data[i]=seed>>>24;
  }
  const texture=new THREE.DataTexture(data,128,128,THREE.RedFormat);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

const fragmentShader=`
  varying vec3 n;
  varying vec3 c;
  varying vec3 eye;
  varying vec4 coat;
  varying float side;
  varying float height;
  uniform sampler2D grain;
  void main(){
    vec3 N=normalize(n),V=normalize(eye);
    vec3 L=normalize(vec3(-.50,.72,.56));
    float light=dot(N,L);
    float facing=clamp(dot(N,V),0.,1.);
    float key=smoothstep(-.46,.92,light);
    float rim=max(dot(N,vec3(.86,.34,-.37)),0.);
    if(coat.w>.5){
      if(coat.w<1.5){
        // Two oblique projections in bind space. The nap follows each
        // limb through a bend and never swims as the camera turns.
        vec3 p=coat.xyz;
        float curl=.003*sin(61.*p.z+38.*p.y);
        vec2 uv=vec2(p.y+.07*p.x+curl,p.z+.23*p.x);
        vec2 uv2=vec2(p.x-.16*p.y-curl,p.z-.27*p.y);
        float fibers=mix(texture2D(grain,uv*vec2(7.8,1.41)).r,
                         texture2D(grain,uv2*vec2(6.4,1.32)).r,side)-.5;
        vec3 diffuse=mix(vec3(.39,.55,.73),vec3(1.01,1.02,1.02),key);
        float fuzz=(1.-facing)*(1.-facing);
        vec3 color=c*diffuse*(1.+.171*fibers);
        color+=vec3(.60,.78,.97)*(.25*rim*rim+.34*fuzz)*(.84+.72*fibers);
        color*=mix(.54,1.,smoothstep(0.,.042,height));
        gl_FragColor=vec4(color,1.);
      }else{
        // Keep the catchlights and warm golden markings clear in shadow.
        vec3 color=c*mix(vec3(.72,.80,.92),vec3(1.04),key);
        float glow=smoothstep(2.,3.,coat.w);
        gl_FragColor=vec4(mix(color,c+vec3(.1,.05,.18)*key,glow),1.);
      }
      return;
    }
    float shine=pow(max(0.,dot(N,normalize(V+L))),32.);
    float value=max(c.r,max(c.g,c.b));
    vec3 color=c*mix(vec3(.45,.64,.78),vec3(1.09,1.08,1.04),key);
    color+=value*(vec3(.18,.19,.16)*shine+vec3(.13,.21,.23)*rim*rim);
    color+=vec3(.00,.065,.09)*max(0.,-N.y)*value;
    color=mix(color,vec3(.045,.15,.22),.68*(1.-smoothstep(.0,.24,facing)));
    gl_FragColor=vec4(color,1.);
  }
`;

export function humanMaterial(){
  const uniforms={floorZ:{value:0},selected:{value:0},highlight:{value:0},grain:{value:grain()}};
  return new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms});
}
