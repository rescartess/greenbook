import sys
from jingle import *
B=pickle.load(open('banks.pkl','rb'))
g={}
for nm,md,ct in (('G4',79,.08),('C5',84,.12),('G5',91,.12),('C6',96,.15),('G6',103,.16),('C7',108,.24)):
    x=load(ROOT+f'Percussion/Glock/glock_medium_{nm}.wav'); e=np.abs(x).max(1); on=max(0,int(np.argmax(e>.2*e.max()))-60); g[md]=[(1,x,on,ct,np.sqrt((x[on:on+11025]**2).mean()))]
B['glk'].n=g; B['glk'].keys=np.array(sorted(g))
BPM=203.; q=60/BPM; bar=4*q
P=lambda s:12*(int(s[-1])+1)+NOTE[s[0]]+('#' in s)-('b' in s[1:])
def line(txt):
    out=[];t=0.
    for tok in txt.split():
        n,d=tok.split(':');d=float(d)
        if n!='r': out.append((t,P(n),d))
        t+=d
    return out
VERSE=line("G4:1 E5:1 D5:1 C5:1 G4:3 G4:.5 G4:.5 G4:1 E5:1 D5:1 C5:1 A4:4 A4:1 F5:1 E5:1 D5:1 B4:4 G5:1 G5:1 F5:1 D5:1 E5:4 "
           "G4:1 E5:1 D5:1 C5:1 G4:4 G4:1 E5:1 D5:1 C5:1 A4:3 A4:1 A4:1 F5:1 E5:1 D5:1 G5:1 G5:1 G5:1 G5:1 A5:1 G5:1 F5:1 D5:1 C5:2 G5:2")
CH1="E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 "
CHOR=line(CH1+"E5:1 D5:1 D5:1 E5:1 D5:2 G5:2 "+CH1+"G5:1 G5:1 F5:1 D5:1 C5:4")
TAIL=line("F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 G5:1 G5:1 F5:1 D5:1 C5:4")
VC="C C C F F G G7 C C C C F F C/G G7 CG".split(); CC="C C C C F C D7 G C C C C F C G7 C".split(); TC="F C G7 C".split()
CHD={'C':('C2','G2',[60,64,67]),'CG':('C2','G2',[60,64,67]),'C/G':('G2','C2',[60,64,67]),'F':('F2','C2',[60,65,69]),'G':('G2','D2',[59,62,67]),'G7':('G2','D2',[59,62,65]),'D7':('D2','A2',[60,62,66])}
Tend=4+16*4+5; buf={k:np.zeros((int((Tend*bar+7)*SR),2),'f4') for k in('mel','acc','bass','perc')}
tm=lambda b:b*q   # beats -> seconds
def mel(notes,b0,bank,tr=0,vel=.75,g=1.,pan=0.,leg=.9,bus='mel',rel=.10,lead=0.,att=0.,rng_=None,mn=None,tight=.006):
    for (t,m,d) in notes:
        if rng_ and not(rng_[0]<=t<rng_[1]): continue
        p=t%4; acc={0:.10,2:.05}.get(p,-.04 if p%1 else 0.); phr=.05*np.sin(np.pi*((t%16)/16)); v=float(np.clip(vel+acc+phr+rng.normal(0,.025),.15,1))
        play(buf[bus],tm(b0+t),B[bank],m+tr,tm(d)*leg if leg<5 else leg,v,pan,g,rel,att,tight,lead)
def third(notes,chords):   # harmony line below the tune: next chord tone at least a minor third down
    out=[]
    for (t,m,d) in notes:
        ch={x%12 for x in CHD[chords[int(t//4)]][2]}; n=m-3
        while n%12 not in ch: n-=1
        out.append((t,n,d))
    return out
def comp(ch,b0,style,vel=.6,g=1.):
    for i,c in enumerate(ch):
        r,f,tri=CHD[c]; b=b0+4*i
        if style in('pizz','full','tutti'):
            play(buf['bass'],tm(b),B['bpz'],P(r),.55,vel+.1,.12,1.5*g,.25); play(buf['bass'],tm(b+2),B['bpz'],P(f),.5,vel,.12,1.35*g,.25)
            play(buf['bass'],tm(b),B['cpz'],P(r)+12,.4,vel,.25,.75*g,.2); play(buf['bass'],tm(b+2),B['cpz'],P(f)+12,.4,vel,.25,.7*g,.2)
            for o in(1,3):
                for j,n in enumerate(tri): play(buf['acc'],tm(b+o),B['apz'],n,.35,vel-.05,.30-.12*j,.62*g,.15); 
                play(buf['acc'],tm(b+o),B['vpz'],tri[1]+12 if tri[1]+12<80 else tri[1],.3,vel-.1,-.35,.40*g,.15)
        if style in('full','tutti'):
            play(buf['bass'],tm(b),B['tub'],P(r)+(12 if P(r)<40 else 0)-0,.30,.45,.05,.62*g,.08); play(buf['bass'],tm(b+2),B['tub'],P(f)+(12 if P(f)<40 else 0),.28,.4,.05,.55*g,.08)
            for o in(1,3):
                for j,n in enumerate(tri): play(buf['acc'],tm(b+o),B['hst'],n-(12 if n>66 else 0),.2,.45,-.25+.1*j,.42*g,.07)
                for j,n in enumerate(tri[:2]): play(buf['acc'],tm(b+o),B['asp'],n,.2,.6,.3,.5*g,.1)
            play(buf['bass'],tm(b),B['bst'],P(r)+12,.22,.6,.15,.45*g,.07); play(buf['bass'],tm(b+2),B['bst'],P(f)+12,.22,.55,.15,.4*g,.07)
        if style=='tutti':
            for o in(0,1.5,2,3)if i%4==3 else(0,2):
                play(buf['acc'],tm(b+o),B['bns'],tri[0]-12+(0 if tri[0]>59 else 0),.22,.45,.35,.40*g,.07); play(buf['acc'],tm(b+o),B['bns'],tri[2]-12,.22,.45,.40,.34*g,.07)
        if style=='soft':
            play(buf['bass'],tm(b),B['bpz'],P(r),.8,.5,.12,1.2*g,.3); play(buf['bass'],tm(b+2),B['bpz'],P(f),.6,.42,.12,1.0*g,.3)
            for j,n in enumerate([tri[0]-12,tri[1]-12,tri[2]-12]): play(buf['acc'],tm(b),B['csu' if j==0 else 'asu'],n if n>=48 or j==0 else n+12,bar*.97,.4,[.28,.15,.2][j],.50*g,.25,.12,.006,.05)
            arp=[tri[0],tri[1],tri[2],tri[0]+12,tri[1]+12,tri[0]+12,tri[2],tri[1]]
            for k,n in enumerate(arp): play(buf['acc'],tm(b+k*.5),B['hrp'],n,.9,.5+.1*(k==0),-.45,.42*g,.5)
SL=[trim(load(ROOT+f'Miscellania Raw/Misc 2/{n}.wav')) for n in('sleighbell1_hit_1','sleighbell1_hit_2','sleighbell1_hit_3','sleighbell1_hit_loud_1','sleighbell1_hit_loud_2')]
S2=[trim(load(ROOT+f'Miscellania Raw/Misc 2/{n}.wav')) for n in('sleighbell2_hit_1','sleighbell2_hit_2','sleighbell2_hit_loud')]
TRI=trim(load(ROOT+'VSCO 1 Percussion/varMetal/triangle/1/triangle1_hit_mp.wav')); CR=trim(load(ROOT+'VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_mp_loose.wav')); SW=load(ROOT+'VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_roll2_cresc.wav'); SW=SW/np.abs(SW).max()
SH=load(ROOT+'Miscellania Raw/Misc 2/sleighbell1_shake1.wav'); SH/=np.abs(SH).max()
T1=trim(load(ROOT+'Percussion/Timpani/Timpani1_Hit_v3_rr1_Sum.wav')); T3=trim(load(ROOT+'Percussion/Timpani/Timpani3_Hit_v3_rr1_Sum.wav'))
def rs(x,semi): r=2**(semi/12); i=np.arange(0,len(x)-2,r); k=i.astype(int); f=(i-k)[:,None]; return x[k]*(1-f)+x[k+1]*f
TG,TC_=rs(T1,.9),rs(T3,-1.3)
def sleigh(b0,nb,lv):
    for i in range(nb*4):
        for h,a in((0,1.),(.5,.42)):
            if h and rng.random()<.06: continue
            p=i%4; x=SL[rng.integers(3,5)] if (h==0 and p in(0,2)) else SL[rng.integers(0,3)]
            hit(buf['perc'],tm(b0+i+h)+rng.normal(0,.005),x,lv*a*(1.0 if p in(0,2) else .78)*rng.uniform(.88,1.1),.18+.05*h)
            if h==0 and p in(1,3): hit(buf['perc'],tm(b0+i)+rng.normal(0,.005),S2[rng.integers(0,3)],lv*.5,-.3)
def arrange():
    b=0
    # ---- intro: the last line of the chorus, sleigh bells already running
    sleigh(b,4,.17); mel(TAIL,b,'vpz',0,.7,1.0,-.35,.8); mel(TAIL,b,'glk',12,.6,.55,.3,1.4,rel=.8); mel(TAIL,b,'cst',0,.6,.7,.1,.6); comp(TC,b,'pizz',.6); b+=16
    # ---- verse 1: clarinet sings, strings pluck, flute answers
    sleigh(b,16,.13); mel(VERSE,b,'csl',0,.62,1.25,.08,.93,rel=.09,lead=.045); mel(VERSE,b,'vpz',0,.6,.62,-.35,.7); comp(VC,b,'pizz',.55)
    FL=line("r:5 G5:.5 A5:.5 C6:.5 A5:.5 G5:1 r:5 A5:.5 C6:.5 F6:.5 C6:.5 A5:1 r:5 B5:.5 D6:.5 G6:.5 D6:.5 B5:1 r:5 C6:.5 E6:.5 G6:.5 E6:.5 C6:1 r:5 G5:.5 A5:.5 C6:.5 A5:.5 G5:1 r:5 A5:.5 C6:.5 F6:.5 r:.5")
    mel(FL,b,'fst',0,.55,.62,-.12,.8); b+=64
    # ---- chorus 1
    hit(buf['perc'],tm(b),TRI,.10,.35); sleigh(b,16,.21); mel(CHOR,b,'vsp',0,.82,1.25,-.38,.75); mel(CHOR,b,'glk',12,.7,.60,.32,1.6,rel=.9); mel(CHOR,b,'fst',12,.65,.55,-.1,.7); mel(CHOR,b,'cst',0,.65,.65,.1,.7); mel(third(CHOR,CC),b,'asp',0,.7,.7,.28,.75); mel(CHOR,b,'vsu',0,.55,.50,-.30,.92,rel=.1,lead=.06); comp(CC,b,'full',.62); b+=64
    # ---- verse 2: the violins sing it, harp and soft strings under them
    sleigh(b,16,.11); mel(VERSE,b,'vsu',0,.7,1.35,-.30,.97,rel=.14,lead=.07); mel(VERSE,b,'fsu',12,.5,.34,-.08,.93,rel=.12,lead=.05,rng_=(32,64)); comp(VC,b,'soft',.5)
    HN=line("C4:4 E4:4 C4:4 F4:4 A4:4 G4:4 D4:4 E4:4 G4:4 E4:4 C4:4 F4:4 A4:4 G4:4 B3:4 C4:4"); mel(HN,b,'hsu',0,.35,.50,-.2,.96,bus='acc',rel=.25,lead=.06,att=.06)
    hit(buf['perc'],tm(b+64)-(np.argmax(np.abs(SW).max(1))/SR),SW,.10,-.1); b+=64
    # ---- chorus 2: everyone
    hit(buf['perc'],tm(b),CR,.13,-.15); sleigh(b,16,.25)
    mel(CHOR,b,'vsp',0,.9,1.2,-.38,.75); mel(CHOR,b,'vsu',0,.75,.75,-.32,.92,rel=.1,lead=.06); mel(CHOR,b,'glk',12,.8,.66,.32,1.6,rel=.9); mel(CHOR,b,'tst',0,.55,.62,.18,.72); mel(CHOR,b,'fst',12,.75,.60,-.1,.7); mel(third(CHOR,CC),b,'asp',0,.8,.8,.28,.75); mel(third(CHOR,CC),b,'tst',0,.45,.34,.26,.7); comp(CC,b,'tutti',.68)
    OB=line("r:14 G6:.5 F6:.5 E6:.5 D6:.5 C6:1 r:13 A6:.5 G6:.5 F6:.5 E6:.5"); mel(line("r:12 E6:.5 F6:.5 G6:.5 F6:.5 E6:.5 D6:.5 C6:.5 D6:.5"),b,'fst',0,.6,.5,-.1,.75)
    for i in range(16):
        if CC[i] in('C','G','G7') and i%2==0: hit(buf['perc'],tm(b+4*i),TC_ if CC[i]=='C' else TG,.16,.1)
    b+=64
    # ---- tag
    hit(buf['perc'],tm(b),TRI,.10,.35); sleigh(b,3,.25); t2=TAIL
    for bk,tr,v,gn,pn,lg in(('vsp',0,.9,1.2,-.38,.75),('glk',12,.8,.66,.32,1.6),('tst',0,.5,.55,.18,.72),('fst',12,.7,.55,-.1,.7)): mel([n for n in t2 if n[0]<12],b,bk,tr,v,gn,pn,lg,rel=.12 if bk!='glk' else .9)
    mel([n for n in third(t2,TC) if n[0]<12],b,'asp',0,.8,.8,.28,.75); comp(TC[:3],b,'tutti',.68)
    e=b+12
    for n,bk,gn,pn in((72,'vsu',1.1,-.35),(64,'vsu',.8,-.3),(67,'asu',.8,.28),(48,'csu',.9,.3),(60,'hsu',.5,-.2),(64,'hsu',.45,-.15),(72,'tsu',.34,.18),(84,'fsu',.5,-.1)): play(buf['acc'],tm(e),B[bk],n,bar*1.35,.6,pn,gn,.5,.02,.004,.06)
    play(buf['bass'],tm(e),B['bpz'],36,1.6,.8,.1,1.6,.6); play(buf['bass'],tm(e),B['tub'],48,1.0,.5,.05,.6,.4); play(buf['mel'],tm(e),B['glk'],96,2.5,.8,.3,.7,1.); play(buf['mel'],tm(e),B['glk'],84,2.5,.8,.3,.6,1.); hit(buf['perc'],tm(e),TC_,.18,.1); hit(buf['perc'],tm(e),CR,.09,-.15); hit(buf['perc'],tm(e),SH,.16,.2,cut=1.5); hit(buf['perc'],tm(e+6),SL[3],.28,.2)
    play(buf['mel'],tm(e+6),B['vpz'],72,.4,.8,-.3,1.,.2);play(buf['bass'],tm(e+6),B['bpz'],36,.5,.8,.1,1.5,.4);play(buf['mel'],tm(e+6),B['glk'],96,1.6,.8,.3,.7,.8)
    return tm(e+6)+2.0
end=arrange()
def ir(sec=1.9):
    n=int(sec*SR); t=np.arange(n)/SR; o=np.zeros((n,2))
    for c in(0,1):
        z=rng.normal(0,1,n); lo=sosfilt(butter(2,900,'low',fs=SR,output='sos'),z)*np.exp(-t*6.9/2.0)*2.2; mi=sosfilt(butter(2,[900,4200],'band',fs=SR,output='sos'),z)*np.exp(-t*6.9/1.55)*1.3; hi=sosfilt(butter(2,4200,'high',fs=SR,output='sos'),z)*np.exp(-t*6.9/.75)*.55
        w=(lo+mi+hi); w[:int(.016*SR)]=0; w*=1-np.exp(-np.maximum(t-.016,0)/.012)
        for d,gn in((.0113+.0021*c,.5),(.0197+.0017*c,.42),(.0291-.0023*c,.36),(.0413+.0031*c,.28)): w[int(d*SR)]+=gn*14
        o[:,c]=w
    o/=np.sqrt((o**2).sum(0)); return o
I=ir(); lv=dict(mel=1.10,acc=.95,bass=.66,perc=1.75); send=dict(mel=.30,acc=.36,bass=.16,perc=.22)
dry=sum(buf[k]*lv[k] for k in buf); wet=sum(buf[k]*lv[k]*send[k] for k in buf); wet=sosfilt(butter(1,180,'high',fs=SR,output='sos'),wet,axis=0)
rv=np.stack([fftconvolve(wet[:,c],I[:,c])[:len(dry)] for c in(0,1)],1)
x=(dry+rv*1.05)[:int(end*SR)]; x=sosfilt(butter(2,32,'high',fs=SR,output='sos'),x,axis=0)
x+=sosfilt(butter(1,5200,'high',fs=SR,output='sos'),x,axis=0)*.18
for k in buf: print(k,'rms dB',round(20*np.log10(np.sqrt((buf[k]*lv[k])**2).mean()+1e-9),1))
# gentle glue: slow compressor, then a soft limiter
e=np.sqrt(np.convolve((x**2).mean(1),np.ones(6615)/6615,'same'))+1e-6; th=np.percentile(e,70); G=np.minimum(1,(e/th)**-.2); x*=G[:,None]
x/=np.percentile(np.abs(x),99.9); x=np.tanh(x*.82)/.82*.74; f=int(.8*SR); x[-f:]*=np.linspace(1,0,f)[:,None]**1.5
sf.write('jingle.wav',x.astype('f4'),SR); print('sec',len(x)/SR)
for k in buf: np.save(f'st_{k}.npy',(buf[k]*lv[k])[:int(end*SR)].astype('f4'))
