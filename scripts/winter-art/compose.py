import numpy as np,cv2,cairocffi as cairo,random,math
D=np.load('img.npy');h,w=D.shape[:2]
f=open('R.bin','rb');np.fromfile(f,'i4',2);R=np.fromfile(f,'f4').reshape(h,w,4);amb=R[...,1]*R[...,3]
Y0=292; D=D[Y0:].copy(); amb=amb[Y0:].copy(); H=D.shape[0]
random.seed(5); rng=np.random.default_rng(5)
def noise1(n,step,amp):
    k=n//step+3; p=rng.normal(0,amp,k); x=np.arange(n)/step; i=x.astype(int); t=x-i; t=t*t*(3-2*t); return p[i]*(1-t)+p[i+1]*t
xs=np.arange(w)/w
def ridge(c,l,r,pw):
    return c - l*np.clip((.36-xs)/.36,0,1)**pw - r*np.clip((xs-.60)/.40,0,1)**pw + noise1(w,420,9)+noise1(w,130,4)+noise1(w,40,1.5)
def tree(c,x,y,ht,tone,snow):
    r=random.Random(int(x*7+y*13)); lean=r.uniform(-.014,.014)
    dark=(.012*tone,.030*tone,.036*tone)
    c.set_line_cap(cairo.LINE_CAP_BUTT)
    c.set_source_rgba(*dark,1); c.set_line_width(max(1.,ht*.018)); c.move_to(x,y+4); c.line_to(x+lean*ht,y-ht*.93); c.stroke()
    c.set_line_width(max(.8,ht*.007)); c.move_to(x+lean*ht*.9,y-ht*.9); c.line_to(x+lean*ht,y-ht); c.stroke()
    spread=r.uniform(.15,.215); t=.035; k=0; boughs=[]
    while t<.97:
        yy=y-ht*(1-t); cx=x+lean*ht*(1-t)
        for s in (-1,1):
            if r.random()<.07: continue
            L=ht*spread*(t**.80)*r.uniform(.62,1.22)+ht*.008
            boughs.append((cx,yy+ht*r.uniform(-.008,.008),s,L,L*r.uniform(.30,.62),t))
        t+=.021+.017*t*r.uniform(.6,1.4); k+=1
    for (cx,yy,s,L,droop,t) in boughs:
        th=ht*.020*(.45+.8*t)
        c.set_source_rgba(*dark,1)
        c.move_to(cx,yy-th*.4); c.curve_to(cx+s*L*.35,yy-th*.2+droop*.08,cx+s*L*.72,yy+droop*.45,cx+s*L,yy+droop*.92)
        c.curve_to(cx+s*L*.7,yy+droop+th*.9,cx+s*L*.3,yy+droop*.45+th*1.5,cx,yy+th*2.0); c.close_path(); c.fill()
        n=int(5+L/2.6); c.set_line_width(max(.6,ht*.0036))
        for q in range(n):
            u=((q+r.random())/n)**.9; bx=cx+s*L*u; by=yy+droop*(.12*u+.8*u*u)+th*.3
            c.move_to(bx,by); c.line_to(bx+s*ht*.010*r.uniform(.1,1.3),by+ht*.026*r.uniform(.4,1.3))
        c.stroke()
        # tip twigs
        for q in range(3):
            c.move_to(cx+s*L*(.8+.1*q),yy+droop*(.62+.15*q)); c.line_to(cx+s*L*(1.0+.06*q),yy+droop*(.78+.18*q))
        c.stroke()
        if snow>0:
            g=snow*(1.0 if s<0 else .5)*r.uniform(.15,1)
            c.set_source_rgba(dark[0]+.42*g,dark[1]+.62*g,dark[2]+.68*g,.85)
            o=-th*.5; w0=th*.55
            c.move_to(cx+s*L*.18,yy+droop*.05+o*.4); c.curve_to(cx+s*L*.42,yy+droop*.12+o,cx+s*L*.72,yy+droop*.45+o,cx+s*L*.95,yy+droop*.88)
            c.curve_to(cx+s*L*.70,yy+droop*.47+o+w0,cx+s*L*.42,yy+droop*.15+o+w0,cx+s*L*.18,yy+droop*.05+o*.4); c.close_path(); c.fill()
def layer(line,specs,tone,snow,ground):
    sf=cairo.ImageSurface(cairo.FORMAT_ARGB32,w,H); c=cairo.Context(sf); trees=[]
    for (n,a,b,h0,h1) in specs:
        for _ in range(n):
            x=w*(a+(b-a)*random.random()); trees.append((x,random.uniform(h0,h1)))
    # ground
    c.move_to(0,H+5)
    for x in range(0,w,4): c.line_to(x,line[x])
    c.line_to(w,line[-1]); c.line_to(w,H+5); c.close_path()
    g=cairo.LinearGradient(0,line.min(),0,H); g.add_color_stop_rgba(0,*ground[0],1); g.add_color_stop_rgba(1,*ground[1],1); c.set_source(g); c.fill()
    trees.sort(key=lambda t:t[1])
    for x,ht in trees:
        yy=line[min(w-1,int(x))]+random.uniform(0,16); tree(c,x,yy,ht,tone,snow)
    a=np.frombuffer(sf.get_data(),'u1').reshape(H,w,4).astype('f4')/255; return a[...,:3],a[...,3:]
far=ridge(H-118,70,95,1.5); near=ridge(H-34,190,250,1.45)
out=D[...,:3]; al=D[...,3:]
# valley mist so the far forest separates from the peaks
m=np.clip((np.arange(H)/H-.58)/.34,0,1)[:,None,None]**1.4*.50
mist=np.array([.235,.205,.065]); out=out*(1-m)+mist*m
specs_far=[(260,0,1,34,62),(90,0,.3,50,86),(100,.66,1,50,92)]
c1,a1=layer(far,specs_far,2.1,.10,((.034,.078,.088),(.020,.046,.054)))
out=c1+out*(1-a1); al=np.maximum(al,a1)
m2=np.clip((np.arange(H)/H-.80)/.2,0,1)[:,None,None]*.16; out=out*(1-m2)+mist*m2
specs_near=[(26,0,.13,150,330),(22,.10,.27,95,210),(16,.25,.42,60,120),(14,.56,.72,60,125),(26,.70,.88,100,230),(26,.86,1,170,380)]
c2,a2=layer(near,specs_near,1.0,.30,((.052,.115,.128),(.012,.030,.036)))
out=c2+out*(1-a2); al=np.maximum(al,a2)
np.save('final.npy',np.dstack([out,al]).astype('f4'))
rgba=(np.clip(np.dstack([out*.90,al]),0,1)*255+.5).astype('u1'); cv2.imwrite('mountains.png',rgba)
# the light the aurora throws on snow: added on top, its strength breathes
sh=(1-np.maximum(a1,a2)[...,0]); g=np.clip(amb*sh*(1-m[...,0]*.8),0,1)
g=np.clip(g*1.5,0,1)**.8
glow=np.dstack([g*.62,g*.92,g*.20]); cv2.imwrite('glow.png',(np.clip(glow,0,1)*255).astype('u1'))
sky=np.linspace(0,1,H)[:,None,None]*np.array([.45,.40,.08])+np.array([.18,.12,.02])
pv=out+ (glow*.20)*al; pv=pv*al+sky*(1-al); cv2.imwrite('prev2.png',cv2.resize((np.clip(pv,0,1)*255).astype('u1'),None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA)); cv2.imwrite('p3.png',(np.clip(pv,0,1)*255).astype('u1')[-620:,:1200])
print(H,w)
