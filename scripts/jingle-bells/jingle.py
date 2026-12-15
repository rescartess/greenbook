"""Jingle Bells (J. L. Pierpont, 1857, public domain), a traditional orchestra arrangement of our own,
played with recorded instruments: Versilian Community Sample Library (VSCO 2 CE), CC0."""
import numpy as np, soundfile as sf, glob, os, re, pickle
from scipy.signal import resample_poly, fftconvolve, butter, sosfilt
SR=44100; ROOT='vsco-2-ce/'
rng=np.random.default_rng(1857)
NOTE={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def load(p):
    x,r=sf.read(p,always_2d=True); x=x.astype('f4')
    if x.shape[1]==1: x=np.repeat(x,2,1)
    if r!=SR: x=resample_poly(x,SR,r,axis=0).astype('f4')
    return x[:,:2]
def f0(x):
    m=x.mean(1); e=np.convolve(np.abs(m),np.ones(512)/512,'same'); s=int(np.argmax(e)); seg=m[s+int(.03*SR):s+int(.03*SR)+8192]
    if len(seg)<4096: seg=m[s:s+8192]
    seg=seg*np.hanning(len(seg)); n=1<<15; X=np.abs(np.fft.rfft(seg,n))**2; ac=np.fft.irfft(X)[:4000]; ac/=ac[0]+1e-9
    lo,hi=int(SR/2400),min(int(SR/27),len(ac)-2); 
    # first strong peak after the first dip
    d=np.where(ac[lo:hi]<.3)[0]; st=lo+(d[0] if len(d) else 0); c=ac[st:hi]; pk=c.max(); i=st
    for k in range(st+1,hi-1):
        if ac[k]>.86*pk and ac[k]>=ac[k-1] and ac[k]>=ac[k+1]: i=k;break
    a,b,c=ac[i-1],ac[i],ac[i+1]; return SR/(i+.5*(a-c)/(a-2*b+c+1e-12))
class Bank:
    def __init__(s,folder,pat=None,soft=False,layer=None,octv=None):
        s.n={}
        for p in sorted(glob.glob(ROOT+folder+'/*.wav')):
            b=os.path.basename(p)
            if pat and not re.search(pat,b): continue
            m=re.search(r'_([A-G]#?)(\d)(?:_|\.)',b); 
            if not m: continue
            v=re.search(r'_v(\d)',b); v=int(v.group(1)) if v else 1
            if layer and v not in layer: continue
            pc=(NOTE[m.group(1)[0]]+('#' in m.group(1)))%12; x=load(p); f=f0(x); md=69+12*np.log2(f/440)
            nom=12*(int(m.group(2))+1)+pc
            # the files count octaves in their own way: take the measured octave, the written note name
            if octv is None: cand=nom+12*round((md-nom)/12); 
            else: cand=nom+12*octv
            off=md-cand; 
            while off>6: off-=12
            while off<-6: off+=12
            cents=off if abs(off)<.45 else 0
            e=np.sqrt(np.convolve((x**2).mean(1),np.ones(220)/220,'same')); pk=e.max()
            on=int(np.argmax(e>pk*(.18 if not soft else .42))); on=max(0,on-(90 if not soft else 0))
            lv=np.sqrt((x[on:on+int(.25*SR)]**2).mean()); s.n.setdefault(cand,[]).append((v,x,on,cents,lv))
        s.keys=np.array(sorted(s.n)); s.rr=0
    def get(s,midi,vel):
        k=s.keys[np.argmin(np.abs(s.keys-midi)+ (s.keys>midi)*.1)]; L=s.n[k]; vs=sorted({l[0] for l in L}); v=vs[min(len(vs)-1,int(vel*len(vs)))]
        L=[l for l in L if l[0]==v]; s.rr+=1; return k,L[s.rr%len(L)]
def play(buf,t,bank,midi,dur,vel,pan=0.,gain=1.,rel=.10,att=0.,tight=.006,lead=0.):
    k,(v,x,on,cents,lv)=bank.get(midi,vel); rate=2**((midi-k-cents)/12)
    n=int((dur+rel)*SR); src=on+np.arange(n)*rate-(lead*SR*rate if lead else 0); src=np.clip(src,0,None); ok=src<len(x)-2; src=src[ok]; i=src.astype(int); fr=(src-i)[:,None]; y=x[i]*(1-fr)+x[i+1]*fr
    env=np.ones(len(y)); r=int(rel*SR); e0=int(dur*SR)
    if len(y)>e0: env[e0:]=np.cos(np.linspace(0,np.pi/2,max(1,n-e0)))[:len(y)-e0]**2
    a=int(max(att,.002)*SR); env[:a]*=np.linspace(0,1,a)[:len(env[:a])]
    g=gain*(.35+.65*vel)*.1/(lv+1e-5); g=min(g,40*gain); th=(pan+1)*np.pi/4; m=y*env[:,None]*g
    w=.55; mid=m.mean(1); L=(mid*(1-w)+m[:,0]*w)*np.cos(th)*1.35; R=(mid*(1-w)+m[:,1]*w)*np.sin(th)*1.35
    s=int((t+rng.normal(0,tight)-lead)*SR); s=max(0,s); e=min(len(buf),s+len(L)); buf[s:e,0]+=L[:e-s]; buf[s:e,1]+=R[:e-s]
def hit(buf,t,x,gain,pan=0.,cut=None):
    th=(pan+1)*np.pi/4; y=x if cut is None else x[:int(cut*SR)]*np.r_[np.ones(max(0,min(len(x),int(cut*SR))-2000)),np.linspace(1,0,min(2000,len(x),int(cut*SR)))][:,None]
    s=max(0,int(t*SR)); e=min(len(buf),s+len(y)); buf[s:e,0]+=y[:e-s,0]*gain*np.cos(th)*1.4; buf[s:e,1]+=y[:e-s,1]*gain*np.sin(th)*1.4
def trim(x): e=np.abs(x).max(1); on=max(0,int(np.argmax(e>.12*e.max()))-60); x=x[on:]; return x/np.abs(x).max()
if __name__=='__main__':
    B={}
    spec=dict(vsp=('Strings/Violin Section/Spic',{}),vpz=('Strings/Violin Section/Pizz',{}),vsu=('Strings/Violin Section/susVib',dict(soft=True)),asp=('Strings/Viola Section/spic',{}),apz=('Strings/Viola Section/pizz',{}),asu=('Strings/Viola Section/susvib',dict(soft=True)),cpz=('Strings/Cello Section/pizzT',{}),csu=('Strings/Cello Section/susvib',dict(soft=True)),bpz=('Strings/Solo Contrabass/Pizz',{}),hrp=('Strings/Harp',{}),fst=('Woodwinds/Flute/stac',{}),fsu=('Woodwinds/Flute/susvib',dict(soft=True)),cst=('Woodwinds/Clarinet/stac',{}),csl=('Woodwinds/Clarinet/susLong',dict(soft=True)),pst=('Woodwinds/Piccolo/Stac',{}),bst=('Woodwinds/Bassoon/stac',{}),hst=('Brass/F Horn/stac',{}),hsu=('Brass/F Horn/sus',dict(soft=True)),tst=('Brass/Trumpet/stac',{}),tsu=('Brass/Trumpet/sus',dict(soft=True)),bns=('Brass/Tenor Trombone/stac',{}),tub=('Brass/Tuba/stac',{}),glk=('Percussion/Glock',{}))
    for k,(f,a) in spec.items(): B[k]=Bank(f,**a); print(k,list(B[k].keys)[:30],'cents',[round(100*l[0][3]) for l in B[k].n.values()][:14])
    pickle.dump(B,open('banks.pkl','wb'))
