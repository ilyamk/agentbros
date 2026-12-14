export const noise = `
float rnd(vec2 a){
 vec3 q=fract(vec3(a.xyx)*vec3(.1083,.0971,.1179));
 q+=dot(q,q.yzx+19.77); return fract((q.x+q.z)*q.y);
}
float ns(vec2 a){
 vec2 i=floor(a),t=fract(a); t=t*t*t*(10.+t*(6.*t-15.));
 return mix(mix(rnd(i),rnd(i+vec2(1,0)),t.x),mix(rnd(i+vec2(0,1)),rnd(i+vec2(1)),t.x),t.y);
}
`;

export const header = `#version 300 es
precision highp float;
precision highp int;
uniform float u,aspect,energy,grain,zoom,focus,seed;
uniform vec2 size;
uniform vec3 ground,body,accent;
uniform sampler2D glyph;
#define uSin sin(u)
#define wave vec2(cos(u),sin(u))
mat2 turn(float t){float c=cos(t),s=sin(t);return mat2(c,s,-s,c);}
`;
export const screen = `out vec2 uv;
void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0,1);}`;
export const screenFragment = (field: string, isType: boolean) =>
  noise +
  `
in vec2 uv;out vec4 pixel;
` +
  field +
  `
void main(){
 vec2 p=(uv-.5)*2.;
 p.x*=aspect;
 p.x-=focus*aspect*.58;
 pixel=field(p/(zoom*` +
  (isType ? "1." : "min(1.,aspect*.94+.28)") +
  `));
}`;

export const finish =
  noise +
  `
in vec2 uv;uniform sampler2D img;
out vec4 pixel;
void main(){
 vec2 st=uv-.5;
 float blur=smoothstep(.26,.55,abs(st.y+.018))*1.72;
 float glow=.37*textureLod(img,uv,2.).a+.36*textureLod(img,uv,4.).a+.33*textureLod(img,uv,6.).a;
 vec3 c=textureLod(img,uv,blur).rgb;
 c+=glow*accent*(.31+energy*.51);
 c*=1.09-.92*dot(st,st);
 c=pow(max(vec3(0.),c-.005),vec3(.86));
 c+=grain*(rnd(gl_FragCoord.xy)-.5);
 pixel=vec4(c,1.);
}`;
