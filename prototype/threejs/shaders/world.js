// World directions keep the photographic light field fixed as the headset turns.
export const skyVertex = `
varying vec3 dir;
void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
export const skyFragment = `
uniform sampler2D pano;
uniform float bearing,mode,time;
varying vec3 dir;
vec3 field(vec3 d){
 vec2 uv=vec2(.5+atan(d.x,-d.z)*.15915494+bearing,.5+asin(clamp(d.y,-1.,1.))*.31831);
 return texture2D(pano,uv).rgb;
}
void main(){
 vec3 d=normalize(dir);
 vec3 c=field(d);
 if(mode==0.) c=c*1.36+vec3(.22,.225,.21);
 if(mode==1.){
   float below=-d.y-.017;
   vec2 p=d.xz/max(.013,-d.y);
   float ripple=.012*sin(57.*p.y+3.*sin(13.*p.x+time)+time)+.007*cos(23.*p.x+8.*p.y-time)+.016*sin(p.y*16.+time*1.3);
   vec3 water=field(normalize(vec3(d.x+ripple,-d.y+ripple,d.z)));
   water=mix(water*.74,vec3(.024,.145,.158),smoothstep(.0,.6,below)*.83+.12);
   c=mix(c,water,smoothstep(.0,.006,below));
 }
 if(mode==2.) c=field(normalize(vec3(d.x,d.y*.69-.015,d.z)))*vec3(.46,.56,.78);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`
