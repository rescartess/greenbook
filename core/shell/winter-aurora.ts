/**
 * The northern lights of the Winter design (owner request 16 Dec 2026), our own shader. Each light is a
 * curtain: a ribbon that stands on a winding line and is looked at from below, so it runs away towards the
 * horizon like in the owner's photo. The view is wide and the curtains are small, so the sky looks vast. Where it is dark the picture is see-through,
 * so the stars shine through it.
 */
export const AURORA_VERTEX = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

export const AURORA_FRAGMENT = `precision highp float;
uniform vec2 res;uniform float t;
float h1(float n){n=fract(n*.1031);n*=n+33.33;n*=n+n;return fract(n);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n1(float x){float i=floor(x),f=x-i;f=f*f*(3.-2.*f);return mix(h1(i+500.),h1(i+501.),f);}
/* One curtain along x = path(z): crisp on one side, soft on the other, with fine rays. */
float curtain(vec2 p,float x0,float bend,float fold,float w,float seed,float alt,float fine){
  float z=p.y;
  float path=x0+bend*z+fold*sin(z*.9+seed+t*.055)+fold*.42*sin(z*2.3-seed*1.7-t*.083)
    +(n1(z*1.6+seed*9.+t*.04)-.5)*fold*.8+fine*(n1(z*5.5+seed*3.-t*.09)-.5)*fold*.34;
  float d=p.x-path;
  float body=d<0.?exp(-d*d/(w*w)*26.):.62*exp(-d/w*2.6)+.38*exp(-d/w*.85);
  if(body<.004)return 0.;
  float ray=n1(z*9.+seed*31.+t*.15)*.62+n1(z*27.+seed*17.-t*.26)*.38;
  ray=.30+1.69*ray*ray;
  float breath=.72+.62*smoothstep(.2,.85,n1(z*.62+seed*5.+t*.05));
  return body*mix(1.,ray,fine*smoothstep(0.,.35,alt)*.9)*breath;
}
void main(){
  vec2 uv=(gl_FragCoord.xy-vec2(res.x*.5,0.))/res.y;
  /* on tall phone screens the same sky is shown a little wider */
  uv.x*=max(1.,.62*res.y/res.x);
  float y=uv.y-.205; /* the horizon, behind the far range */
  vec3 col=vec3(0.);
  if(y>0.){
    vec3 rd=normalize(vec3(uv.x*1.25,y*1.12+.030,.80));
    float j=h2(gl_FragCoord.xy)*.95;
    const float N=24.;
    vec3 acc=vec3(0.);
    for(float i=0.;i<N;i++){
      float a=(i+j)/N; /* 0 at the foot of a curtain, 1 at its top */
      vec2 p=rd.xz*((1.+a*a*1.15+a*.25)/rd.y)*.74;
      if(p.y>15.)continue;
      float far=exp(-p.y*.125)*smoothstep(15.,9.,p.y);
      float c1=curtain(p,.10,.15,.28,.17,1.3,a,1.)*1.12+curtain(p,.28,.14,.26,.09,1.75,a,1.)*.42;
      float c2=curtain(p,-1.15,-.22,.30,.34,4.1,a,.8)*.80;
      float c3=curtain(p,1.65,.34,.36,.30,7.7,a,.8)*.56;
      float c4=curtain(p,-.42,.02,.46,.55,2.6,a,.4)*.26;
      float v=exp(-a*2.9)*smoothstep(0.,.05,a+.015);
      vec3 tint=mix(mix(vec3(.10,1.,.62),vec3(.05,.78,.92),smoothstep(.02,.38,a)),vec3(.20,.30,.95),smoothstep(.35,1.,a));
      vec3 green=mix(vec3(.12,1.,.48),vec3(.08,.62,.66),a);
      acc+=far*v*(tint*(c1+c4)+mix(tint,green,.5)*c2+green*c3);
    }
    col=acc*(3.3/N)*smoothstep(0.,.10,y);
    col+=vec3(.010,.085,.085)*exp(-y*2.1)*(.85+.15*sin(t*.07));
  }
  col=1.-exp(-col*1.55);
  col+=(h2(gl_FragCoord.xy+7.)-.5)/255.;
  col=max(col,0.);
  /* as see-through as it is dark; light with no alpha at all is thrown away by Macs' graphics (Metal) */
  gl_FragColor=vec4(col,max(col.r,max(col.g,col.b)));
}`;
