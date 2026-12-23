"""Orthographic plush mitten rig. Render the moving digits into an atlas.
This tool generates the original art from geometry, without external assets.
Requires NumPy, SciPy and Pillow. Run from the repository root.
"""
import numpy as np
from scipy import ndimage as nd
from PIL import Image

S=3
H,W=112*S,128*S
Y,X=np.mgrid[-56:56:1/S,-80:48:1/S].astype(np.float32)
Y=Y[:H,:W]
X=X[:H,:W]
def sat(x):return np.clip(x,0,1)
def mix(a,b,t):return a+(b-a)*t
def blur(a,r):return nd.gaussian_filter(a,r*S)
def noise(r,seed):
    a=blur(np.random.default_rng(seed).standard_normal(X.shape,dtype=np.float32),r)
    return a/a.std()
def rgb(*channels):return np.stack(channels,-1)
def v(x):return x[:,:,None]
def color(*c):return np.array(c,dtype=np.float32)
def smax(a,b,r):
    return np.maximum(a,b)+np.maximum(r-np.abs(a-b),0)**2/(4*r)
def ellipse(x,y,z,rx,ry,rz,a=0):
    u=X-x; w=Y-y
    dx=u*np.cos(a)+w*np.sin(a)
    dy=w*np.cos(a)-u*np.sin(a)
    d=1-(dx/rx)**2-(dy/ry)**2
    return z+rz*np.sqrt(np.maximum(0,d))+np.minimum(0,d)*100
def shade(height,base,fluff=1):
    out=height < -1
    edge=nd.distance_transform_edt(~out)/S-nd.distance_transform_edt(out)/S
    strength=1.14 if fluff else .15
    a=sat(.5+(edge+strength*(noise(.23,71)*.54+noise(.65,83)*.3))*1.6)
    filled=np.maximum(height,0)
    z=blur(filled,.34)
    # Light from the window and a soft amber bounce from the floor.
    ny,nx=np.gradient(-z,1/S)
    nz=1/np.sqrt(1+nx*nx+ny*ny)
    nx*=nz;ny*=nz
    key=-nx*.44-ny*.73+nz*.54
    broad=sat((key+.36)/1.36)
    rim=(1-nz)**2
    intensity=.66+broad*.41+.14*rim
    occlusion=np.zeros_like(z)
    for r in (1,2.4,6,11):
        occlusion+=sat((blur(filled,r)-filled)/r)*.22
    intensity*=1-occlusion
    bounced=(1-broad)*sat(ny+.5)
    col=base*v(intensity)+rgb(bounced*17,bounced*2,-bounced*4)
    col+=v(rim)*color(16,12,5)
    col+=v((.62*noise(.17,232)+.38*noise(.48,14)+.13*noise(1.6,88))*(10 if fluff else 6))
    col+=v((1-sat(edge/2))*24)
    return np.concatenate((np.clip(col,0,255),v(a*255)),axis=2).astype('uint8')

# Five phalange groups under a single woollen skin. Each tuple locates a
# padded tip in the wrist frame. Oppose the thumb when the paw is cupped.
T=[[-55,-14,2,12],[-32,-1,1,13],[-27,11,0,12],[-19,20,-1,10],[-13,26,10,12]]
C=[[-44,-15,-1,12],[-54,-3,1,12],[-52,11,0,12],[-41,22,-1,11],[-9,31,5,12]]
G=[[-40,-19,-3,12],[-51,-10,-1,13],[-50,6,1,13],[-40,18,1,12],[-25,-26,11,12]]
L=[[-44,-26,-4,12],[-57,-15,0,13],[-56,1,1,13],[-45,14,2,12],[-18,-28,11,12]]
def mitten(tips):
    base=ellipse(-6,0,0,35,28,21)
    palm=smax(base,ellipse(16,0,0,26,20,16),7)
    fingers=np.full_like(X,-300)
    for i,(x,y,z,r) in enumerate(tips[:4]):
        bx=-14;by=-15+i*10
        a=np.arctan2(y-by,x-bx)
        length=np.hypot(x-bx,y-by)
        part=ellipse((x+bx)/2,(y+by)/2,z,length/2+r,r,r+2,a)
        tip=ellipse(x,y,z,r,r,r+1)
        fingers=smax(fingers,smax(part,tip,3),3.7)
    height=smax(palm,fingers,7)
    x,y,z,r=tips[4]
    # The thumb flexes behind the palm on the turn.
    a=np.arctan2(y,x-11)
    span=np.hypot(x-11,y)
    thumb=ellipse((x+11)/2,.5*y,z,span/2+r,r+1,r,a)
    thumb=smax(thumb,ellipse(x,y,z,r,r,r),4)
    height=smax(height,thumb,2)
    base=color(255,240,217)
    # Dimensional heart appliqué, edged with running stitch.
    u=(Y-.6)/13
    w=(X+9)/12
    d=(1-np.hypot(u,w+.68*np.sqrt(np.abs(u)+.016)-.28))*12
    base=base-v(np.exp(-((d+1.1)/2)**2))*color(38,63,69)
    base=mix(base,color(222,83,56),v(sat(d+.44)))
    dtheta=np.arctan2(u,w)
    seam=np.exp(-((d-2)/.48)**2)*sat(.4+np.sin(dtheta*15)*2.1)*sat(d)
    base+=v(seam)*color(24,118,107)
    height+=sat(d/2.5)*1.3+np.sqrt(sat(d/11))*1.9+seam*.33
    return shade(height,base)
def cuff():
    # Wool ribs around a rolled tubular cuff with gold piping.
    u=X+15
    phi=np.arcsin(np.clip(Y/28,-1,1))
    w=u+2.4*np.cos(phi)
    edge=15-np.abs(w)
    seam=np.minimum(1,np.maximum(.0,edge/5))
    ribangle=phi*28+.10*np.sin(u)
    rib=(.5+.5*np.cos(ribangle))**.45
    r=26.5+1.25*rib - 4.8*(1-seam)**2
    h=r*r-Y*Y
    z=np.sqrt(np.maximum(h,0))+1.6*rib+1.25*np.cos(w*.2)
    z-=np.maximum(0,-h)*.12+np.maximum(0,-edge)*120
    z+=1.3*np.exp(-((edge-2.)/1.3)**2)
    base=color(44,119,105)+v(rib)*color(19,31,26)
    stripe=sat(1.5-np.abs(w-7.9)*.86)+sat(1-np.abs(w-3.9))
    base=mix(base,color(246,184,99),v(stripe))
    base*=v(.78+.22*seam)
    return shade(z,base,0)

def main(path):
    atlas=Image.new('RGBA',(4*W,4*H))
    poses=[np.array(T)]
    for a,b,n in [(T,C,5),(T,G,5),(G,L,4)]:
        poses.extend(mix(np.array(a),np.array(b),i/n) for i in range(1,n+1))
    for i in range(16):
        data=mitten(poses[i]) if i<15 else cuff()
        atlas.paste(Image.fromarray(data),(i%4*W,i//4*H))
    atlas.save(path,'WEBP',quality=91,method=5)
if __name__=='__main__':main('web/mujoco/mitten.webp')
