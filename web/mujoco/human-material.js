import {smooth} from './human-rig.js';
import {grainTile,lightCoat} from './companion-fur.js';
import * as THREE from './vendor/three.module.min.js';

// All vertices have at most two influences. Bind space is world space.
const vertexShader=`
  #include <skinning_pars_vertex>
  ${lightCoat}
  attribute vec3 tint;
  attribute float part;
  attribute float finish;
  attribute vec3 comb;
  uniform float floorZ;
  uniform float selected;
  uniform float highlight;
  varying vec3 n;
  varying vec3 c;
  varying vec3 eye;
  varying vec4 coat;
  varying vec3 nap;
  void main(){
    mat4 skin=skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y);
    vec4 world=skin*vec4(position,1.);
    world.z=max(world.z,floorZ);

    vec4 p=modelViewMatrix*world;
    n=normalMatrix*mat3(skin)*normal;
    eye=-p.xyz;
    coat=vec4(position,finish);
    nap=comb;

    c=tint;
    if(part==selected)c=mix(c,vec3(.14,.80,.99),.65);
    if(part==highlight)c=mix(tint,vec3(1.,.51,.10),.77);
    if(finish==1.||finish>=4.){
      // Lighting varies slowly across the underlying coat. Evaluate it
      // once per vertex. Only the combed grain needs per-pixel sampling.
      vec3 T=normalize(normalMatrix*mat3(skin)*comb+vec3(.001));
      c=fluff(c,normalize(n),normalize(eye),T,world.z-floorZ);
      if(finish==5.)c+=vec3(.105,.068,.015)*smoothstep(-.46,.92,dot(normalize(n),normalize(vec3(-.5,.72,.56))));
    }else if(finish>1.){
      // Keep the catchlights and warm golden markings clear in shadow.
      float key=smoothstep(-.46,.92,dot(normalize(n),normalize(vec3(-.50,.72,.56))));
      c=finish>2. ? c+vec3(.04)*key : c*mix(vec3(.85,.83,.88),vec3(1.025,1.02,1.025),key);
    }
    gl_Position=projectionMatrix*p;
  }
`;

// One small, repeatable grain tile per renderer. Mipmaps fade the fine
// strands at a distance and on the lower resolution mobile tiers.
function grain(){
  const n=256,data=grainTile(n);
  const texture=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

// The fine radial lines stay centred on the pupil as it moves behind
// the eyelid. Bake the highlights once, away from the render loop.
function iris(){
  const n=192,data=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=(i+.5)*2/n-1,y=(j+.5)*2/n-1;
    const r=Math.hypot(x,y),angle=Math.atan2(y,x);
    const band=smooth((r-.64)/.1)*(1-smooth((r-.88)/.12));
    const fibre=Math.sin(angle*113+r*7+Math.sin(angle*31))+.6*Math.sin(55*angle-r*16);
    const blue=band*(.68-.45*y)*fibre;
    const ring=1-smooth((Math.abs(Math.hypot(x+.02,y+.07)-.94)-.008)/.032);
    const k=4*(j*n+i);
    data[k]=Math.round(127.5+64*blue);
    data[k+1]=Math.round(255*ring*smooth((y-.3*x-.29)/.69));
    const gleam=Math.hypot(x+32/82,y-34/82);
    data[k+2]=Math.round(255*(1-smooth((gleam-.15)/.23)));
    data[k+3]=255;
  }
  const map=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

const fragmentShader=`
  varying vec3 n;
  varying vec3 c;
  varying vec3 eye;
  varying vec4 coat;
  varying vec3 nap;
  uniform sampler2D grain, iris;
  uniform bool compact;
  // Line-filtered noise in bind space. Two projections avoid stretching
  // the grain across the sides, the back or the circular crown.
  float brush(vec2 p,vec2 dir){
    vec2 uv=2.38*p;
    vec4 w=vec4(dir,.7071*(dir.x+dir.y),.7071*(dir.x-dir.y));
    w*=w;w*=w;w*=w;
    return dot(texture2D(grain,uv)-.5,w)/(dot(w,vec4(1.))+.00001);
  }
  void main(){
    if(compact){
      vec3 color=c;
      if(coat.w<1.5||coat.w>3.5){
        // Work in units of 10 cm to keep the eighth powers of the
        // weights in range even on reduced-precision mobile hardware.
        vec3 p=coat.xyz,D=.01*nap;
        #ifdef SOFTWARE
          // Keep the single texture fetch on software WebGL. At the
          // flanks the front projection sees the fur edge-on. Comb
          // down and slightly back in the XZ plane there instead.
          vec2 q=p.yz+vec2(.36,-.31)*p.x,dir=D.yz+vec2(.36,-.31)*D.x;
          if(coat.w<1.5&&abs(p.x)<abs(p.y)*.86){
            q=vec2(p.x-.18*p.z,p.z-.08*p.y);
            dir=vec2(D.x-.18*D.z,D.z-.08*D.y);
          }
          float fibres=brush(q,dir);
          color*=1.+.179*fibres;
        #else
          vec2 a=p.yz+vec2(.24,-.29)*p.x,b=p.xz+vec2(.38,.25)*p.y;
          vec2 curl=.012*(texture2D(grain,(a+b)*.16).xy-.5);
          float fibres=brush(a+curl,D.yz+vec2(.24,-.29)*D.x)+brush(b+curl.yx,D.xz+vec2(.38,.25)*D.y);
          color*=1.+.139*fibres;
        #endif
      }else if(nap.z>.5){
        vec3 sampleEye=texture2D(iris,nap.xy*.5+.5).rgb;
        color+=vec3(.044,.104,.228)*(sampleEye.r-.5)+vec3(.13,.21,.33)*sampleEye.g
          +vec3(.24,.27,.39)*sampleEye.b;
      }
      gl_FragColor=vec4(color,1.);
      return;
    }
    vec3 N=normalize(n),V=normalize(eye);
    vec3 L=normalize(vec3(-.50,.72,.56));
    float light=dot(N,L);
    float facing=clamp(dot(N,V),0.,1.);
    float key=smoothstep(-.46,.92,light);
    float rim=max(dot(N,vec3(.86,.34,-.37)),0.);
    float shine=pow(max(0.,dot(N,normalize(V+L))),32.);
    float value=max(c.r,max(c.g,c.b));
    vec3 color=c*mix(vec3(.45,.64,.78),vec3(1.09,1.08,1.04),key);
    color+=value*(vec3(.18,.19,.16)*shine+vec3(.13,.21,.23)*rim*rim);
    color+=vec3(.00,.065,.09)*max(0.,-N.y)*value;
    color=mix(color,vec3(.045,.15,.22),.68*(1.-smoothstep(.0,.24,facing)));
    gl_FragColor=vec4(color,1.);
  }
`;

export function softwareRendering(gl){
  const info=gl?.getExtension('WEBGL_debug_renderer_info');
  return !!info&&/swiftshader|llvmpipe|softpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
}

export function humanMaterial(software=false){
  const uniforms={floorZ:{value:0},selected:{value:0},highlight:{value:0},
    compact:{value:false},grain:{value:grain()},iris:{value:iris()}};
  const defines=software?{SOFTWARE:1}:{};
  const material=new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms,defines});
  material.defaultAttributeValues.comb=[0,0,0];
  return material;
}
