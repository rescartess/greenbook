from jingle import *
B=pickle.load(open('banks.pkl','rb'))
for k,b in B.items():
    if k=='glk': continue
    ch=[]
    for m,L in b.n.items():
        f=440*2**((m-69)/12); N=[]
        for (v,x,on,ct,lv) in L:
            s=x[on+int(.04*SR):on+int(.40*SR)].mean(1)
            if len(s)<4000: N.append((v,x,on,ct,lv)); continue
            X=np.abs(np.fft.rfft(s*np.hanning(len(s)),1<<18)); fr=SR/(1<<18)
            def sc(c): return sum(X[int(round(f*h*2**(c/1200)/fr))]/h**.5 for h in(1,2,3,4,5) if f*h<9000)
            c=max(range(-90,91,3),key=sc); 
            e=np.sqrt(np.convolve((x[on:on+int(.5*SR)]**2).mean(1),np.ones(200)/200,'same')); rise=int(np.argmax(e>.5*e.max()))
            on2=max(0,on+rise-int((.012 if k[-2:] not in('su','sl') else .05)*SR))
            ch.append(c-100*ct); N.append((v,x,on2,c/100,lv))
        b.n[m]=N
    print(k,'retuned by',[round(c) for c in ch if abs(c)>12][:20])
pickle.dump(B,open('banks.pkl','wb'))
