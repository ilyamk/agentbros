export const organic = `
float shell(vec3 x){
 x.xz=turn(.58*sin(u))*x.xz;
 x.yz=turn(.52*cos(u))*x.yz;
 float rad=length(x);
 vec3 q=x/max(rad,.001);
 float t=u+seed*.07;
 float ribs=cos(q.x*5.+sin(q.y*5.+t))*cos(4.*q.y+cos(5.*q.z-t))*sin(q.z*5.4+t);
 float base=.64+.095*ribs+.127*sin(q.y*4.6+t+q.x*2.4)*cos(q.z*5.+t)+.03*energy;
 return (rad-base)*.44;
}
vec4 field(vec2 p){
 vec3 o=vec3(.0,.0,2.6),dir=normalize(vec3(p,-2.35));
 float t=1.61,dist=2.;
 for(int i=0;i<64;i++){
   dist=shell(o+t*dir); if(dist<.00065||t>3.65)break;t+=dist;
 }
 vec3 bg=ground+body*.123*exp(-1.8*dot(p,p));
 if(dist>=.00065)return vec4(bg,0.);
 vec3 x=o+t*dir;
 vec2 e=vec2(.002,0);
 vec3 n=normalize(vec3(shell(x+e.xyy),shell(x+e.yxy),shell(x+e.yyx))-dist);
 vec3 r=reflect(dir,n);
 float edge=1.-max(0.,-dot(dir,n));
 float lambert=.5+.5*dot(n,normalize(vec3(-.62,.7,.23)));
 float nacre=sin(7.*edge+4.*x.y+2.*x.z+u);
 float striae=.5+.5*cos(200.*length(x)+sin(42.*x.y));
 float strip=exp(-abs(r.x+.45*r.y-.35)*7.)+exp(-abs(r.y-.76)*15.);
 vec3 coat=mix(body,accent,.45+.43*nacre);
 vec3 col=coat*(.12+.76*lambert+.18*striae)*(.7+.32*edge)+vec3(1.,.95,.86)*strip*(.24+.47*energy);
 col+=accent*(edge*edge*.52+.1*pow(lambert,8.));
 return vec4(col,.2*strip+.24*edge);
}`;
