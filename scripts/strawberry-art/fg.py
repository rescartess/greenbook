import numpy as np,cv2,sys
def grade(n):
    f=open('N.bin' if n else 'D.bin','rb');w,h=np.fromfile(f,'i4',2);R=np.fromfile(f,'f4').reshape(h,w,4);c=R[...,:3];a=R[...,3:]
    x=c*(1.05 if n else 1.12); img=np.clip(x*(1+x/7)/(1+x*.55),0,1)**(1/2.1)
    l=img.mean(2,keepdims=True); img=l+(img-l)*(1.02 if n else .96)
    return np.dstack([img[...,::-1],a]).astype('f4')
if __name__=='__main__':
    o=[]
    for n in(0,1):
        g=grade(n);h=g.shape[0];s=np.array([.95,.80,.78] if not n else [.42,.34,.36])[None,None,::-1];v=g[...,:3]*g[...,3:]+s*(1-g[...,3:]);o.append((np.clip(v,0,1)*255).astype('u1'))
    cv2.imwrite('fp.png',np.vstack(o))
