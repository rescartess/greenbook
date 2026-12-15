import numpy as np,cv2,os
from fg import grade
o='../../public/strawberry/'; os.makedirs(o,exist_ok=True)
def finish(g,n):
    """Grade, even out the brightness from row to row (no seams), then haze towards the horizon: far = pale."""
    c=g[...,:3];l=c.mean(2,keepdims=True); h=c.shape[0]; y=np.linspace(0,1,h)[:,None,None]
    c=l+(c-l)*(1.02 if n else 1.05)
    i0=int(h*.15); m=np.median(c[i0:].mean(2),1); M=cv2.GaussianBlur(np.pad(m,400,mode='reflect')[:,None].astype('f4'),(0,0),90)[400:-400,0]
    k=np.ones(h); k[i0:]=M/np.maximum(m,.02); k=np.clip(k,.6,1.6); c=c*k[:,None,None]
    z=np.clip((y-.135)/.75,0,1); haze=np.exp(-z*4.2)
    if n: far=np.array([.44,.28,.46]); c=c*(.80-.34*z); c=c*(1-.50*haze)+far*.50*haze
    else: far=np.array([.86,.76,.93]); c=c*(1.07-.05*z)+np.array([.035,.03,.04]); c=c*(1-.50*haze)+far*.50*haze
    return np.dstack([np.clip(c,0,1),g[...,3:]]).astype('f4')
for n,nm in((0,'day'),(1,'night')):
    g=finish(grade(n),n); m=(g*255+.5).astype('u1'); h,w=m.shape[:2]
    for W,q,s in((3840,72,'4k'),(1920,76,'2k')):
        r=m if W==w else cv2.resize(m,(W,round(h*W/w)),interpolation=cv2.INTER_AREA); cv2.imwrite(o+f'field-{nm}-{s}.webp',r,[cv2.IMWRITE_WEBP_QUALITY,q])
d=np.load('day.npy'); d=cv2.resize(d,(2400,1200),interpolation=cv2.INTER_AREA); a=np.round(d[...,3]*63)/63
cv2.imwrite(o+'clouds.webp',(np.dstack([np.clip(d[...,:3],0,1),a])*255+.5).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,78])
# The Milky Way: a calm sky (navy, plum, a little rose over the horizon), a soft narrow band of light, and in it
# thousands of tiny stars (more where it is brighter), so it looks far away and not like smoke.
W,H=2880,1800
n=np.clip(cv2.resize(np.load('night.npy').astype('f4'),(W,H),interpolation=cv2.INTER_CUBIC),0,1); L=n.mean(2)
soft=cv2.GaussianBlur(L,(0,0),26)*.62+cv2.GaussianBlur(L,(0,0),7)*.30+L*.08
ex=np.clip(soft-np.percentile(L,30,axis=1)[:,None],0,1)
yy,xx=np.mgrid[0:H,0:W].astype('f4'); u=xx/W; t=yy/H
d=(u-(.30+.50*t))/(.105+.045*t); ex=ex*np.exp(-np.abs(d)**2.4)*np.clip((.97-t)/.34,0,1)**.8; ex=ex/np.percentile(ex,99.7)
stops=np.array([0,.35,.62,.82,.94,1.]); rgb=np.array([[5,8,24],[13,14,42],[33,24,66],[70,42,92],[112,64,112],[132,78,118]])/255.
sky=np.stack([np.interp(np.linspace(0,1,H),stops,rgb[:,k]) for k in(2,1,0)],1)[:,None,:].astype('f4')
hue=np.array([.80,.62,.66])*(1-t[...,None]*.5)+np.array([.66,.52,.74])*(t[...,None]*.5)
v=1-(1-sky)*(1-np.clip(ex,0,1)[...,None]**1.25*hue*.50)
rng=np.random.default_rng(4); P=np.clip(ex*1.1,0,1)
N=420000; xs=rng.integers(1,W-1,N); ys=rng.integers(1,H-1,N); keep=rng.random(N)<P[ys,xs]*.9+.035; xs=xs[keep];ys=ys[keep]
br=rng.random(len(xs))**4*.95+.07; tint=np.stack([.92+.1*rng.random(len(xs)),np.full(len(xs),.92),.88+.14*rng.random(len(xs))],1)
st=np.zeros((H,W,3),'f4'); np.add.at(st,(ys,xs),(br[:,None]*tint).astype('f4')); st=cv2.GaussianBlur(st,(0,0),.75)*2.6
v=1-(1-v)*(1-np.clip(st*np.clip((1-t)/.35,.0,1)[...,None],0,1)); v+=rng.normal(0,.004,(H,W,1))
cv2.imwrite(o+'milky-way.webp',(np.clip(v,0,1)*255+.5).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,74])
for f in sorted(os.listdir(o)): print(f,os.path.getsize(o+f)//1024,'KB',cv2.imread(o+f,-1).shape)
