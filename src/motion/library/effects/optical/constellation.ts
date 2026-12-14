export const particleVertex = `
layout(location=0) in uvec4 randoms;
out vec3 hue;
out float strength;
void main(){
 vec4 s=vec4(randoms>>8u)*(1./16777216.);
 float angle=s.x*6.283185;
 float radius=.09+1.52*pow(s.y,.76);
 float phase=angle+1.3*uSin+2.3*radius+.32*sin(angle*3.+4.8*radius+u);
 float ripple=.13*sin(phase*3.-radius*4.+u);
 float w=(s.z-.5)*(.6-abs(s.w-.5))*(.27+energy*.64);
 vec3 p=vec3(radius*cos(phase),w+ripple,radius*sin(phase));
 p.y+=.19*cos(4.*radius+u);
 p.yz=turn(.34+.2*uSin)*p.yz;
 p.xy=turn(-.51+.21*cos(u))*p.xy;
 float lens=3.9/(4.-p.z);
 float fit=min(1.,aspect*.86);
 vec2 pos=p.xy*lens*zoom*fit;
 gl_Position=vec4((pos.x+focus*.66)/aspect,pos.y,0.,1.);
 float dust=pow(s.w,16.);
 gl_PointSize=max(1.,(1.24+3.23*dust)*lens*size.y/520.);
 hue=mix(accent,body,smoothstep(.42,1.12,radius+.24*sin(phase+u)));
 strength=(.091+.47*dust+.14*pow(s.z,5.))*(1.15+.52*sin(phase*4.+u))*(.72+.37*lens);
}`;
export const particleFragment = `
in vec3 hue;in float strength;out vec4 pixel;
void main(){
 vec2 g=gl_PointCoord-.5;
 float energyAtPoint=exp(-8.5*dot(g,g))*strength;
 pixel=vec4(hue*energyAtPoint,energyAtPoint*.49);
}`;
