import numpy as np,cv2,cairocffi as cairo,random,math
f=open('P.bin','rb');w,h=np.fromfile(f,'i4',2);R=np.fromfile(f,'f4').reshape(h,w,6)
moon,amb,sp,d,a,far=[R[...,i] for i in range(6)]
S=w/3840
# BGR. moonlight cool white, sky light teal-blue
mo=np.array([1.0,.93,.78]);am=np.array([.70,.56,.26])
m=np.clip(moon/.225,0,3)**1.15
col=m[...,None]*mo*.185+amb[...,None]*am*.20
hz=np.array([.40,.33,.12])
k=np.where(far>.5,.46,(1-np.exp(-np.clip(d-300,0,None)/5200))*.80)[...,None]; col=col*(1-k)+hz*k*.95
yy=np.arange(h)[:,None]/h; col*=1-np.clip((yy-.45)/.55,0,1)[...,None]**1.3*np.array([.36,.46,.60])       # darker towards our feet
x=col*1.8; img=np.clip(x*(1+x/5)/(1+x),0,1)**(1/1.35); img+=(sp*.6)[...,None]
# a few far groups of pines, tiny, for scale
random.seed(12); sf=cairo.ImageSurface(cairo.FORMAT_ARGB32,w,h); c=cairo.Context(sf)
gy=np.array([np.argmax((far[:,x]<.5)&(a[:,x]>.5)) for x in range(w)])
def pine(x,y,H,t):
    c.set_source_rgba(.035+t*.05,.085+t*.085,.11+t*.09,1); c.move_to(x,y-H)
    n=max(3,int(H/(3*S)))
    for i in range(1,n+1): u=i/n; c.line_to(x+H*.17*u,y-H*(1-u)+H*.03); c.line_to(x+H*.10*u,y-H*(1-u)+H*.01)
    for i in range(n,0,-1): u=i/n; c.line_to(x-H*.10*u,y-H*(1-u)+H*.01); c.line_to(x-H*.17*u,y-H*(1-u)+H*.03)
    c.close_path(); c.fill()
for cx,wd,n,dy,H in((.085,.05,34,10,20),(.17,.018,9,16,25),(.335,.012,6,7,14),(.665,.02,9,8,15),(.80,.045,30,9,18),(.905,.02,9,19,28),(.955,.008,3,30,34)):
    T=sorted((gy[min(w-1,int((cx+random.gauss(0,wd/2))*w)%w)]*0+random.random(),random.gauss(0,1)) for _ in range(n))
    for r,g_ in T:
        x=min(w-1,max(0,(cx+g_*wd/2)*w)); y=gy[int(x)]+(dy+r*5)*S; pine(x,y,H*S*random.uniform(.6,1.1),max(0,1-dy/26))
t=np.frombuffer(sf.get_data(),'u1').reshape(h,w,4).astype('f4')/255; img=img*(1-t[...,3:])+t[...,:3]
np.save('pimg.npy',np.dstack([img,a]).astype('f4')); np.save('pamb.npy',(amb*(1-k[...,0]*.6)*(1-t[...,3])*a).astype('f4'))
sky=np.linspace(0,1,h)[:,None,None]*np.array([.2,.18,.03])+np.array([.27,.22,.05])
cv2.imwrite('pp.png',(np.clip(img*a[...,None]+sky*(1-a[...,None]),0,1)*255).astype('u1')); print(w,h)
