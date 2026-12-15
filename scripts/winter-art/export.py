import numpy as np,cv2,os
o='../../public/winter/'
i=np.load('pimg.npy');hh=i.shape[0];vv=np.clip((np.arange(hh)/hh-.25)/.75,0,1)[:,None,None];i[...,:3]=i[...,:3]**1.12*np.array([1.0,.80,.68])*(1-.26*vv);g=np.load('pamb.npy');h,w=g.shape
m=(np.clip(i,0,1)*255+.5).astype('u1')
for W,q,n in((3840,80,'4k'),(1920,80,'2k')):
    r=m if W==w else cv2.resize(m,(W,round(h*W/w)),interpolation=cv2.INTER_AREA); cv2.imwrite(o+f'snowfield-{n}.webp',r,[cv2.IMWRITE_WEBP_QUALITY,q])
a=cv2.resize(g,(1280,round(h/3)),interpolation=cv2.INTER_AREA); a=np.round(np.clip(a*150,0,255)/8)*8
cv2.imwrite(o+'snowfield-light.webp',np.dstack([np.full_like(a,190),np.full_like(a,255),np.full_like(a,90),a]).astype('u1'),[cv2.IMWRITE_WEBP_QUALITY,72])
print({f:os.path.getsize(o+f)//1024 for f in os.listdir(o)})
