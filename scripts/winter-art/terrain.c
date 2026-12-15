// Alpine range: uplift + stream-power erosion (Braun-Willett), slope limiting, then fine detail.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#define W 2048
#define H 1280
#define N (W*H)
static float h[N],t[N],U[N],K[N],A[N],len[N]; static int rcv[N],ndon[N],don[N*8],stk[N]; static unsigned char cl[N];
typedef struct{float z;int i;}Q; static Q hp[N+8]; static int hn;
static void push(float z,int i){int c=hn++;while(c>0){int p=(c-1)/2;if(hp[p].z<=z)break;hp[c]=hp[p];c=p;}hp[c].z=z;hp[c].i=i;}
static Q pop(){Q r=hp[0],l=hp[--hn];int c=0;for(;;){int k=2*c+1;if(k>=hn)break;if(k+1<hn&&hp[k+1].z<hp[k].z)k++;if(hp[k].z>=l.z)break;hp[c]=hp[k];c=k;}hp[c]=l;return r;}
static unsigned hash(int x,int y,int s){unsigned h=x*374761393u+y*668265263u+s*2147483647u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
static float grad(int ix,int iy,int s,float fx,float fy){unsigned g=hash(ix,iy,s);float a=(g&0xffff)/65536.f*6.2831853f;return cosf(a)*fx+sinf(a)*fy;}
static float perlin(float x,float y,int s){int ix=floorf(x),iy=floorf(y);float fx=x-ix,fy=y-iy;float u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10);
 float a=grad(ix,iy,s,fx,fy),b=grad(ix+1,iy,s,fx-1,fy),c=grad(ix,iy+1,s,fx,fy-1),d=grad(ix+1,iy+1,s,fx-1,fy-1);return (a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v)*1.5f;}
static float fbm(float x,float y,int o,int s){float a=.5,r=0;for(int i=0;i<o;i++){r+=a*perlin(x,y,s+i);x*=2.03;y*=2.03;a*=.5;}return r;}
static float ridged(float x,float y,int o,int s){float a=.5,r=0,w=1;for(int i=0;i<o;i++){float n=1-fabsf(perlin(x,y,s+i));n*=n;n*=w;w=n*1.6f;if(w>1)w=1;r+=a*n;x*=2.07;y*=2.07;a*=.5;}return r;}
typedef struct{float x,y,r,a;}Peak;

Peak P[]={{11.9,8.4,1.6,4.2},{4.6,8.0,1.5,2.7},{8.3,9.8,1.3,.7},{14.9,8.6,.9,1.9},{16.8,10.2,1.2,1.3},{19.6,8.8,1.4,3.0},{23.4,7.4,1.8,1.5},{1.4,9.0,1.8,1.7},{13.8,11.4,1.6,.8},{9.6,12.2,2.2,.6}};
static void fields(int w,int hh,float dx){for(int y=0;y<hh;y++)for(int x=0;x<w;x++){int i=y*w+x;float X=x*dx/1000,Y=y*dx/1000;
  float wx=X+1.3f*fbm(X*.35f,Y*.35f,4,11),wy=Y+1.3f*fbm(X*.35f+9,Y*.35f,4,23);
  float u=.15f+.10f*fbm(X*.3f,Y*.3f,3,5);
  for(int k=0;k<10;k++){float ex=wx-P[k].x,ey=(wy-P[k].y)*.9f;float d=sqrtf(ex*ex+ey*ey)/P[k].r;u+=P[k].a*expf(-powf(d,1.15f));}
  float front=(Y-2.6f)/3.6f;front=front<0?0:front>1?1:front; u*=.07f+.93f*front*front*(3-2*front);
  U[i]=u<.03f?.03f:u; K[i]=1.f+.7f*fbm(X*1.1f,Y*1.1f,5,77);}}
int main(){int dxs[8]={1,1,0,-1,-1,-1,0,1},dys[8]={0,1,1,1,0,-1,-1,-1};
 int w=256,hh=160;float dx=96; int its[4]={160,60,30,14};
 for(int i=0;i<w*hh;i++){float X=(i%w)*dx/1000,Y=(i/w)*dx/1000;h[i]=60+40*fbm(X*1.2f,Y*1.2f,4,41)+Y*8;}
 for(int lv=0;lv<4;lv++){ int n0=w*hh; fields(w,hh,dx); fprintf(stderr,"level %d %dx%d\n",lv,w,hh);
 for(int it=0;it<its[lv];it++){
  // priority flood with a tiny slope: every cell drains to the edge
  memset(cl,0,n0);hn=0;
  for(int x=0;x<w;x++){push(h[x],x);cl[x]=1;int j=(hh-1)*w+x;push(h[j],j);cl[j]=1;}
  for(int y=1;y<hh-1;y++){push(h[y*w],y*w);cl[y*w]=1;int j=y*w+w-1;push(h[j],j);cl[j]=1;}
  int n=0; for(int i=0;i<n0;i++){rcv[i]=i;len[i]=dx;}
  while(hn){Q q=pop();stk[n++]=q.i;int x=q.i%w,y=q.i/w;for(int d=0;d<8;d++){int X=x+dxs[d],Y=y+dys[d];if(X<0||Y<0||X>=w||Y>=hh)continue;int j=Y*w+X;if(cl[j])continue;cl[j]=1;if(h[j]<=q.z)h[j]=q.z+dx*.0015f;push(h[j],j);}}
  // steepest receiver (stack order = height order, so receivers come first)
  for(int y=1;y<hh-1;y++)for(int x=1;x<w-1;x++){int i=y*w+x;float best=0;for(int d=0;d<8;d++){int j=i+dxs[d]+dys[d]*w;float L=(d&1)?1.41421f:1;float s=(h[i]-h[j])/L*(1+.25f*((hash(x,y,d+it*8)&255)/255.f-.5f));if(s>best){best=s;rcv[i]=j;len[i]=L*dx;}}}
  for(int i=0;i<n0;i++)A[i]=dx*dx; for(int q=n0-1;q>=0;q--){int i=stk[q];if(rcv[i]!=i)A[rcv[i]]+=A[i];}
  for(int q=0;q<n0;q++){int i=stk[q],r=rcv[i];if(r==i)continue;
   float F=K[i]*powf(A[i],.45f)/len[i]*.5f; float nh=(h[i]+U[i]*112*.5f+F*h[r])/(1+F);
   float ms=.95f+.9f*(K[i]-.75f)+.00022f*h[i];ms=ms<.75f?.75f:ms>2.3f?2.3f:ms; if(nh-h[r]>ms*len[i])nh=h[r]+ms*len[i]; h[i]=nh;}
  memcpy(t,h,n0*4);for(int y=1;y<hh-1;y++)for(int x=1;x<w-1;x++){int i=y*w+x;h[i]+=.03f*(t[i-1]+t[i+1]+t[i-w]+t[i+w]-4*t[i]);}
 }
 if(lv<3){int W2=w*2,H2=hh*2;memcpy(t,h,n0*4);for(int y=0;y<H2;y++)for(int x=0;x<W2;x++){float fx=(x-.5f)/2,fy=(y-.5f)/2;if(fx<0)fx=0;if(fy<0)fy=0;int ix=fx,iy=fy;if(ix>w-2)ix=w-2;if(iy>hh-2)iy=hh-2;fx-=ix;fy-=iy;float*q=t+iy*w+ix;
   h[y*W2+x]=(q[0]*(1-fx)+q[1]*fx)*(1-fy)+(q[w]*(1-fx)+q[w+1]*fx)*fy + dx*.12f*perlin(x*.31f,y*.31f,200+lv);}w=W2;hh=H2;dx/=2;}
 }
 float mx=0;int mi=0;for(int i=0;i<N;i++)if(h[i]>mx){mx=h[i];mi=i;} fprintf(stderr,"max %f at %f,%f km dx %f\n",mx,mi%W*dx/1000,mi/W*dx/1000,dx);
 FILE*f=fopen("h.bin","wb");fwrite(h,4,N,f);fclose(f);return 0;}
