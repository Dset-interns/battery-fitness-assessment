// The picture behind the home page, as a program for the phone's graphics chip: a ribbon of light, and in front of it
// a fine screen of dots. Both look up the same force, so they move each other: the finger bends the ribbon, the bent
// light swells the dots, and the wave running through the dots pushes the ribbon along. Own design.
import { MAX_WAVES } from "./lightForces.js";

/** From one dot to the next, px on the page. */
export const DOT_PX = 4;

export const VERTEX = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

export const FRAGMENT = `precision highp float;
uniform vec2 size;            // the page, px
uniform float scale;          // screen points for one px
uniform sampler2D light;      // red: the ribbon, green: how bright this part of it is, blue: how clear the dots are
uniform vec3 finger;          // x, y, how hard it pulls
uniform vec2 speed;           // of the ribbon under the finger, px/s
uniform vec4 waves[${MAX_WAVES}];  // x, y, age, power
uniform vec3 top, low, side, quiet, bright, shine, gap, dot_;   // colours, in OKLab
uniform vec4 much;            // side, quiet, bright, shine
uniform vec2 dots;            // gap, dot
float ease(float a,float b,float t){t=clamp((t-a)/(b-a),0.,1.);return t*t*t*(t*(t*6.-15.)+10.);}
vec3 toScreen(vec3 c){
  float l=c.x+.3963377774*c.y+.2158037573*c.z;
  float m=c.x-.1055613458*c.y-.0638541728*c.z;
  float s=c.x-.0894841775*c.y-1.2914855480*c.z;
  l*=l*l;m*=m*m;s*=s*s;
  vec3 r=vec3(
    4.0767416621*l-3.3077115913*m+.2309699292*s,
    -1.2684380046*l+2.6097574011*m-.3413193965*s,
    -.0041960863*l-.7034186147*m+1.7076147010*s);
  r=clamp(r,0.,1.);
  return mix(12.92*r,1.055*pow(max(r,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,r));
}
// xy: where the light seen at q really comes from; z: how much the dots are lifted there
vec3 force(vec2 q){
  vec2 d=q-finger.xy;
  float near=exp(-dot(d,d)/16900.);
  vec2 from=q+d*near*finger.z*.62-speed*near*.10;
  float lift=near*max(finger.z,0.)*.55;
  for(int i=0;i<${MAX_WAVES};i++){
    vec4 w=waves[i];
    if(w.w<=0.)continue;
    vec2 e=q-w.xy;
    float r=length(e),x=(r-20.-330.*w.z)/(26.+34.*w.z),a=exp(-x*x)*exp(-w.z*2.4)*w.w;
    from-=e/max(r,1.)*a*30.;
    lift+=a*.75;
  }
  return vec3(from,lift);
}
void main(){
  vec2 q=vec2(gl_FragCoord.x,size.y*scale-gl_FragCoord.y)/scale;
  vec3 f=force(q);
  vec2 u=f.xy/size;
  vec3 s=texture2D(light,clamp(u,0.,1.)).rgb;
  float edge=ease(0.,.07,q.y/size.y);
  float a=clamp(s.r+f.z*.13,0.,1.)*edge;
  vec3 c=mix(top,low,ease(-.03,1.03,q.y/size.y));
  vec2 g=vec2(u.x+.05,(u.y-.36)*2.0555);
  c=mix(c,side,exp(-g.x*g.x/.36-g.y*g.y/.25)*much.x*edge);
  c=mix(c,quiet,a*(1.-s.g)*much.y);
  c=mix(c,bright,a*s.g*much.z);
  c=mix(c,shine,a*a*a*s.g*much.w);
  // the dot this point belongs to asks for the force at its own middle, and steps aside with it
  vec2 mid=(floor(q/${DOT_PX}.)+.5)*${DOT_PX}.;
  vec3 h=force(mid);
  vec3 k=texture2D(light,clamp(h.xy/size,0.,1.)).rgb;
  vec2 away=clamp((mid-h.xy)*.05,-.7,.7);
  float r=length(q-mid-away),grow=1.+min(h.z,1.)*.38;
  float clear_=clamp(k.b+h.z*.55,0.,1.)*edge;
  float hole=ease(.87*grow,2.07*grow,r)*dots.x*clear_;
  float spot=(1.-ease(.53*grow,1.4*grow,r))*(dots.y+h.z*.12)*clear_;
  c=mix(mix(c,gap,hole),dot_,spot);
  float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
  gl_FragColor=vec4(toScreen(c)+grain/170.,1.);
}`;
