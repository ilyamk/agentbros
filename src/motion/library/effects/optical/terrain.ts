// Displaced mineral strata with screen-space contour widths.
export const terrainVertex = `

uniform int divisions;
out vec3 world;out vec3 ray;
float mountain(vec2 a){
 mat2 r=mat2(.81,.586,-.586,.81);
 vec2 p=a*.72+vec2(3.9,4.4)+seed*.009;
 vec2 q=p+vec2(ns(p),ns(p+7.3))*.54;
 float ridge=0.,mag=.67;
 for(int j=0;j<7;j++){
  float v=ns(q)-.5;ridge+=mag*(.45-sqrt(v*v+.0045));
  mag*=.392;q=r*q*2.11+6.5;
 }
 float lane=a.x-.66*a.y-.62*sin(a.y*1.3+1.);
 float crest=exp(-.71*lane*lane-.095*a.y*a.y);
 float flank=exp(-.55*pow(abs(a.x+.4*a.y+3.7),2.));
 return (ridge-.29)*(.69+.60*crest)+1.15*crest+.69*flank+.64*ns(p*.57)+.29*sin(a.x*1.4-a.y*.7)+.24*ns(p*.27);
}
void main(){
 int x=gl_VertexID%(divisions+1),y=gl_VertexID/(divisions+1);
 vec2 p=vec2((float(x)/float(divisions)-.5)*25.,5.3-24.*float(y)/float(divisions));
 world=vec3(p.x,mountain(p),p.y);
 vec3 centre=vec3(.17+focus*2.1-.37*sin(u),.81,-.86+.38*cos(u));
 vec3 eye=centre+vec3(1.87*sin(u+.5),3.56+.40*sin(u-.7),6.18+.88*cos(u));
 vec3 forward=normalize(centre-eye),side=normalize(cross(forward,vec3(0,1,0))),up=cross(side,forward);
 ray=world-eye;
 float z=dot(ray,forward);
 gl_Position=vec4(dot(ray,side)*3.165/aspect*zoom,dot(ray,up)*3.165*zoom,z*1.005-.42,z);
}`;
export const terrainFragment = `
in vec3 world;in vec3 ray;
out vec4 pixel;

float stripe(float x,float w,float px){
 float d=abs(fract(x+.5)-.5)/max(.0001,px);
 return (1.-smoothstep(w-.45,w+.55,d))*(1.-smoothstep(.42,1.05,px));
}
void main(){
 vec3 n=normalize(cross(dFdx(world),dFdy(world))); if(n.y<0.)n=-n;
 vec3 v=normalize(-ray),l=normalize(vec3(-.86,.37,-.55));
 float sun=max(0.,dot(l,n));
 vec2 p=world.xz;float h=world.y;
 float grain=ns(p*119.)-.5;
 float dist=length(ray);
 float outer=pow(1.-clamp(dot(n,v),0.,1.),3.);
 float stone=ns(p*23.+ns(p*6.));
 float shine=pow(max(dot(n,normalize(l+v)),0.),16.);

 float pulse=sin(u+1.42*p.x-.37*p.y+.46*sin(p.y*1.34));
 float hot=pow(.5+.5*pulse,12.);
 float value=h*15.5;
 float pixelw=length(vec2(dFdx(value),dFdy(value)));
 float major=stripe(value/5.,1.45,pixelw/5.);
 float line=stripe(value,.85,pixelw);
 float crest=smoothstep(.6,1.93,h);
 vec3 rock=vec3(.013,.033,.041)+vec3(.037,.098,.113)*(sun+.36*outer)*(.43+.7*crest);
 rock*=.78+.52*stone+.35*grain;
 vec3 b=body,a=accent;
 vec3 c=rock+shine*vec3(.09,.139,.15);
 c+=b*line*(.26+.45*sun+.36*outer+.19*crest)*(.68+.54*stone);
 float power=.37+.55*sun+hot*(.2+energy*2.7)+.43*outer;
 c+=a*major*power*(.51+crest*.95);
 c+=a*hot*(.11+.45*line+.33*shine)*(.22+.78*crest);
 c+=a*.11*pow(.5+.5*pulse,4.)*crest;
 float mist=smoothstep(6.1,14.,dist);
 c=mix(c,vec3(.026,.065,.098)*(.35+.65*ns(p*.33)),mist*.97);
 pixel=vec4(c+ground*.24,min(1.,major*power*.81+.34*hot*crest+.11*shine)*(1.-mist));
}`;
