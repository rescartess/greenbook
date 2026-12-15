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

static int OW,OH,NIGHT;static float F,HOR,CAM=12.5f,*C,*Z;static float SUN[3];
static float HG(float X,float Y){float f=sm(60,900,Y),g=sm(30,260,Y);return f*(24*pn(X/900+2.3f,Y/640+1.7f,1)+9*pn(X/420,Y/270+5,2))+g*(1.9f*pn(X/150,Y/95,3)+.5f*pn(X/60,Y/42,6)) -5.5f*sm(60,330,Y)+.20f*pn(X/34,Y/30,4);}
static float PX(float Y){return 7*sinf(Y/150)*sm(30,220,Y)+20*sinf(Y/520+.4f)*sm(160,900,Y)-1.2f;}   // the path's middle
static inline void mix3(float*a,const float*b,float k){for(int i=0;i<3;i++)a[i]+=(b[i]-a[i])*k;}
// colours in linear RGB
static float PINK[3],PALE[3],DEEP[3],GREEN[3],SAND[3],HAZE[3],AMB,DIR;
static void pal(){if(!NIGHT){float p[3]={.90f,.150f,.42f},l[3]={1.0f,.46f,.70f},d[3]={.40f,.030f,.17f},g[3]={.115f,.085f,.060f},s[3]={.80f,.60f,.56f},h[3]={.93f,.60f,.58f};memcpy(PINK,p,12);memcpy(PALE,l,12);memcpy(DEEP,d,12);memcpy(GREEN,g,12);memcpy(SAND,s,12);memcpy(HAZE,h,12);AMB=.50f;DIR=.80f;}
 else{float p[3]={.40f,.065f,.30f},l[3]={.66f,.22f,.56f},d[3]={.115f,.012f,.085f},g[3]={.022f,.022f,.030f},s[3]={.125f,.125f,.235f},h[3]={.30f,.20f,.27f};memcpy(PINK,p,12);memcpy(PALE,l,12);memcpy(DEEP,d,12);memcpy(GREEN,g,12);memcpy(SAND,s,12);memcpy(HAZE,h,12);AMB=.62f;DIR=.50f;}}
static float slopeLight(float X,float Y,float e){float gx=(HG(X+e,Y)-HG(X-e,Y))/(2*e),gy=(HG(X,Y+e)-HG(X,Y-e))/(2*e),nz=1/sqrtf(1+gx*gx+gy*gy);float l=(-gx*SUN[0]-gy*SUN[1]+SUN[2])*nz;return l<0?0:l;}
static float hazeK(float d){return (1-expf(-d/(NIGHT?6500.f:5600.f)))*(NIGHT?.62f:.72f);}
static float CZ;
static void*land(void*p){int t=(int)(long)p;for(int c=t;c<OW;c+=2){float sx=(c+.5f-OW/2)/F;int top=OH;float pd=0,d=16;
 while(d<14000&&top>0){float z=HG(sx*d,d)+ (d>330?.38f:0)-d*d/(2*6.37e6f);int r=(int)ceilf(HOR-(z-CZ)/d*F);if(r<0)r=0;
  if(r<top){for(int y=top-1;y>=r;y--){float k=pd>0?(top-y)/(float)(top-r):1,D=pd>0?pd+(d-pd)*k:d,X=sx*D,px=D/F,fp=D*D/(CAM*F); // fp: how long a pixel is on the ground
    float col[3];memcpy(col,PINK,12);
    float big=pn(X/170,D/120,21)*.5f+pn(X/60,D/46,22)*.35f; float a=1-sm(.35f,1.6f,px*3);
    float n=0,w=0;for(int o=0;o<6;o++){float s=22.f/(1<<o);float v=1-sm(s*.10f,s*.45f,fp*.35f+px);if(v<=0)break;n+=v*pn(X/s,D/(s*1.25f),30+o)*(.36f);w+=v;}
    {float gr=((hash(c>>1,y>>1,7)&0xffff)/65536.f-.5f)+.6f*((hash(c>>2,y>>1,8)&0xffff)/65536.f-.5f);n+=gr*(.95f-.62f*sm(400,4200,D));} float v=big+n; if(v>0)mix3(col,PALE,fminf(1,v*.85f)*.62f);else mix3(col,DEEP,fminf(1,-v*1.05f)*.72f);
    if(D<370)mix3(col,DEEP,.55f*(1-sm(240,370,D)));                 // between the plants near us
    float l=AMB+DIR*slopeLight(X,D,fmaxf(6,px*4)); 
    float pw=1.15f,dx=fabsf(X-PX(D)+.13f*pn(D/5,3.3f,60)); float in=1-sm(pw-fmaxf(.10f,px*.7f),pw+fmaxf(.10f,px*.7f),dx); float ed=(1-sm(pw,pw+.9f+px,dx))*(1-in);
    if(ed>0)mix3(col,GREEN,ed*.75f);
    if(in>0){float s[3];memcpy(s,SAND,12);float q=1+.16f*pn(X/.8f,D/2.2f,61)*(1-sm(.02f,.2f,px))+.10f*pn(X/3,D/8,62)-.16f*sm(.25f,.0f,fabsf(fabsf(X-PX(D))-.52f))*(1-sm(.05f,.4f,px));for(int i=0;i<3;i++)s[i]*=q;mix3(col,s,in);}
    for(int i=0;i<3;i++)col[i]*=l; mix3(col,HAZE,hazeK(D));
    float*o=C+((size_t)y*OW+c)*4;memcpy(o,col,12);o[3]=1;Z[(size_t)y*OW+c]=D;}top=r;}
  pd=d;d+=d*.0011f+.004f;}
 // a low soft range far away
 for(int y=top-1;y>=0&&y>top-400;y--){float el=(HOR-y)/F; float X=sx*30000; float h1=.0040f+.0075f*(.5f+.5f*pn(X/9000+1.7f,.5f,81))+.0022f*pn(X/2200,.5f,82)+.0007f*pn(X/600,.5f,83),h2=.0022f+.0060f*(.5f+.5f*pn(X/6500+8.7f,.5f,84))+.0016f*pn(X/1700,.5f,85);
   float h=fmaxf(h1,h2);if(el>h)break;float*o=C+((size_t)y*OW+c)*4;float A[3]={NIGHT?.055f:.47f,NIGHT?.050f:.28f,NIGHT?.10f:.44f};mix3(A,HAZE,(el<h2?.30f:.48f)+.15f*(1-el/h));memcpy(o,A,12);o[3]=1;}
 }return 0;}
typedef struct{float d,x;unsigned s;}Pl;
static int cmp(const void*a,const void*b){float x=((Pl*)a)->d,y=((Pl*)b)->d;return x<y?1:x>y?-1:0;}
static void blob(float cx,float cy,float r,const float*col,float a){int x0=floorf(cx-r),x1=ceilf(cx+r),y0=floorf(cy-r),y1=ceilf(cy+r);if(x1<0||x0>=OW||y1<0||y0>=OH)return;for(int y=y0<0?0:y0;y<=y1&&y<OH;y++)for(int x=x0<0?0:x0;x<=x1&&x<OW;x++){float dx=x+.5f-cx,dy=y+.5f-cy,q=(dx*dx+dy*dy)/(r*r);float k=r<.8f?a*r*r*1.2f:a*(1-sm(.62f,1.0f,q));if(q>1&&r>=.8f)continue;if(k>1)k=1;if(k<=0)continue;float sh=r>1.6f?1.10f-.28f*(dy/r+.5f):1;float*o=C+((size_t)y*OW+x)*4;for(int i=0;i<3;i++)o[i]+=(col[i]*sh-o[i])*k;o[3]=1;}}
static float R01(unsigned*s){*s=*s*1664525u+1013904223u;return((*s>>8)&0xffffff)/16777216.f;}
int main(int ac,char**av){for(int i=0;i<256;i++){GX[i]=cosf(i*M_PI/128);GY[i]=sinf(i*M_PI/128);}
 int sc=ac>1?atoi(av[1]):1;NIGHT=ac>2&&atoi(av[2]);OW=7680/sc;OH=1640/sc;F=(OW/2)/tanf(70*M_PI/360);HOR=OH*.135f;pal();
 float az=(NIGHT?-40:58)*M_PI/180,el=(NIGHT?30:15)*M_PI/180;SUN[0]=sinf(az)*cosf(el);SUN[1]=cosf(az)*cosf(el);SUN[2]=sinf(el);
 C=calloc((size_t)OW*OH*4,4);Z=calloc((size_t)OW*OH,4);CZ=HG(0,0)+CAM;
 pthread_t th[2];for(long t=0;t<2;t++)pthread_create(th+t,0,land,(void*)t);for(int t=0;t<2;t++)pthread_join(th[t],0);
 // plants, far to near
 float DM=380;int cap=3000000,n=0;Pl*P=malloc(sizeof(Pl)*cap);unsigned s=77;float tw=tanf(36.5f*M_PI/180);
 for(float d=15;d<DM;){float dens=d<70?15:15*70/d; float step=.25f; float wd=2*tw*d+4;int k=(int)(dens*wd*step+R01(&s));for(int i=0;i<k&&n<cap;i++){Pl q={d+R01(&s)*step,(R01(&s)-.5f)*wd,(unsigned)(R01(&s)*4e9)};P[n++]=q;}d+=step;}
 qsort(P,n,sizeof(Pl),cmp);fprintf(stderr,"%d plants\n",n);
 for(int i=0;i<n;i++){float d=P[i].d,x=P[i].x;unsigned r=P[i].s|1;float dx=fabsf(x-PX(d));if(dx<1.25f+.35f*R01(&r))continue; float patch=.5f+.5f*pn(x/5.5f,d/6.5f,91)+.25f*pn(x/1.7f,d/1.9f,92);if(patch<.06f)continue;
  float fade=1-sm(260,DM,d);if(R01(&r)>fade)continue;
  float z=HG(x,d),H=(.34f+.34f*R01(&r))*(.72f+.5f*patch)*(dx<2.4f?.62f:1);float l=AMB+DIR*slopeLight(x,d,5)*(.82f+.36f*R01(&r));float big=pn(x/170,d/120,21)*.5f+pn(x/60,d/46,22)*.35f;float hk=hazeK(d);
  float f=F/d; float sx=OW/2+x*f; int nb=d<80?11:d<150?8:d<240?6:5;
  // leaves low down
  {float g[3];memcpy(g,GREEN,12);for(int j=0;j<3;j++)g[j]*=l*1.3f;mix3(g,HAZE,hk);for(int j=0;j<2;j++)blob(sx+(R01(&r)-.5f)*.20f*f,HOR-(z+H*.28f-CZ)*f,.085f*f,g,.75f);}
  for(int j=0;j<nb;j++){float u=(j+R01(&r))/nb;float hh=H*(.34f+.66f*u),spread=.15f*(1.15f-.75f*u);float ox=(R01(&r)-.5f)*2*spread;float c[3];memcpy(c,PINK,12);float v=big*.8f+(R01(&r)-.42f)*1.1f+(u-.5f)*.9f;if(v>0)mix3(c,PALE,fminf(1,v)*.8f);else mix3(c,DEEP,fminf(1,-v)*.85f);
   float lu=l*(.50f+.62f*u);for(int q=0;q<3;q++)c[q]*=lu;mix3(c,HAZE,hk);
   blob(sx+ox*f,HOR-(z+hh-CZ)*f,(.022f+.020f*R01(&r))*f*(d>90?1.25f:1),c,.95f);}
 }
 int w=OW/2,h=OH/2;float*R=calloc((size_t)w*h*4,4);for(int y=0;y<h;y++)for(int x=0;x<w;x++){float*q=R+((size_t)y*w+x)*4;for(int j=0;j<2;j++)for(int i=0;i<2;i++){float*o=C+((size_t)(y*2+j)*OW+x*2+i)*4;for(int k=0;k<3;k++)q[k]+=o[k]*o[3];q[3]+=o[3];}if(q[3]>0)for(int k=0;k<3;k++)q[k]/=q[3];q[3]/=4;}
 FILE*fp=fopen(NIGHT?"N.bin":"D.bin","wb");fwrite(&w,4,1,fp);fwrite(&h,4,1,fp);fwrite(R,4,(size_t)w*h*4,fp);fclose(fp);return 0;}
