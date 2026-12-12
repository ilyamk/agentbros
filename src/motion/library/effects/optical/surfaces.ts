/** Each field returns display colour and a separate, authored light mask for the finishing pass. */
export const fabric = `
float drape(vec2 p){
 p=turn(-.79+.11*sin(u))*p;
 float pleat=4.05*p.x+1.02*sin(1.53*p.y+u)+.75*cos(p.x*2.+p.y*2.1-u);
 float f=pleat+.56*sin(pleat+u+.45*p.y);
 return .31*sin(f)+.08*cos(2.*f+.4*uSin)+.035*sin(8.*p.y+f*2.+u);
}
vec4 field(vec2 p){
 p+=.2*wave+seed*.003;
 float h=drape(p),e=.0015;
 vec2 g=vec2(drape(p+vec2(e,0)),drape(p+vec2(0,e)))-h;
 vec3 n=normalize(vec3(-g/e,1.));
 vec3 l=normalize(vec3(.52*sin(u)-.48,.41+.24*cos(u),1.));
 float diffuse=.5+.5*dot(n,l);
 vec3 t=normalize(cross(n,vec3(.42,-.87,.06)));
 float silk=pow(max(0.,1.-pow(abs(dot(t,l)),1.55)),5.)*pow(diffuse,4.);
 float sheen=pow(1.-n.z,2.);
 float weave=sin(830.*p.x+40.*h)*sin(766.*p.y-40.*h);
 float light=.12+.87*diffuse*diffuse+.67*h;
 vec3 c=mix(ground,body,clamp(light,0.,1.));
 c*=.62+.38*diffuse+.045*weave;
 c+=accent*(silk*(.3+.58*energy)+.23*sheen)*(.85+.25*h);
 return vec4(c,silk*.32);
}`;

// Midpoint backtracing through a divergence-free flow. Each streamline starts from the current frame.
export const liquid = `
vec2 velocity(vec2 p,float s){
 vec2 q=p*2.45+vec2(cos(s),sin(s));
 vec2 v=vec2(cos(q.y)*sin(q.x),-cos(q.x)*sin(q.y));
 vec2 d=p-vec2(.33*cos(s),.42*sin(s));
 return v*.55+vec2(-d.y,d.x)*1.9/(.49+dot(d,d));
}
vec4 field(vec2 p){
 vec2 q=p+seed*.002;
 const int steps=24;
 float dt=(.68+1.02*energy)/float(steps);
 for(int i=0;i<steps;i++){
  float s=u-float(i)*dt;
  vec2 mid=q-.5*dt*velocity(q,s);
  q-=dt*velocity(mid,s-.5*dt);
 }
 float a=ns(1.48*q+.3*wave);
 float b=ns(q*4.1+1.6*a+7.);
 float surface=.66*a+.25*b+.09*ns(13.*q+3.*b);
 float d=surface+.045*sin(55.*surface)-.5;
 float fw=max(fwidth(surface),.0001);
 float edge=abs(fract(8.5*surface)-.5);
 float vein=1.-smoothstep(.013,.044+3.*fw,edge);
 float pool=smoothstep(.475,.6,surface);
 vec3 c=mix(ground,body,.065+pool*(.45+.46*b)+.16*surface);
 float glint=pow(.5+.5*cos(72.*surface+1.65*sin(12.*surface)+u),8.);
 float metal=exp(-abs(d)*39.)+.51*vein+.14*glint;
 c+=accent*metal*(.48+.57*b)+.09*body*cos(170.*surface);
 return vec4(c,metal*.4);
}`;

// Dispersive arcs from a family of warped annular lenses.
export const optics = `
vec3 lens(vec2 p,float s){
 vec3 sum=vec3(0.);
 for(int i=0;i<6;i++){
  float k=float(i),phi=.13*k+.34*sin(s+.26*k);
  vec2 q=turn(phi)*p+vec2(-.34,.27*sin(s+.12*k));
  q.y+=.42*sin(q.x*1.6-.26*k+s);
  float r=length(q*vec2(.63,1.16));
  float dist=r-(.53+k*.044);
  float side=clamp(q.x+.63,.0,1.);
  vec3 d=abs(dist+vec3(-1.,0.,1.)*(.006+.032*side));
  float strength=.25+.75*pow(.5+.5*cos(k*.92-s*2.+2.*q.x),3.);
  sum+=strength*(.53*exp(-d*99.)+.11*exp(-d*14.));
 }
 return sum;
}
vec4 field(vec2 p){
 vec3 c=lens(p,u+seed*.04);
 float peak=max(c.r,max(c.g,c.b));
 vec3 tint=mix(body,accent,smoothstep(-.95,1.1,p.x+.4*cos(u)));
 vec3 colour=ground+(tint+.45)*c*(.56+.97*energy)+.15*body*exp(-abs(p.y+.22*sin(p.x+u))*3.);
 return vec4(colour,.9*peak);
}`;

export const atmosphere = `
vec4 field(vec2 p){
 vec3 col=ground;
 vec3 dir=normalize(vec3(p,1.38));
 float light=0.;
 for(int j=0;j<32;j++){
  float d=1.1+.165*float(j);
  vec3 pos=dir*d;
  vec2 q=vec2(pos.x+.39*pos.y,d*.49)+seed*.005;
  float curtain=ns(q*.8+.37*wave);
  float v=pos.y-.39*sin(pos.x*1.38+d*.89+u)*.98+.32-.97*curtain;
  float ray=ns(vec2(q.x*6.+1.1*sin(u+q.y),q.y*2.4+.13*pos.y));
  float power=exp(-abs(v)*mix(2.,8.,step(v,0.)))*(.25+ray*ray)*smoothstep(.2,.72,curtain);
  light+=power*.08;
  col+=mix(body,accent,smoothstep(-.2,.88,.63-v))*power*(.062+.13*energy);
 }
 vec2 stars=p*109.;
 float dust=smoothstep(.984,1.,rnd(floor(stars)))*exp(-81.*dot(fract(stars)-.5,fract(stars)-.5));
 col+=accent*dust*.67;
 return vec4(col,light*.48);
}`;

export const type = `
float mask(vec2 pos){return texture(glyph,pos).r;}
vec4 field(vec2 p){
 vec2 v=vec2(.5)+p*vec2(.5/aspect,.5);
 float edge=mask(v);
 vec2 stepUV=vec2(.003/aspect,.003);
 vec2 grad=vec2(mask(v+vec2(stepUV.x,0))-mask(v-vec2(stepUV.x,0)),mask(v+vec2(0,stepUV.y))-mask(v-vec2(0,stepUV.y)));
 vec3 n=normalize(vec3(-1.4*grad,1.));
 float stripe=sin(3.4*p.x+1.7*p.y-u+.24*sin(6.*p.y+u)+seed*.04);
 float metal=pow(.5+.5*stripe,6.);
 float brushing=ns(vec2(p.x*1.5,p.y*480.));
 vec3 fill=mix(body,accent,.21+.22*brushing+metal*.62)*(.74+.23*stripe);
 float rim=dot(n,normalize(vec3(.5*cos(u),.56,.48)));
 fill+=accent*(.42*rim-.19+.35*energy*metal);
 vec3 col=mix(ground*(1.+metal),fill,edge);
 return vec4(col,edge*metal*.32);
}`;
