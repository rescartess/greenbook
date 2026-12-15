import numpy as np,cv2,sys
f=open('R.bin','rb');w,h=np.fromfile(f,'i4',2);R=np.fromfile(f,'f4').reshape(h,w,4)
moon,amb,d,a=[R[...,i] for i in range(4)]
d0=np.percentile(d[d>0],2)
haze=1-np.exp(-np.clip(d-d0-1500,0,None)/26000)
col=moon[...,None]*np.array([1.0,.88,.70])*.58+amb[...,None]*np.array([.50,.46,.16])*.40
low=np.clip((np.arange(h)/h-.45)/.5,0,1)[:,None]          # valley mist
hz=np.array([.30,.26,.06])
k=np.clip(haze*.75+low**2*.10,0,1)[...,None]
col=col*(1-k)+hz*k*.55
x=col*1.25
img=x*(1+x/6)/(1+x)          # filmic shoulder
img=np.clip(img,0,1)**(1/1.6)
np.save('img.npy',np.dstack([img,a]).astype('f4'))
sky=np.linspace(0,1,h)[:,None,None]*np.array([.42,.36,.07])+np.array([.16,.10,.02])
out=img*a[...,None]+sky*(1-a[...,None])
cv2.imwrite('prev.png',(np.clip(out,0,1)*255).astype('u1'))
top=np.argmax(a>0.5,axis=0);print('highest row',top.min(),'of',h,'at col',top.argmin(),w,'median skyline',np.median(top))
