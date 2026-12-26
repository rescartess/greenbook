/** The WebGL shader for the home page (EventHorizon.tsx). */

export const VERTEX_SHADER = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

/**
 * The black hole, seen from slightly above its disk. Uniforms: res (canvas pixels), t (seconds), o1 (the line
 * of light drawing out, 0..1), o2 (the hole opening, 0..1 with a little overshoot), zoom, spin and warp (the
 * fall), sf (stars fading in).
 *
 * Written so that no browser has to guess (27 Dec 2026, the owner's Safari showed only black): GLSL leaves
 * smoothstep() with its edges the other way round, pow() of a negative number and normalize() of a zero
 * vector undefined, and each graphics driver may answer them its own way. So: our own ss() for every
 * smoothstep, sq() for squares, and a guarded division where normalize() was. The picture is the same.
 */
export const BLACK_HOLE_SHADER = `precision highp float;
uniform vec2 res;uniform float t,o1,o2,zoom,spin,warp,sf;
float ss(float a,float b,float x){float d=b-a;d=abs(d)<1e-6?(d<0.?-1e-6:1e-6):d;x=clamp((x-a)/d,0.,1.);return x*x*(3.-2.*x);}
float sq(float x){return x*x;}
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+17.1;a*=.5;}return v;}
vec3 heat(float k){vec3 c=mix(vec3(.32,.1,.02),vec3(1.,.56,.2),ss(0.,.45,k));return mix(c,vec3(1.,.94,.84),ss(.45,1.,k));}
float star(vec2 p){vec2 g=p*70.,i=floor(g),f=fract(g)-.5;float r=h(i);if(r<.955)return 0.;vec2 o=vec2(h(i+3.1),h(i+7.7))-.5;float b=(r-.955)/.045;return b*b*ss(.12,0.,length(f-o*.6));}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*res)/min(res.x,res.y);
 float cs=cos(spin),sn=sin(spin);uv=mat2(cs,-sn,sn,cs)*uv;uv/=zoom;
 float R=.125;vec3 col=vec3(0);
 float e=max(o2,.002);vec2 eu=vec2(uv.x,uv.y/e);float er=length(eu);vec2 dir=eu/max(er,1e-4);
 float r=length(uv);
 vec2 su=uv-uv/max(r,1e-5)*(R*R*1.4/max(r,R*.9));
 float st=0.;for(int i=0;i<6;i++){st+=star(su*zoom*(1.-warp*float(i)*.07));}
 st=st/(1.+warp*3.)*ss(R*1.02,R*1.3,er);
 col+=vec3(.82,.88,1.)*st*sf;
 /* far side of the disk, bent over the top by gravity, and the thin underside image below */
 float up=max(dir.y,0.),dn=max(-dir.y,0.);
 float th=R*(.045+.5*pow(up,1.5)+.16*pow(dn,1.9));
 float rr=(er-R*1.035)/th;
 float band=ss(-.12,0.,rr)*(1.-ss(.25,1.,rr));
 float sv=fbm(vec2(er*300.+2.5*fbm(dir*2.2+t*.04),dir.x*1.6+dir.y*.9+t*.18));
 float ringI=band*(.12+1.5*sv*sv)*(.5+.5*up)*o2;
 col+=heat(clamp(ringI,0.,1.))*ringI*1.25;
 col+=vec3(1.,.9,.76)*exp(-sq((er-R*1.012)/(R*.011)))*1.3*o2;
 col+=vec3(1.,.58,.24)*exp(-max(er-R,0.)/(R*.55))*.11*o2;
 float hole=ss(R*.985,R,er);
 col*=hole;
 /* the disk itself: a tilted ring, so the near side curves in front of the hole */
 float inc=.1*clamp(o2,0.,1.2);float si=max(sin(inc),.006);
 vec2 dp=vec2(uv.x,uv.y/si);float rho=length(dp);vec2 dd=dp/max(rho,1e-4);
 float Rin=R*1.45,Rout=R*7.*o1+1e-4;float gap=ss(.15,.75,o2);
 float dm=mix(1.,ss(Rin*.96,Rin*1.06,rho),gap)*ss(Rout,Rout*.22,rho);
 float w=1.1*pow(Rin/max(rho,Rin),1.5)*t*.35;
 vec2 rd=mat2(cos(w),-sin(w),sin(w),cos(w))*dd;
 float ds=fbm(vec2(rho*95.+rd.x*3.4+fbm(rd*1.7)*1.5,rd.y*3.4));
 float dop=1.;
 float front=mix(1.,step(uv.y,0.)+(1.-step(uv.y,0.))*hole,gap);
 float diskI=dm*(.22+1.3*ds*ds)*pow(Rin/max(rho,Rin),1.9)*dop*2.6*front*(1.-ss(3.,10.,zoom));
 col+=heat(clamp(diskI,0.,1.))*diskI;
 col+=vec3(.25,.45,1.)*ss(Rout,Rin*2.,rho)*ss(Rin*1.5,Rout,rho)*exp(-abs(uv.y)/(R*.5))*.12*o1*front;
 col+=vec3(1.,.55,.22)*exp(-abs(uv.y+R*.15*si*6.)/(R*.32))*ss(Rout*1.1,0.,abs(uv.x))*.07;
 col=1.-exp(-col*1.35);
 vec2 q=(gl_FragCoord.xy-.5*res)/res.y;col*=1.-ss(.55,1.25,length(q));
 col+=(h(gl_FragCoord.xy+fract(t))-.5)/255.;
 gl_FragColor=vec4(col,1.);}`;
