// A repeatable distribution of fine, swept locks. Each batched ribbon
// carries several tapered fibres. All roots live in the coat's bind space.
import {DataTexture,DoubleSide,BufferGeometry,BufferAttribute,LinearFilter,LinearMipmapLinearFilter,RGFormat,
  ShaderMaterial,SkinnedMesh,Vector3,Sphere} from './vendor/three.module.min.js';
import {brushShader} from './companion-brush.js';

function sequence(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
}

// Both renderers use a power-of-two tile with wraparound at the edges.
export function grainTile(n){
  // Pre-filter along four directions. Blending the four channels in
  // the tangent frame avoids a texture loop for every fragment.
  const raw=new Float32Array(n*n),data=new Uint8Array(n*n*4);
  const random=sequence(23);
  for(let i=0;i<raw.length;i++)raw[i]=random()-.5;
  const axes=[[1,0],[0,1],[1,1],[1,-1]];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    for(let d=0;d<4;d++){
      const [u,v]=axes[d];
      const width=d<2?11:8;
      let sum=0;
      for(let j=1-width;j<width;j++)sum+=raw[((x+j*u)&(n-1))+n*((y+j*v)&(n-1))]*(1-Math.abs(j)/width);
      data[4*(y*n+x)+d]=Math.round(127.5+127*Math.tanh(sum*.95));
    }
  }
  return data;
}

// A small atlas of irregular, translucent wisps. Red is coverage, green
// is premultiplied brightness. Leave a gutter for the lower mip levels.
function fibres(){
  const random=sequence(7283),w=128,h=192,n=8;
  const data=new Uint8Array(w*h*n*2);
  for(let patch=0;patch<n;patch++)for(let hair=0;hair<34;hair++){
    const start=.16+.68*random(),end=.5+(start-.5)*.69+.17*(random()-.5);
    const bend=(random()-.5)*.144,life=.59+.41*random();
    const phase=random()*Math.PI*2,width=.61+random()*.97,light=.15+.85*random();
    for(let j=0;j<h*life;j++){
      const t=j/(h*life);
      const u=start+(end-start)*t+4*bend*t*(1-t)+(.009+.011*t)*Math.sin(phase+t*7.8);
      const x=u*w,r=width*(1-.72*t*t);
      const strength=Math.min(1,t*6,(1-t)*3.2)*(.61+.39*light);
      for(let i=Math.floor(x-r);i<=x+r+1;i++){
        if(i<1||i>=w-1)continue;
        const alpha=Math.max(0,Math.min(1,r+.48-Math.abs(x-i)))*strength;
        const k=2*(j*w*n+patch*w+i);
        data[k]=Math.round(data[k]*(1-alpha)+255*alpha);
        data[k+1]=Math.round(data[k+1]*(1-alpha)+255*alpha*light);
      }
    }
  }
  const map=new DataTexture(data,w*n,h,RGFormat);
  map.magFilter=LinearFilter;
  map.minFilter=LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

const vec=()=>new Vector3();
// The same deterministic distribution feeds WebGL and the software
// renderer. The latter can interpolate the already projected triangle.
export function groom(source,simple,visit,software=false){
  const {position,normal,comb,part,finish}=source.attributes;
  const index=source.index.array,random=sequence(3571);
  const a=vec(),b=vec(),c=vec(),d=vec(),p=vec(),flow=vec(),n=vec();
  const density=software?(simple?203:518):(simple?295:835);
  for(let i=0;i<index.length;i+=3){
    const j=index[i],k=index[i+1],l=index[i+2];
    const material=finish.getX(j);
    if(material!==1&&material<4)continue;
    a.fromBufferAttribute(position,j);
    b.fromBufferAttribute(position,k).sub(a);
    c.fromBufferAttribute(position,l).sub(a);
    const area=d.crossVectors(b,c).length()*.5;
    const limb=part.getX(j);
    // Keep the legs light under the hem. A sleeve can stretch to
    // twice its resting length during a return, exposing the elbow.
    const crest=material===6&&a.z>.255;
    const paw=limb===13||limb===16;
    const volume=crest?3.7:material===6?(simple?1.82:1.39):material>=4?2.45:paw?3.46:limb>10?2.55:limb>4?.68:1;
    const count=Math.floor(random()+area*density*volume);
    for(let h=0;h<count;h++){
      const u=Math.sqrt(random()),v=u*random(),x=1-u,y=u-v,z=v;
      const interpolate=(dest,attr)=>dest.fromBufferAttribute(attr,j).multiplyScalar(x)
        .addScaledVector(d.fromBufferAttribute(attr,k),y).addScaledVector(d.fromBufferAttribute(attr,l),z);
      interpolate(flow,comb);
      const length=flow.length()*.001;
      if(length<.018)continue;
      interpolate(n,normal).normalize();
      flow.projectOnPlane(n);
      if(flow.lengthSq()<2)continue;
      flow.normalize();
      // Different patches have slightly different curl and lift. Roots on
      // the face remain short and leave the lids and the smile uncovered.
      const id=part.getX(j);
      interpolate(p,position);
      let trim=1;
      if(id===2&&material===1&&p.x>.125){
        const y=Math.abs(p.y);
        const eye=Math.hypot(y-.151,p.z-.146)-.136;
        const lip=Math.hypot(p.y,p.z+.035)-.093;
        const brow=Math.hypot(.67*(y-.15),p.z-.311)-.06;
        const spots=Math.hypot(y-.309,p.z-.018)-.066;
        trim=Math.min(1,Math.min(eye,lip,brow,spots)/.062);
      }
      if(material===6&&p.x>.19&&p.z>.255)trim=.72;
      if(trim<.15)continue;
      const size=Math.min(.151,length)*(.56+.76*random())*trim;
      flow.addScaledVector(d.crossVectors(n,flow),.46*(random()-.5)).normalize();
      const depth=.12+random()*.254;
      const width=(simple?.76:.59)*(software?1.14:1)*Math.min(.113,size+.008)*(.74+.62*random());
      visit({j,k,l,x,y,z,n,flow,size,width,depth,material,id,p,patch:Math.floor(random()*8),curl:random()-.5});
    }
  }
}

function locks(source,simple,software){
  const g=new BufferGeometry(),steps=software?1:2;
  const coords=[],indices=[];
  for(let i=0;i<=steps;i++){
    coords.push(-1,i/steps,0,1,i/steps,0);
    const k=2*i;
    if(i)indices.push(k-2,k-1,k,k,k-1,k+1);
  }

  const roots=[],normals=[],tints=[],strokes=[],params=[],bones=[],weights=[],moving=[];
  const {position,tint,skinIndex,skinWeight}=source.attributes,d=vec(),p=vec();
  groom(source,simple,({j,k,l,x,y,z,n,flow,size,width,depth,material,id,p,patch,curl})=>{
    if(material===4||material===5)moving.push([roots.length/3,j,k,l,x,y,z]);
    roots.push(p.x,p.y,p.z);
    normals.push(n.x,n.y,n.z);
    p.fromBufferAttribute(tint,j).multiplyScalar(x)
      .addScaledVector(d.fromBufferAttribute(tint,k),y).addScaledVector(d.fromBufferAttribute(tint,l),z);
    tints.push(p.x,p.y,p.z,id);
    strokes.push(flow.x*size,flow.y*size,flow.z*size,width);
    params.push(patch,depth,curl);
    // The surface has two neighbouring weights at most. Use the same
    // joint pair, taking into account the next ring at a band boundary.
    const vertex=x>y&&x>z?j:y>z?k:l;
    const ia=skinIndex.getX(vertex),ib=skinIndex.getY(vertex);
    const influence=q=>skinIndex.getX(q)===ia?skinWeight.getX(q):skinIndex.getY(q)===ia?skinWeight.getY(q):0;
    const t=x*influence(j)+y*influence(k)+z*influence(l);
    bones.push(ia,ib,0,0);
    // Weights sum to one even after rounding to unsigned shorts.
    const fraction=Math.round(t*65535);
    weights.push(fraction,65535-fraction,0,0);
  },software);
  const copies=coords.length/3,locks=roots.length/3;
  // The only ribbon coordinates are +1, -1, 0, and the midpoint.
  // Doubled, these fit exactly in a signed byte even on the curved strip.
  const strip=coords.map(v=>v*2);
  const vertices=new Int8Array(locks*coords.length);
  const triangles=new (copies*locks>=65536?Uint32Array:Uint16Array)(locks*indices.length);
  for(let i=0;i<locks;i++){
    vertices.set(strip,i*coords.length);
    for(let k=0;k<indices.length;k++)triangles[i*indices.length+k]=i*copies+indices[k];
  }
  g.setAttribute('position',new BufferAttribute(vertices,3));
  g.setIndex(new BufferAttribute(triangles,1));
  for(const [name,list,width] of [['root',roots,3],['coatNormal',normals,3],['tint',tints,4],
    ['stroke',strokes,4],['variation',params,3],['skinIndex',bones,4],['skinWeight',weights,4]]){
    const Type=name==='skinIndex'?Uint8Array:name==='skinWeight'?Uint16Array:Float32Array;
    const data=new Type(copies*list.length);
    for(let i=0;i<list.length;i+=width)for(let k=0;k<copies;k++)
      for(let j=0;j<width;j++)data[i*copies+k*width+j]=list[i+j];
    g.setAttribute(name,new BufferAttribute(data,width,name==='skinWeight'));
  }
  g.userData.count=locks;
  // The antennae bend in their local space. Only those few roots need
  // refreshing. Their placement is independent of the last rendered pose.
  const root=g.attributes.root;
  g.userData.bend=()=>{
    if(!moving.length)return;
    for(const [i,j,k,l,x,y,z] of moving){
      p.fromBufferAttribute(position,j).multiplyScalar(x)
        .addScaledVector(d.fromBufferAttribute(position,k),y)
        .addScaledVector(d.fromBufferAttribute(position,l),z);
      for(let index=i*copies;index<(i+1)*copies;index++)root.setXYZ(index,p.x,p.y,p.z);
    }
    const start=moving[0][0]*3*copies;
    root.clearUpdateRanges();
    root.addUpdateRange(start,root.array.length-start);
    root.needsUpdate=true;
  };
  return g;
}

export const lightCoat=`
  vec3 fluff(vec3 c,vec3 N,vec3 V,vec3 T,float h){
    vec3 L=normalize(vec3(-.57,.79,.64));
    float face=clamp(dot(N,V),0.,1.);
    float key=smoothstep(-.62,.92,dot(N,L));
    float sky=smoothstep(-1.,1.,N.y);
    float rim=(1.-face)*(1.-face)*(1.-.53*face);
    float back=smoothstep(-.09,.86,dot(N,normalize(vec3(-.84,.51,-.24))));
    float silk=1.-abs(dot(T,normalize(V+L)));
    vec3 ambient=mix(vec3(.43,.50,.66),vec3(.68,.75,.93),sky);
    vec3 light=mix(ambient,vec3(1.014,1.012,1.),key);
    float snow=smoothstep(.57,.98,c.r);
    light+=snow*vec3(.094,.018,-.076)*(1.-key);
    vec3 base=c*light+vec3(.038,.044,.058)*silk*silk*(.3+.7*key);
    vec3 edge=mix(vec3(.60,.71,1.),vec3(1.,.84,.68),back);
    base+=smoothstep(.15,.55,c.r-c.b)*vec3(.21,.156,.06)*(1.-key);
    base+=edge*(.127*rim+.18*back*rim+.032*back*back);
    base*=mix(vec3(.40,.41,.50),vec3(1.),smoothstep(-.015,.115,h));
    return base;
  }
`;

const vertexShader=`
  ${brushShader}
  uniform mat4 joints[17];
  attribute vec3 root, coatNormal;
  attribute vec4 stroke, tint;
  attribute vec3 variation;
  uniform float floorZ, selected, highlight;
  varying vec2 uvHair;
  varying vec4 shade;
  ${lightCoat}
  void main(){
    mat4 skin=skinWeight.x*joints[int(skinIndex.x)]+skinWeight.y*joints[int(skinIndex.y)];
    vec3 N=normalize(normalMatrix*(mat3(skin)*coatNormal));
    vec3 T=normalMatrix*(mat3(skin)*stroke.xyz);
    float t=position.y*.5,w=position.x*.5;
    float len=length(T);
    vec4 world=skin*vec4(root,1.);
    vec4 p=modelViewMatrix*world;
    vec3 V=normalize(-p.xyz);
    if(dot(N,V)<-.44){
      gl_Position=vec4(-2.,-2.,-2.,1.);
      return;
    }
    vec3 side=normalize(cross(V,T+N*len*variation.y));
    float rootHeight=world.z-floorZ;
    vec3 hue=tint.xyz;
    if(tint.w==selected)hue=mix(hue,vec3(.14,.80,.99),.65);
    if(tint.w==highlight)hue=mix(hue,vec3(1.,.51,.10),.77);
    vec3 color=fluff(hue,N,V,normalize(T),rootHeight);
    float edge=1.-smoothstep(.0,.64,dot(N,V));
    shade=vec4(color*(1.+variation.z*.178+.108*t),(.58+.34*edge)*smoothstep(-.44,.0,dot(N,V)));
    float spread=stroke.w*(.478-.105*t)*(.79+.21*edge);
    float rise=len*(variation.y*t+.16*t*(1.-t))-.002;
    vec3 offset=T*t+N*rise+side*(spread*w+len*variation.z*.53*t*(1.-t));
    // Keep both corners of the root strip fixed. Bend only its free
    // length, tangent to the moving surface, with a little compression.
    if(brushCount>0&&tint.w<=4.&&t>0.){
      vec3 flow=normalMatrix*mat3(skin)*brushAt(root);
      flow-=dot(flow,N)*N;
      float weight=min(1.,length(flow));
      offset+=t*t*(2.-t)*(flow*len*1.14-weight*(.88*T+.36*N*rise));
      shade.rgb*=1.+dot(flow,vec3(-.092,.11,.025));
    }
    float z=rootHeight+dot(offset,viewMatrix[2].xyz);
    p.xyz+=offset-min(0.,z)*viewMatrix[2].xyz;
    uvHair=vec2((variation.x+.5+.499*w)*.125,t);
    gl_Position=projectionMatrix*p;
  }
`;
const fragmentShader=`
  uniform sampler2D fibres;
  varying vec2 uvHair;
  varying vec4 shade;
  void main(){
    vec2 sampleHair=texture2D(fibres,uvHair).rg;
    float value=sampleHair.g/max(.001,sampleHair.r)-.53;
    gl_FragColor=vec4(shade.rgb*(.987+.327*value),shade.a*sampleHair.r);
  }
`;

export function furLayer(mesh){
  // The coat has 16 joints and no extra hinge bones. Reuse those
  // matrices directly, avoiding eight texture fetches per ribbon vertex.
  const joints=mesh.skeleton.bones.slice(0,17).map(b=>b.matrix);
  const uniforms={...mesh.material.uniforms,joints:{value:joints},fibres:{value:fibres()}};
  const material=new ShaderMaterial({vertexShader,fragmentShader,uniforms,side:DoubleSide,
    transparent:true,depthWrite:false,forceSinglePass:true});
  const fur=new SkinnedMesh(undefined,material);
  fur.bind(mesh.skeleton,mesh.bindMatrix);
  fur.frustumCulled=false;
  // The position attribute stores ribbon coordinates. Use the actual
  // coat centre for transparency sorting rather than skinning the strip.
  fur.boundingSphere=new Sphere(new Vector3(),1.4);
  mesh.add(fur);
  const cached=new WeakMap();
  return (simple,center)=>{
    fur.visible=!!mesh.geometry.attributes.comb;
    if(!fur.visible)return;
    if(center)fur.boundingSphere.center.copy(center);
    if(!cached.has(mesh.geometry))cached.set(mesh.geometry,locks(mesh.geometry,simple,mesh.material.defines.SOFTWARE));
    fur.geometry=cached.get(mesh.geometry);
    return fur.geometry.userData.bend;
  };
}
