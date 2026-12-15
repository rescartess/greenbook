// A wide snow plain at night with a low far range: for every screen column, walk away from the camera.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <pthread.h>
static unsigned hash(int x,int y,int s){unsigned h=x*374761393u+y*668265263u+s*2147483647u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static float GX[256],GY[256];
static inline float grad(int ix,int iy,int s,float fx,float fy){unsigned g=hash(ix,iy,s)&255;return GX[g]*fx+GY[g]*fy;}
static float pn(float x,float y,int s){int ix=floorf(x),iy=floorf(y);float fx=x-ix,fy=y-iy;float u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10);
 float a=grad(ix,iy,s,fx,fy),b=grad(ix+1,iy,s,fx-1,fy),c=grad(ix,iy+1,s,fx,fy-1),d=grad(ix+1,iy+1,s,fx-1,fy-1);return (a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v)*1.5f;}
static inline float sm(float a,float b,float x){x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);}
// height in metres; px = size of a screen pixel on the ground, finer waves are left out
static float HG(float X,float Y,float px){
  float h=0; h+=46*pn(X/1900,Y/2300,1)+20*pn(X/640+3,Y/760,2)+9.5f*pn(X/230,Y/250+9,3)+2.3f*pn(X/84,Y/80,4);
  // long soft drifts across the wind, with a steeper lee side
  if(px<30){float w=X*.32f+Y*.95f+26*pn(X/170,Y/170,5);float d=sinf(w/38+2.2f*pn(X/260,Y/260,6));h+=(1-sm(8,30,px))*.42f*(d>0?powf(d,1.6f):d*.35f)*(.45f+.55f*sm(-.3f,.5f,pn(X/420,Y/420,7)));}
  if(px<5)h+=(1-sm(1.5f,5,px))*.34f*pn(X/34,Y/19,8);
  if(px<1.6f){float r=1-fabsf(pn(X/9+.7f*pn(X/14,Y/14,11),Y/3.4f,9));h+=(1-sm(.5f,1.6f,px))*.11f*r*r;}
  if(px<.5f)h+=(1-sm(.15f,.5f,px))*.035f*pn(X/1.3f,Y/.6f,10);
  return h;}
// far range: ridged, smooth and snowy, fading to nothing at the sides of each group
static float RG(float X,float Y){float a=.5f,r=0,w=1,x=X/5200+.35f*pn(X/9000,Y/9000,41),y=Y/5200;for(int i=0;i<9;i++){float n=1-fabsf(pn(x,y,50+i))*1.25f;n*=n;n*=w;w=n*1.5f;if(w>1)w=1;r+=a*n;x*=2.06f;y*=2.06f;a*=.485f;}
  float env=.34f+.66f*sm(-.35f,.55f,pn(X/21000+4.3f,.5f,71)); return r*env;}
int OW,OH;float F,HOR,CAM=19;static float*O;static float L[3];
static float D0=14,D1=15000;
static float ZH(float X,float Y,float px){return HG(X,Y,px);}
static void*run(void*p){int t=(int)(long)p;for(int c=t;c<OW;c+=2){float sx=(c+.5f-OW/2)/F;float cz=ZH(0,0,.1f)+CAM;int top=OH;float pd=0,d=D0;
  // plain
  while(d<D1&&top>0){float px=d/F;float z=ZH(sx*d,d,px)-d*d/(2*6.37e6f);int r=(int)ceilf(HOR-(z-cz)/d*F);if(r<0)r=0;if(r<top){for(int y=top-1;y>=r;y--){float k=pd>0?(top-y)/(float)(top-r):1;O[((size_t)y*OW+c)*4]=pd>0?pd+(d-pd)*k:d;}top=r;}pd=d;d+=d*.0016f+.01f;}
  // range from 34 to 62 km
  for(d=34000;d<62000&&top>0;d+=d*.00018f){float e=sm(34000,43000,d)*(1-sm(56000,62000,d));float z=RG(sx*d,d)*2350*e-d*d/(2*6.37e6f)*.35f-30;int r=(int)ceilf(HOR-(z-cz)/d*F);if(r<0)r=0;if(r<top){for(int y=top-1;y>=r;y--)O[((size_t)y*OW+c)*4]=-d;top=r;}}
 }return 0;}
static void*shade(void*p){int t=(int)(long)p;for(int y=t;y<OH;y+=2)for(int c=0;c<OW;c++){float*o=O+((size_t)y*OW+c)*4;float d=o[0];if(d==0)continue;float sx=(c+.5f-OW/2)/F;
  if(d>0){float X=sx*d,Y=d,px=d/F,e=px*1.3f;if(e<.05f)e=.05f;float ey=e*3;float gx=(ZH(X+e,Y,px)-ZH(X-e,Y,px))/(2*e),gy=(ZH(X,Y+ey,px)-ZH(X,Y-ey,px))/(2*ey);float nz=1/sqrtf(1+gx*gx+gy*gy),nl=-gx*nz*L[0]-gy*nz*L[1]+nz*L[2];if(nl<0)nl=0;
   // shadows of the drifts
   float sh=1,z0=ZH(X,Y,px);float k=1/sqrtf(L[0]*L[0]+L[1]*L[1]),m=1;for(float q=fmaxf(1,px*3);q<420;q*=1.45f){float dh=z0+L[2]*k*q-ZH(X+L[0]*k*q,Y+L[1]*k*q,fmaxf(px,q*.05f));float s=dh/(q*.05f+.05f);if(s<m)m=s;}sh=sm(-1,1,m);
   float sp=0;if(px<.6f){float r=(hash(c,y,99)&0xffff)/65536.f;sp=r>.9988f?(r-.9988f)/.0012f:0;sp*=(1-sm(.1f,.5f,px));}
   o[1]=nl*sh;o[2]=(.62f+.38f*nz)*(.9f+.1f*sh);o[3]=sp;}
  else{d=-d;float X=sx*d,Y=d,e=46;float gx=(RG(X+e,Y)-RG(X-e,Y))*2350/(2*e),gy=(RG(X,Y+e)-RG(X,Y-e))*2350/(2*e);float s=sqrtf(gx*gx+gy*gy),nz=1/sqrtf(1+s*s),nl=-gx*nz*L[0]-gy*nz*L[1]+nz*L[2];if(nl<0)nl=0;float rock=sm(1.05f,1.9f,s+.5f*pn(X/260,Y/260,90));float al=1-.62f*rock;o[1]=nl*al;o[2]=(.5f+.5f*nz)*al;o[3]=0;}
 }return 0;}
int main(int ac,char**av){for(int i=0;i<256;i++){GX[i]=cosf(i*M_PI/128);GY[i]=sinf(i*M_PI/128);}
 int sc=ac>1?atoi(av[1]):1;OW=7680/sc;OH=1480/sc;float fov=ac>2?atof(av[2]):72;F=(OW/2)/tanf(fov*M_PI/360);HOR=OH*(ac>3?atof(av[3]):.27f);if(ac>4)CAM=atof(av[4]);
 float az=-64*M_PI/180,el=13*M_PI/180;L[0]=sinf(az)*cosf(el);L[1]=cosf(az)*cosf(el);L[2]=sinf(el);
 O=calloc((size_t)OW*OH*4,4);pthread_t th[2];for(long t=0;t<2;t++)pthread_create(th+t,0,run,(void*)t);for(int t=0;t<2;t++)pthread_join(th[t],0);for(long t=0;t<2;t++)pthread_create(th+t,0,shade,(void*)t);for(int t=0;t<2;t++)pthread_join(th[t],0);
 int w=OW/2,h=OH/2;float*R=calloc((size_t)w*h*6,4);for(int y=0;y<h;y++)for(int x=0;x<w;x++){float*r=R+((size_t)y*w+x)*6;for(int j=0;j<2;j++)for(int i=0;i<2;i++){float*o=O+((size_t)(y*2+j)*OW+x*2+i)*4;if(o[0]!=0){r[0]+=o[1];r[1]+=o[2];r[2]+=o[3];r[3]+=fabsf(o[0]);r[4]+=1;r[5]+=o[0]<0;}}if(r[4]>0){r[0]/=r[4];r[1]/=r[4];r[2]/=r[4];r[3]/=r[4];r[5]/=r[4];r[4]/=4;}}
 FILE*f=fopen("P.bin","wb");fwrite(&w,4,1,f);fwrite(&h,4,1,f);fwrite(R,4,(size_t)w*h*6,f);fclose(f);return 0;}
