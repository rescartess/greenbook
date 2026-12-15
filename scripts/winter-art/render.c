// Camera in the valley, voxel-column renderer with fine detail; writes float layers: alb, moon, amb, dist, slope
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <pthread.h>
#define W 2048
#define H 1280
#define DX 12.0f
#define UP 4
#define BW (W*UP)
#define BH (H*UP)
#define BD (DX/UP)
static float h0[W*H]; static float *B; static float *Bl; 
static unsigned hash(int x,int y,int s){unsigned h=x*374761393u+y*668265263u+s*2147483647u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static float GX[256],GY[256];
static inline float grad(int ix,int iy,int s,float fx,float fy){unsigned g=hash(ix,iy,s)&255;return GX[g]*fx+GY[g]*fy;}
static float perlin(float x,float y,int s){int ix=floorf(x),iy=floorf(y);float fx=x-ix,fy=y-iy;float u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10);
 float a=grad(ix,iy,s,fx,fy),b=grad(ix+1,iy,s,fx-1,fy),c=grad(ix,iy+1,s,fx,fy-1),d=grad(ix+1,iy+1,s,fx-1,fy-1);return (a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v)*1.5f;}
static float fbm(float x,float y,int o,int s){float a=.5,r=0;for(int i=0;i<o;i++){r+=a*perlin(x,y,s+i);x*=2.03;y*=2.03;a*=.5;}return r;}
static float ridged(float x,float y,int o,int s){float a=.5,r=0,w=1;for(int i=0;i<o;i++){float n=1-fabsf(perlin(x,y,s+i))*1.3f;n*=n;n*=w;w=n*1.5f;if(w>1)w=1;r+=a*n;x*=2.07;y*=2.07;a*=.52;}return r;}
static inline float cub(float a,float b,float c,float d,float t){return b+.5f*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));}
static float bic(float x,float y){if(x<1)x=1;if(y<1)y=1;if(x>W-3)x=W-3;if(y>H-3)y=H-3;int ix=x,iy=y;float fx=x-ix,fy=y-iy;float r[4];for(int k=0;k<4;k++){float*q=h0+(iy-1+k)*W+ix;r[k]=cub(q[-1],q[0],q[1],q[2],fx);}return cub(r[0],r[1],r[2],r[3],fy);}
static inline float S(const float*M,float X,float Y){float x=X/BD,y=Y/BD;if(x<0)x=0;if(y<0)y=0;if(x>BW-2)x=BW-2;if(y>BH-2)y=BH-2;int ix=x,iy=y;float fx=x-ix,fy=y-iy;const float*q=M+(size_t)iy*BW+ix;return (q[0]*(1-fx)+q[1]*fx)*(1-fy)+(q[BW]*(1-fx)+q[BW+1]*fx)*fy;}
static inline float sm(float a,float b,float x){x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);}
#define NT 2
static void par(void(*f)(int,int,int),int n){typedef struct{void(*f)(int,int,int);int a,b,t;}J;static J j[NT];pthread_t th[NT];
 void*run(void*p){J*q=p;for(int k=q->a;k<q->b;k++)q->f(k,k,q->t);return 0;}
 for(int t=0;t<NT;t++){j[t]=(J){f,(long)n*t/NT,(long)n*(t+1)/NT,t};pthread_create(&th[t],0,run,&j[t]);}for(int t=0;t<NT;t++)pthread_join(th[t],0);}
static void detail(int y,int _,int t){for(int x=0;x<BW;x++){float X=x*BD,Y=y*BD;
  float wx=X+55*perlin(X/420,Y/420,301)+18*perlin(X/130,Y/130,303),wy=Y+55*perlin(X/420+7,Y/420,302)+18*perlin(X/130,Y/130+5,304);
  float gx=wx/DX,gy=wy/DX;float z=bic(gx,gy);float sx=(bic(gx+1.5f,gy)-bic(gx-1.5f,gy))/(3*DX),sy=(bic(gx,gy+1.5f)-bic(gx,gy-1.5f))/(3*DX);float s=sqrtf(sx*sx+sy*sy);
  float st=sm(.45f,1.35f,s);
  // ribs run down the slope: stretch the noise along the fall line
  float ux=sx/(s+.05f),uy=sy/(s+.05f);float al=wx*ux+wy*uy,ac=-wx*uy+wy*ux; (void)al;(void)ac;
  float d=st*(62*(ridged(wx/230,wy/230,6,400)-.55f)+20*(ridged(wx/64,wy/64,5,460)-.5f)+11*fbm(wx/30,wy/30,4,420))+ (1-st)*(7*fbm(wx/160,wy/160,5,440));
  B[(size_t)y*BW+x]=(z+d)*1.34f;}}
int OW=3840*2,OH=1240*2; static float HOR=700;static float camx=12.2e3,camy=250,camz=560,fovx=62,pitchPix; static float *O; static float L[3];
static void col(int c,int _,int t){
 float f=(OW/2)/tanf(fovx*M_PI/360); float sx=(c+.5f-OW/2)/f; float hor=OH-HOR/(3840*2/OW); // horizon row
 int top=OH; float dist=2600;if(camy<150)dist=fmaxf(dist,150-camy); float pz=0,pd=0; 
 while(dist<30000&&top>0){ float X=camx+sx*dist,Y=camy+dist; if(Y>BH*BD-20)break; float z=S(B,X,Y)-dist*dist/(2*6.37e6f); float row=hor-(z-camz)/dist*f; int r=(int)ceilf(row); if(r<0)r=0;
  if(r<top){ for(int y=top-1;y>=r;y--){float k=pd>0?(top-1-y+1)/(float)(top-r):1;float d=pd>0?pd+(dist-pd)*k:dist; float*o=O+((size_t)y*OW+c)*3;o[0]=d;} top=r; }
  pd=dist; dist+=dist*.00035f+.6f; }
}
static void shade(int y,int _,int t){ float f=(OW/2)/tanf(fovx*M_PI/360);
 for(int c=0;c<OW;c++){float*o=O+((size_t)y*OW+c)*3;float d=o[0];if(d<=0)continue;float sx=(c+.5f-OW/2)/f;float X=camx+sx*d,Y=camy+d;float e=d/f*1.2f;if(e<BD)e=BD;
  float gx=(S(B,X+e,Y)-S(B,X-e,Y))/(2*e),gy=(S(B,X,Y+e)-S(B,X,Y-e))/(2*e);float E=26;float Gx=(S(B,X+E,Y)-S(B,X-E,Y))/(2*E),Gy=(S(B,X,Y+E)-S(B,X,Y-E))/(2*E);
  float s=sqrtf(gx*gx+gy*gy),s2=sqrtf(Gx*Gx+Gy*Gy);float nz=1/sqrtf(1+s*s);float nx=-gx*nz,ny=-gy*nz;float z=S(B,X,Y);
  float n0=fbm(X/420,Y/420,4,640),n1=fbm(X/90,Y/90,5,600),n2=fbm(X/14,Y/14,3,620);
  float snow=1-sm(1.66f,2.42f,.34f*s+.80f*s2+.8f*n0+.55f*n1+.55f*n2); float strata=.5f+.5f*sinf(z/9+4*n1+X/900);
  float rock=.05f+.07f*(n2+.5f)*(n1+.7f);
  float alb=rock+(.86f-rock)*snow;
  float nl=nx*L[0]+ny*L[1]+nz*L[2];float sh=1;
  if(nl>0){float z0=z+3;float m=1;for(float q=8;q<5200;q*=1.085f){float zz=z0+L[2]/sqrtf(L[0]*L[0]+L[1]*L[1])*q;float k=1/sqrtf(L[0]*L[0]+L[1]*L[1]);float dh=zz-S(B,X+L[0]*k*q,Y+L[1]*k*q);float p=dh/(q*.035f+1);if(p<m){m=p;if(m<-1)break;}}sh=sm(-1,1,m);}
  else nl=0;
  float occ=sm(-260,180,z-1.34f*S(Bl,X,Y));float occ2=0;{float r=70;occ2=(S(B,X+r,Y)+S(B,X-r,Y)+S(B,X,Y+r)+S(B,X,Y-r))/4-z;occ2=1-sm(-25,60,occ2);}
  // aurora light comes from the sky behind/above: mostly the up direction, a little from the back left
  float amb=(.50f+.5f*nz)*(.35f+.65f*occ)*(.45f+.55f*occ2);
  o[0]=alb*nl*sh; o[1]=alb*amb; o[2]=d;}}
int main(int ac,char**av){for(int i=0;i<256;i++){GX[i]=cosf(i*M_PI/128);GY[i]=sinf(i*M_PI/128);}
 if(ac>1)camx=atof(av[1]);if(ac>2)camy=atof(av[2]);if(ac>3)camz=atof(av[3]);if(ac>4)fovx=atof(av[4]);if(ac>8)HOR=atof(av[8]);int sc=ac>5?atoi(av[5]):1;OW/=sc;OH/=sc;
 float az=(ac>6?atof(av[6]):-62)*M_PI/180,el=(ac>7?atof(av[7]):24)*M_PI/180;L[0]=sinf(az)*cosf(el);L[1]=-cosf(az)*cosf(el);L[2]=sinf(el);
 FILE*f=fopen("h.bin","rb");fread(h0,4,W*H,f);fclose(f);B=malloc((size_t)BW*BH*4);Bl=malloc((size_t)BW*BH*4);
 FILE*g=fopen("B.bin","rb");if(g){fread(B,4,(size_t)BW*BH,g);fclose(g);}else{par(detail,BH);g=fopen("B.bin","wb");fwrite(B,4,(size_t)BW*BH,g);fclose(g);}
 // large blur for occlusion: box at coarse grid
 {int R=34;float*t=malloc(W*H*4),*t2=malloc(W*H*4);for(int y=0;y<H;y++){double a=0;for(int x=-R;x<W;x++){if(x+R<W)a+=h0[y*W+x+R];if(x-R-1>=0)a-=h0[y*W+x-R-1];if(x>=0){int lo=x-R<0?0:x-R,hi=x+R>W-1?W-1:x+R;t[y*W+x]=a/(hi-lo+1);}}}
  for(int x=0;x<W;x++){double a=0;for(int y=-R;y<H;y++){if(y+R<H)a+=t[(y+R)*W+x];if(y-R-1>=0)a-=t[(y-R-1)*W+x];if(y>=0){int lo=y-R<0?0:y-R,hi=y+R>H-1?H-1:y+R;t2[y*W+x]=a/(hi-lo+1);}}}
  for(int y=0;y<BH;y++)for(int x=0;x<BW;x++)Bl[(size_t)y*BW+x]=t2[(y/UP)*W+x/UP];}
 O=calloc((size_t)OW*OH*3,4);par(col,OW);par(shade,OH);
 // box downsample 2x
 int w=OW/2,h=OH/2;float*R=calloc((size_t)w*h*4,4);for(int y=0;y<h;y++)for(int x=0;x<w;x++){float*r=R+((size_t)y*w+x)*4;for(int j=0;j<2;j++)for(int i=0;i<2;i++){float*o=O+((size_t)(y*2+j)*OW+x*2+i)*3;if(o[2]>0){r[0]+=o[0];r[1]+=o[1];r[2]+=o[2];r[3]+=1;}}if(r[3]>0){r[0]/=r[3];r[1]/=r[3];r[2]/=r[3];r[3]/=4;}}
 f=fopen("R.bin","wb");fwrite(&w,4,1,f);fwrite(&h,4,1,f);fwrite(R,4,(size_t)w*h*4,f);fclose(f);return 0;}
