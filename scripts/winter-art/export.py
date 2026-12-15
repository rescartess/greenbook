import cv2,os
al=lambda m:cv2.resize(m[...,3],(1280,316),interpolation=cv2.INTER_AREA)/255
m=cv2.imread('mountains.png',-1);g=cv2.imread('glow.png')
o='../../public/winter';os.makedirs(o,exist_ok=True)
for w,q in((3840,84),(1920,82)):
    r=m if w==3840 else cv2.resize(m,(w,round(m.shape[0]*w/3840)),interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{o}/mountains-{w//960}k.webp',r,[cv2.IMWRITE_WEBP_QUALITY,q])
import numpy as np
a=cv2.resize(g,(1280,316),interpolation=cv2.INTER_AREA).astype('f4').max(2)/255*al(m)
l=np.dstack([np.full_like(a,205),np.full_like(a,255),np.full_like(a,96),np.round(np.clip(a*235,0,255)/8)*8]).astype('u1')
cv2.imwrite(f'{o}/mountains-light.webp',l,[cv2.IMWRITE_WEBP_QUALITY,74])
for f in os.listdir(o):print(f,os.path.getsize(o+'/'+f)//1024,'KB')
