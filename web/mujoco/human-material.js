import {smooth} from './human-rig.js';
import {grainTile,lightCoat} from './companion-fur.js';
import {brushLimit,brushShader} from './companion-brush.js';
import * as THREE from './vendor/three.module.min.js';

// All vertices have at most two influences. Bind space is world space.
const vertexShader=`
  #include <skinning_pars_vertex>
  ${lightCoat}
  ${brushShader}
  attribute vec3 tint;
  attribute float part;
  attribute float finish;
  attribute vec3 comb;
  uniform float floorZ, aperture;
  uniform vec4 gaze;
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
    if(finish==2.&&comb.z<-.5){
      vec2 aim=vec2(gaze.x-sign(position.y)*gaze.y,gaze.z);
      nap.xy=(vec2(comb.x,comb.y*aperture)-aim)/(gaze.w*1.12);
    }

    c=tint;
    if(part==selected)c=mix(c,vec3(.14,.80,.99),.65);
    if(part==highlight)c=mix(tint,vec3(1.,.51,.10),.77);
    if(finish==1.||finish>=4.){
      // Lighting varies slowly across the underlying coat. Evaluate it
      // once per vertex. Only the combed grain needs per-pixel sampling.
      if(brushCount>0&&part<=4.){
        vec3 flow=brushAt(position);
        flow-=normal*dot(flow,normal);
        // The grain's orientation weights are even powers. Shifting the
        // sampling point and the silk highlight retains the signed lay.
        coat.xyz-=.026*flow;
        nap=mix(comb,vec3(0.),min(1.,length(flow)))+145.*flow;
        c*=1.+dot(normalMatrix*mat3(skin)*flow,vec3(-.10,.13,.025));
      }
      vec3 T=normalize(normalMatrix*mat3(skin)*nap+vec3(.001));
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
  const n=256,data=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=((i+.5)*2/n-1)*1.12,y=((j+.5)*2/n-1)*1.12;
    const r=Math.hypot(x,y),angle=Math.atan2(y,x);
    const band=smooth((r-.61)/.13)*(1-smooth((r-.83)/.18));
    const thread=Math.sin(angle*41+.6*Math.sin(angle*23));
    const fibre=Math.sin(angle*139+r*7+thread)+.72*Math.sin(53*angle-r*16)+.56*thread;
    const blue=band*(.535-.433*y)*(.895+.113*fibre);
    const ring=1-smooth((Math.abs(Math.hypot(x+.02,y+.07)-.94)-.012)/.05);
    const spot=Math.hypot(x+32/82,y-34/82);
    const spark=Math.hypot(x-52/82,y+34/82);
    const window=ring*smooth((y-.3*x-.29)/.69);
    const haze=window+.88*(1-smooth((spot-.15)/.29))+.6*(1-smooth(spark/.15));
    const glint=1-Math.min(smooth((spot-.234)/.045),smooth((spark-.036)/.038));
    const light=smooth((r-.60)/.078),shade=smooth((y+.22)/1.21);
    const red=3+light*5+19*blue+39*haze+12*shade;
    const green=7+light*13+105*blue+55*haze+19*shade;
    const violet=25+light*23+201*blue+91*haze+39*shade;
    const k=4*(j*n+i);
    data[k]=Math.round(Math.min(255,red+(255-red)*glint));
    data[k+1]=Math.round(Math.min(255,green+(253-green)*glint));
    data[k+2]=Math.round(Math.min(255,violet+(255-violet)*glint));
    data[k+3]=Math.round(255*(1-smooth((r-.98)/.037)));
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
  #ifdef SOFTWARE
    vec2 front(vec3 v){return v.yz+vec2(.36,-.31)*v.x;}
    vec2 flank(vec3 v){return v.xz-vec2(.18,.08)*v.zy;}
  #else
    vec2 front(vec3 v){return v.yz+vec2(.24,-.29)*v.x;}
    vec2 flank(vec3 v){return v.xz+vec2(.38,.25)*v.y;}
  #endif
  float brush(vec2 p,vec2 dir,vec2 dx,vec2 dy){
    vec2 uv=2.38*p;
    vec4 w=vec4(dir,.7071*(dir.x+dir.y),.7071*(dir.x-dir.y));
    w*=w;w*=w;w*=w;
    return dot(textureGrad(grain,uv,2.38*dx,2.38*dy)-.5,w)/(dot(w,vec4(1.))+.00001);
  }
  void main(){
    if(compact){
      vec3 color=c;
      // Compute gradients before branching on material. Implicit
      // derivatives inside a divergent branch can select different mip
      // levels at a silhouette when the very same frame is replayed.
      vec3 p=coat.xyz;
      vec2 a=front(p),b=flank(p);
      vec2 ax=dFdx(a),ay=dFdy(a),bx=dFdx(b),by=dFdy(b);
      vec2 nx=dFdx(nap.xy),ny=dFdy(nap.xy);
      if(coat.w<1.5||coat.w>3.5){
        // Bound the direction before taking eighth powers on mobile.
        // Fade to the base colour where the comb has near-zero length.
        vec3 D=nap*inversesqrt(max(30.,dot(nap,nap)));
        #ifdef SOFTWARE
          // Keep the single texture fetch on software WebGL. At the
          // flanks the front projection sees the fur edge-on. Comb
          // down and slightly back in the XZ plane there instead.
          float fibres=coat.w<1.5&&abs(p.x)<abs(p.y)*.86 ?
            brush(b,flank(D),bx,by):brush(a,front(D),ax,ay);
          color*=1.+.179*fibres;
        #else
          vec2 curl=.0045*(textureGrad(grain,(a+b)*.12,(ax+bx)*.12,(ay+by)*.12).xy-.5);
          float fibres=brush(a+curl,front(D),ax,ay)+brush(b+curl.yx,flank(D),bx,by);
          color*=1.+.139*fibres;
        #endif
      }else if(nap.z>.5){
        // A short, arched nap softens the transition from brow to fur.
        vec2 scale=vec2(.132,.076);
        float grainy=textureGrad(grain,nap.xy*scale,nx*scale,ny*scale).r-.5;
        float edge=smoothstep(.62,1.08,abs(nap.y)+.14*grainy);
        color=mix(color*(1.+.45*grainy),vec3(.243,.424,.717),.87*edge);
      }else if(nap.z<-.5){
        vec4 gem=textureGrad(iris,nap.xy*.5+.5,nx*.5,ny*.5);
        float radius=-nap.z-1.;
        float shade=1.-.24*smoothstep(.82,1.,radius);
        color=mix(color,gem.rgb*shade,gem.a*(1.-smoothstep(.998,1.014,radius)));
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
    brushCount:{value:0},brushBounds:{value:new Float32Array(4)},
    centres:{value:new Float32Array(4*brushLimit)},flows:{value:new Float32Array(4*brushLimit)},
    compact:{value:false},grain:{value:grain()},iris:{value:iris()},
    gaze:{value:new THREE.Vector4()},aperture:{value:1}};
  const defines=software?{SOFTWARE:1}:{};
  const material=new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms,defines});
  material.defaultAttributeValues.comb=[0,0,0];
  return material;
}
