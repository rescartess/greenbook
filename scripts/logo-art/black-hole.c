// Schwarzschild ray tracer (rs=1). out: float32 N*N*4 (premult linear rgb + alpha), hole mask in alpha.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
static float P[16];
static inline unsigned h(int a,int b){unsigned x=a*374761393u+b*668265263u;x=(x^(x>>13))*1274126177u;return x^(x>>16);}
static inline float hv(int a,int b){return (h(a,b)&0xffff)/65535.f;}
static float vn(float x,float y,int wrap){int i=floorf(x),j=floorf(y);float u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
 int i0=((i%wrap)+wrap)%wrap,i1=(i0+1)%wrap;
 return (hv(i0,j)*(1-u)+hv(i1,j)*u)*(1-v)+(hv(i0,j+1)*(1-u)+hv(i1,j+1)*u)*v;}
static float ss(float a,float b,float x){x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x);}
static inline float mix(float a,float b,float t){return a+(b-a)*t;}
int main(int c,char**v){
 int N=atoi(v[1]),AA=atoi(v[2]);float el=atof(v[3])*M_PI/180,rin=atof(v[4]),rmax=atof(v[5]),rmino=atof(v[6]),ext=atof(v[7]),dop=atof(v[8]),front=atof(v[9]),streak=atof(v[10]);
 float FILL=c>13?atof(v[13]):0;float cx=atof(v[11]),cy=atof(v[12]);
 float*o=calloc((size_t)N*N*4,4);float ce=cosf(el),se=sinf(el);
 #pragma omp parallel for schedule(dynamic,8)
 for(int j=0;j<N;j++)for(int i=0;i<N;i++){float R=0,G=0,B=0,A=0;
  for(int a=0;a<AA*AA;a++){
   float X=((i+(a%AA+.5f)/AA)/N*2-1)*ext+cx,Y=(1-(j+(a/AA+.5f)/AA)/N*2)*ext+cy;
   float D=40;float p[3]={X,Y*ce+D*se,-Y*se+D*ce},d[3]={0,-se,-ce};
   float hx=p[1]*d[2]-p[2]*d[1],hy=p[2]*d[0]-p[0]*d[2],hz=p[0]*d[1]-p[1]*d[0];float h2=hx*hx+hy*hy+hz*hz;
   float T=1,r_=0,g_=0,b_=0;int hole=0;
   for(int s=0;s<900;s++){float r2=p[0]*p[0]+p[1]*p[1]+p[2]*p[2],r=sqrtf(r2);
    if(r<1.01f){hole=1;break;} if(r>45&&s>20)break;
    float dt=r>14?r*.12f:fmaxf(.02f,(r-.9f)*.06f);
    float q[3]; float k=-1.5f*h2/(r2*r2*r);
    float m[3],vm[3];for(int z=0;z<3;z++){vm[z]=d[z]+k*p[z]*dt*.5f;m[z]=p[z]+d[z]*dt*.5f;}
    float m2=m[0]*m[0]+m[1]*m[1]+m[2]*m[2],mr=sqrtf(m2);k=-1.5f*h2/(m2*m2*mr);
    for(int z=0;z<3;z++){q[z]=p[z]+vm[z]*dt;d[z]+=k*m[z]*dt;}
    if(p[1]*q[1]<0){float t=p[1]/(p[1]-q[1]);float x=mix(p[0],q[0],t),z=mix(p[2],q[2],t);float rr=sqrtf(x*x+z*z);
     float cs=x/rr,fr=z/rr; // cs=+1 tail side, fr=+1 front
     float ro=mix(rmino,rmax,ss(-.25f,1.f,cs));
     if(rr>rin&&rr<ro){float phi=atan2f(z,x)/(2*M_PI)+.5f;float lr=logf(rr);
      float sw=phi+.22f*lr;
      float n=.5f*vn(sw*10,lr*26,10)+.3f*vn(sw*22,lr*60+9,22)+.2f*vn(sw*40,lr*130+31,40);
      float edge=ss(rin,rin*1.1f,rr)*(1-ss(ro*.45f,ro,rr));
      float f=powf(rin/rr,1.5f)*edge*mix(1,.25f+1.6f*n*n*1.9f,streak);
      float beta=sqrtf(.5f/(rr));float gg=sqrtf(fmaxf(0,1-1/rr))/(1-beta*cs*ce*.9f);f*=powf(gg,dop)*1.6f;
      // keep the counter of the Q open: near side fades toward the far-from-tail end
      float lf=ss(-.9f,-.45f,cs);float w=fr>0?mix(1,ss(-front,.75f,cs),ss(0,.35f,fr)):1; f*=w*(FILL>0?mix(1,lf,ss(-.85f,-.45f,fr)):1);
      float temp=f;
      float al=1-expf(-3.2f*f);
      float cr=f*1.9f, cg=f*(.30f+.72f*ss(.15f,1.25f,temp)), cb=f*(.03f+.50f*ss(.6f,1.9f,temp));
      r_+=T*cr;g_+=T*cg;b_+=T*cb;T*=1-al*.85f;}
    }
    memcpy(p,q,12);}
   if(FILL>0&&!hole){float b=sqrtf(X*X+Y*Y),ca=-X/b;float u=(b-2.6f);float f=FILL*ss(.0f,.1f,u)*expf(-u*u*9.f-u*1.2f)*ss(.55f,1.f,ca)*(.75f+.5f*vn(3,b*30,9));float tt=f;r_+=T*f*1.9f;g_+=T*f*(.30f+.72f*ss(.15f,1.25f,tt));b_+=T*f*(.03f+.5f*ss(.6f,1.9f,tt));}
   R+=r_;G+=g_;B+=b_;A+=hole?1:0;}
  float w=1.f/(AA*AA);float*e=o+4*((size_t)j*N+i);e[0]=R*w;e[1]=G*w;e[2]=B*w;e[3]=A*w;}
 fwrite(o,4,(size_t)N*N*4,stdout);return 0;}
