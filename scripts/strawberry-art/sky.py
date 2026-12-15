import numpy as np,cv2
rng=np.random.default_rng(4)
def tex(n=2048,beta=1.85,seed=1,ridg=False):
    r=np.random.default_rng(seed); f=np.fft.fftfreq(n)[:,None]**2+np.fft.rfftfreq(n)[None]**2; f=np.sqrt(f); f[0,0]=1
    z=np.fft.irfft2(np.fft.rfft2(r.normal(0,1,(n,n)))*(f**-beta)*(f>1.5/n),(n,n)); z/=z.std(); return z.astype('f4')
def samp(T,u,v): n=T.shape[0]; return cv2.remap(T,(u*n%n).astype('f4'),(v*n%n).astype('f4'),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def day(W=2880,H=1440):
    T=[tex(2048,1.75,i) for i in(3,9)]; Tl=tex(1024,2.3,21)
    X=(np.arange(W)/W-.5)[None].repeat(H,0).astype('f4')*1.9; Y=np.linspace(1.05,0.0,H)[:,None].repeat(W,1).astype('f4')   # height over the horizon
    e=Y+.075; u=X/(e+.10); v=1/(e+.10)
    def dens(du=0,dv=0):
        U=u*.105+du; V=v*.135+dv
        w=samp(Tl,U*1.1,V*1.1)*.030
        f=samp(T[0],U*1.35+.13+w,V*1.35+.4)*.62+samp(T[1],U*3.4+w*2,V*3.4)*.30+samp(T[1],U*9.,V*9.+.3)*.15
        cov=samp(Tl,U*.5+.61,V*.5+.27)*.55
        # open sky in the middle, clouds gather at upper left and right, as calm streaks near the horizon
        mask=-.36+.50*np.exp(-(((X+.52)/.40)**2+((Y-.62)/.34)**2))+.42*np.exp(-(((X-.72)/.42)**2+((Y-.40)/.26)**2))-.30*np.exp(-((X-.10)/.26)**2)
        return f*1.15+cov*.8+mask*2.1-.10
    d=dens(); a=sm(0,.95,d)*sm(0,.05,Y); thick=sm(.1,1.7,d)
    s=dens(.0040,.0034); s2=dens(.011,.009); lit=np.clip(.55+.75*(d-s)+.42*(d-s2),0,1)
    lit=cv2.GaussianBlur(lit,(0,0),1.2)
    edge=1-thick
    hi=np.array([1.0,.80,.73]);mid=np.array([.975,.56,.62]);lo=np.array([.66,.46,.62])
    L=np.clip(lit*.72+edge*.30,0,1)[...,None]
    col=np.where(L>.5,mid+(hi-mid)*((L-.5)*2),lo+(mid-lo)*(L*2))
    warm=np.exp(-((X-.95)/.9)**2-((Y-.05)/.45)**2)[...,None]; col=col+(np.array([1.0,.86,.70])-col)*warm*.5
    far=np.exp(-Y/.10)[...,None]; col=col+(np.array([.985,.79,.74])-col)*far*.55
    al=np.clip(a*.94*(1-.35*far[...,0]),0,1)
    return np.dstack([col[...,::-1],al]).astype('f4')
def night(W=1920,H=1200):
    T=tex(2048,1.55,5);T2=tex(2048,1.35,8);Tl=tex(1024,2.2,13)
    X=((np.arange(W)+.5)/W)[None].repeat(H,0).astype('f4'); Y=((np.arange(H)+.5)/H)[:,None].repeat(W,1).astype('f4')  # y down, 1 = horizon
    # the band runs from the upper left down to the horizon at the right
    ax,ay=.04,-.12; bx,by=.80,1.0; L=np.hypot((bx-ax)*1.6,by-ay); tx,ty=(bx-ax)*1.6/L,(by-ay)/L
    px=(X-ax)*1.6;py=Y-ay; s=px*tx+py*ty; c=-px*ty+py*tx; 
    c=c+samp(Tl,X*.5,Y*.4)*.030
    u,v=X*.80,Y*.50
    n=samp(T,u,v); n2=samp(T2,u*2.1,v*2.1); fine=samp(T2,u*5,v*5)
    wd=.13+.10*s; band=np.exp(-(c/wd)**2); core=np.exp(-(c/(wd*.46))**2)
    cloud=np.clip(.62+.26*n+.17*n2+.07*fine,0,2)
    lane=sm(-.15,1.0,samp(T,u*1.15+.37,v*1.15+.2)*.75+samp(T2,u*3+.1,v*3)*.28+.55-np.abs(c+.012)/(wd*.55))
    glow=band*cloud*(1-.80*lane*core)
    g2=core*np.clip(cloud,0,2)**1.8*(1-.85*lane)*sm(.05,.75,s)
    blue=np.array([.20,.40,.95]);whit=np.array([.82,.84,1.0]);warm=np.array([1.0,.74,.70]);mag=np.array([.62,.34,.72])
    t=sm(.35,1.05,s)[...,None]
    col=glow[...,None]*(blue*(1-t)*.42+(blue*.42+mag*.28)*t*.62)+g2[...,None]*(whit*(1-t*.55)+warm*t*.55)*.42
    for(sx,sy,r,k)in((.475,.36,.055,.55),(.565,.45,.07,.42),(.655,.56,.06,.34),(.30,.16,.05,.22)):
        q=np.exp(-((X-sx)**2*2.56+(Y-sy)**2)/r**2)*np.clip(cloud,0,2)**1.6; col+=q[...,None]*(np.array([.45,.66,1.0])*(1-.4*t)+whit*.2)*k*.55
    # warm light low over the field
    h=np.exp(-((1-Y)/.22)**1.15); col+=h[...,None]*(np.array([.50,.40,.40])*(.50+.45*np.exp(-((X-.80)/.40)**2)[...,None]))*.62
    h2=np.exp(-((1-Y)/.48)**2); col+=h2[...,None]*np.array([.16,.10,.24])*.45
    col=1-np.exp(-col*1.25); col*= (sm(0,.02,1.001-Y)*.0+1)[...,None]
    col+=rng.normal(0,.0035,col.shape)
    col=np.clip(col,0,1)
    base=np.array([.006,.012,.038])*(1-Y[...,None])+np.array([.05,.045,.12])*Y[...,None]
    out=1-(1-base)*(1-col)
    return (out[...,::-1]).astype('f4')
if __name__=='__main__':
    d=day(); np.save('day.npy',d); n=night(); np.save('night.npy',n)
    H,W=d.shape[:2]; yy=np.linspace(0,1,H)[:,None,None]
    stops=[(0,(.40,.56,.79)),(.18,(.49,.63,.83)),(.36,(.60,.70,.86)),(.54,(.73,.76,.87)),(.70,(.86,.80,.85)),(.85,(.95,.83,.82)),(1,(.99,.86,.79))]
    g=np.dstack([np.interp(yy[:,0,0],[s[0] for s in stops],[s[1][k] for s in stops]) for k in(2,1,0)]).transpose(1,0,2)
    v=d[...,:3]*d[...,3:]+g*(1-d[...,3:]); cv2.imwrite('sd.png',cv2.resize((np.clip(v,0,1)*255).astype('u1'),(1440,720),interpolation=cv2.INTER_AREA)); cv2.imwrite('sn.png',cv2.resize((np.clip(n,0,1)*255).astype('u1'),(1440,900),interpolation=cv2.INTER_AREA))
