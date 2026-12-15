import cairocffi as cairo,numpy as np,cv2,math,random
S=3
def surf(w,h): s=cairo.ImageSurface(cairo.FORMAT_ARGB32,int(w*S),int(h*S)); c=cairo.Context(s); c.scale(S,S); return s,c
def arr(s): return np.frombuffer(s.get_data(),'u1').reshape(s.get_height(),s.get_width(),4).astype('f4')/255   # premultiplied BGRA
def over(a,b): return a+b*(1-a[...,3:])
def save(a,name,q=88):
    al=a[...,3:]; rgb=np.where(al>1e-4,a[...,:3]/np.maximum(al,1e-4),0)
    # bleed colour under the clear pixels so webp edges stay clean
    k=(al[...,0]>.02).astype('f4'); bl=cv2.GaussianBlur(rgb*k[...,None],(0,0),6); bk=cv2.GaussianBlur(k,(0,0),6)[...,None]; rgb=np.where(al>.02,rgb,bl/np.maximum(bk,1e-3))
    out=(np.clip(np.dstack([rgb,al]),0,1)*255+.5).astype('u1'); cv2.imwrite(name+'.webp',out,[cv2.IMWRITE_WEBP_QUALITY,q]); return out
# ---------- snow lip with icicles, seamless left to right ----------
def strip(W=960,H=36,seed=3,long=24,n=70,lip=7.0):
    r=random.Random(seed)
    def per(x,fs): return sum(a*math.sin(2*math.pi*(k*x/W)+p) for k,a,p in fs)
    f1=[(k,3.0/(1+abs(k-9)*.30),r.uniform(0,6.28)) for k in (3,5,8,11,14,19,27)]
    f2=[(k,.5,r.uniform(0,6.28)) for k in (37,53,71)]
    edge=lambda x: lip+per(x,f1)*.75+per(x,f2)*.55
    s,c=surf(W,H)
    # icicles, in clusters
    ic=[]; x=0
    while x<W-2:
        x+=r.expovariate(1/ (W/n)); 
        if x>=W-2:break
        if r.random()<.24: x+=r.uniform(16,60)
        L=r.choice([.28,.35,.45,.55,.8,1.0])*long*r.uniform(.8,1.1); ic.append((x%W,L,1.3+L*.085))
    for (x0,L,w) in ic:
        for off in (-W,0,W):
            x=x0+off
            if x<-12 or x>W+12: continue
            y=edge(x0)-2.2; tip=y+L; b=r.uniform(-.5,.5)
            def path(c,k=1.0,dx=0):
                c.move_to(x-w*2.0*k+dx,y); c.curve_to(x-w*.95*k+dx,y+L*.10,x-w*.72*k+b+dx,y+L*.45,x-.34*k+b+dx,tip-.7); c.curve_to(x-.3+b+dx,tip+.3,x+.3+b+dx,tip+.3,x+.34*k+b+dx,tip-.7); c.curve_to(x+w*.72*k+b+dx,y+L*.45,x+w*.95*k+dx,y+L*.10,x+w*2.0*k+dx,y); c.close_path()
            path(c); g=cairo.LinearGradient(x-w,0,x+w,0); g.add_color_stop_rgba(0,.93,.985,1,.95); g.add_color_stop_rgba(.22,.74,.90,.97,.60); g.add_color_stop_rgba(.50,.36,.60,.74,.42); g.add_color_stop_rgba(.74,.62,.84,.93,.52); g.add_color_stop_rgba(1,.96,1,1,.92); c.set_source(g); c.fill()
            # frosty root and a bright line down the left
            path(c,.9); g=cairo.LinearGradient(0,y,0,tip); g.add_color_stop_rgba(0,1,1,1,.85); g.add_color_stop_rgba(.30,1,1,1,.18); g.add_color_stop_rgba(.8,1,1,1,.0); g.add_color_stop_rgba(1,1,1,1,.55); c.set_source(g); c.fill()
            c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_source_rgba(1,1,1,.95); c.set_line_width(.42); c.move_to(x-w*.42,y+L*.16); c.curve_to(x-w*.34,y+L*.4,x-w*.22+b,y+L*.6,x-.1+b,tip-L*.12); c.stroke()
    A=arr(s)
    # snow body, lit from above, cool underside
    s2,c2=surf(W,H); c2.move_to(-2,-4)
    for i in range(int(W*2)+9): c2.line_to(-2+i*.5,edge((-2+i*.5)%W))
    c2.line_to(W+4,-4); c2.close_path(); c2.set_source_rgba(1,1,1,1); c2.fill()
    m=arr(s2)[...,3]; h,w=m.shape
    pad=np.concatenate([m[:, -60:],m,m[:, :60]],1); pad=np.concatenate([np.ones((40,pad.shape[1]),'f4'),pad],0)
    d=cv2.distanceTransform((pad>.5).astype('u1'),cv2.DIST_L2,5)[40:,60:-60]/S
    hgt=np.sqrt(np.clip(1-(1-np.clip(d/5.2,0,1))**2,0,1)); hp=np.concatenate([hgt[:,-60:],hgt,hgt[:,:60]],1)
    rng=np.random.default_rng(seed); nz=cv2.GaussianBlur(rng.normal(0,1,(h,w)).astype('f4'),(0,0),1.1)*1.6; nz2=cv2.GaussianBlur(rng.normal(0,1,(h,w)).astype('f4'),(0,0),5)*7
    nz2[:, :20]*=np.linspace(0,1,20); nz2[:,-20:]*=np.linspace(1,0,20)
    gy=np.gradient(cv2.GaussianBlur(hp,(0,0),1.5),axis=0)[:,60:-60]; gx=np.gradient(cv2.GaussianBlur(hp,(0,0),1.5),axis=1)[:,60:-60]
    lit=np.clip(.94+gy*5.2+gx*1.4+nz*.028+nz2*.022,0,1.04)      # gy<0 at the lower edge: shade
    lo=np.array([.88,.77,.52]); hi=np.array([1.,.995,.975]); col=lo+(hi-lo)*np.clip((lit-.35)/.6,0,1)[...,None]
    sp=(rng.random((h,w))>.9986)*(m>.9); sp=cv2.GaussianBlur(sp.astype('f4'),(0,0),.8)*3; col=np.clip(col+sp[...,None]*.25,0,1)
    B=np.dstack([col*m[...,None],m]).astype('f4')
    return over(B,A)
A=strip(); save(A,'icicles',90)
B=strip(W=520,H=18,seed=9,long=11,n=44,lip=4.6); save(B,'icicles-s',90)
# ---------- frost ferns ----------
def fern(c,x,y,a,L,depth,r,w,al):
    n=max(5,int(L/2.1)); bend=r.uniform(-.018,.018); pts=[]
    X,Y,A_=x,y,a
    for i in range(n): pts.append((X,Y,A_)); X+=math.cos(A_)*L/n; Y+=math.sin(A_)*L/n; A_+=bend+r.gauss(0,.02)
    for i in range(n-1):
        u=i/n; c.set_source_rgba(.90,.975,1,al*(1-u*.75)); c.set_line_width(w*(1-u*.65)); c.move_to(*pts[i][:2]); c.line_to(*pts[i+1][:2]); c.stroke()
    if depth>0:
        for i in range(1,n-1):
            u=i/n; l=L*(.42*(1-u)**.8+.04)*r.uniform(.7,1.15)
            if l<1.2: continue
            for s in (-1,1):
                if r.random()<.1: continue
                fern(c,pts[i][0],pts[i][1],pts[i][2]+s*r.uniform(.82,1.02),l,depth-1,r,w*.62,al*(.92-u*.3))
def ferns(W,H,seeds,seed,w=.62):
    s,c=surf(W,H); c.set_line_cap(cairo.LINE_CAP_ROUND); r=random.Random(seed)
    for (x,y,a,L) in seeds: fern(c,x,y,a,L,2,r,w,.95)
    A=arr(s); g=cv2.GaussianBlur(A,(0,0),2.2)*.75; return np.clip(over(A,g),0,1)
def edge_seeds(W,H,r,dense,Lmax):
    out=[]
    for x in np.arange(2,W,dense):
        k=min(x,W-x)/(W/2); L=Lmax*(1-.72*k**.5)*r.uniform(.6,1.15); out.append((x,H+1,-math.pi/2+(W/2-x)/W*1.1+r.uniform(-.3,.3),L)); out.append((x+3,-1,math.pi/2-(W/2-x)/W*1.1+r.uniform(-.3,.3),L*.7))
    for y in np.arange(2,H,dense*.8): out.append((-1,y,r.uniform(-.35,.35),Lmax*r.uniform(.8,1.35))); out.append((W+1,y,math.pi+r.uniform(-.35,.35),Lmax*r.uniform(.8,1.35)))
    return out
r=random.Random(4); SD=[(x,y,a,L*(.16 if x<46 else .5 if x<64 else 1)) for x,y,a,L in edge_seeds(224,40,r,12,27)]; F=ferns(224,40,SD,4); save(F,'frost-pill',86)
# corner frost for big cards: grows out of the bottom left corner
r=random.Random(8); seeds=[]
for i in range(7): u=i/6; seeds.append((4+u*150,121,-math.pi/2+.62*(1-u)+r.uniform(-.2,.2),60*(1-u)**.7+12))
for i in range(5): u=(i+.6)/5; seeds.append((-1,120-u*100,-.15-.3*(1-u)+r.uniform(-.2,.2),62*(1-u)**.7+12))

# ---------- frosted fir branch for the top right corner ----------
def branch(c,x,y,a,L,r,need,lay,bend=0.0,tw=2):
    n=int(L/.9); X,Y,A_=x,y,a; pts=[]
    for i in range(n): pts.append((X,Y,A_,i/n)); X+=math.cos(A_)*L/n; Y+=math.sin(A_)*L/n; A_+=bend/n+r.gauss(0,.008)
    if tw:
        i=int(n*.10); s=1
        while i<n*.84:
            X,Y,A_,u=pts[i]; s=-s
            branch(c,X,Y,A_+s*r.uniform(.58,.80),L*(.46*(1-u)+.10)*r.uniform(.8,1.15),r,need*.9,lay,bend=-s*.34+.12,tw=tw-1 if tw>1 and L>90 and u<.45 else 0)
            i+=int(n*r.uniform(.075,.115))
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    for i in range(0,n-1):
        u=pts[i][3]; c.set_source_rgba(.17,.20,.19,.95); c.set_line_width((1.5 if tw else .8)*(1-u*.6)); c.move_to(*pts[i][:2]); c.line_to(*pts[i+1][:2]); c.stroke()
    for X,Y,A_,u in pts:
        tip=.55+.45*u
        for q in range(5):
            side=r.uniform(-1,1); sp=side*(.95-.45*u)+r.gauss(0,.08); fore=1-.45*(1-abs(side))
            l=need*(1-.35*u**3)*r.uniform(.72,1.08)*fore; an=A_+sp; ex,ey=X+math.cos(an)*l,Y+math.sin(an)*l
            lit=.5-.5*math.sin(an); k=r.random()
            if k<.62: g=r.uniform(.6,1.1); base=(.07*g,.27*g,.31*g)
            else: g=r.uniform(.8,1.15); base=(.30*g,.60*g,.70*g)
            mx,my=(X+ex)/2-math.sin(an)*.35,(Y+ey)/2+math.cos(an)*.35
            c.set_source_rgba(*base,.97); c.set_line_width(r.uniform(.34,.5)); c.move_to(X,Y); c.curve_to(mx,my,mx,my,ex,ey); c.stroke()
            if r.random()<(.62+.55*lit)*tip*1.5:
                f=r.uniform(.12,.62); c.set_source_rgba(.86,.975,1,.66+.34*lit); c.set_line_width(r.uniform(.40,.85)); c.move_to(X+(ex-X)*f,Y+(ey-Y)*f); c.line_to(ex,ey); c.stroke()
        if r.random()<.42:
            c.set_source_rgba(.96,.99,1,.75); c.arc(X+r.uniform(-1.2,1.2),Y+r.uniform(-1.4,.2),r.uniform(.3,.85),0,7); c.fill()
def corner(seed=2,W=240,H=150):
    global S
    S=4; r=random.Random(seed); s,c=surf(W,H)
    branch(c,W+10,66,math.pi-.18,118,r,7.2,0,bend=-.42,tw=1)
    branch(c,W-58,-8,math.pi/2+.50,84,r,7.0,0,bend=.32,tw=1)
    A=arr(s); sh=cv2.GaussianBlur(A[...,3],(0,0),7); sh=np.roll(np.roll(sh,14,0),-6,1)*.40
    base=np.dstack([np.zeros((*sh.shape,3),'f4'),sh]).astype('f4')
    s3,c3=surf(W,H); branch(c3,W+8,-8,math.pi*.83,176,r,8.2,0,bend=-.22,tw=2); T=arr(s3)
    sh2=np.roll(cv2.GaussianBlur(T[...,3],(0,0),5),10,0)*.38; under=over(np.dstack([np.zeros((*sh2.shape,3),'f4'),sh2]).astype('f4')*1.0,over(A,base))
    out=over(T,under); S=3; return out
D=corner(); save(D,'fir',86)
import os
for f in sorted(os.listdir('.')):
    if f.endswith('.webp'): print(f,os.path.getsize(f)//1024,'KB',cv2.imread(f,-1).shape)
