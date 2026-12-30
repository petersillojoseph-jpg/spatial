export const vertex = `
varying vec2 vUv;
uniform float curve;
void main(){
 vUv=uv;
 vec3 p=position;p.z+=curve*4.*p.x*p.x;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`
export const fragment = `
uniform sampler2D ui,behind;
uniform vec2 screen,dim;
uniform float radius,alpha,glass,selected,videoAspect;
varying vec2 vUv;
void main(){
 vec2 q=abs((vUv-.5)*dim)-dim*.5+radius;
 float d=length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
 float aa=max(.55,fwidth(d));
 float edge=1.-smoothstep(-aa,aa,d);
 if(edge<.001) discard;
 vec2 sampleUV=vUv;
 if(videoAspect>0.){
  // Fit the entire frame when a portrait or wide preset changes the surface.
  float ratio=dim.x/(dim.y*videoAspect);
  sampleUV=(vUv-.5)*max(vec2(1.),vec2(ratio,1./ratio))+.5;
 }
 vec4 layer=texture2D(ui,sampleUV);
 vec3 color=layer.rgb;
 if(glass>.5){
  vec2 uv=gl_FragCoord.xy/screen;
  vec2 normal=(vUv-.5)*2.;
  vec3 under=textureLod(behind,uv+.009*normal,4.).rgb;
  vec3 tint=mix(vec3(.026,.035,.041),vec3(.061,.074,.083),vUv.y);
  color=mix(tint,under,.135);
  color+=vec3(.026)*pow(max(0.,vUv.y-vUv.x*.71),3.);
  color=mix(color,layer.rgb,layer.a);
 } else if(videoAspect>0.){
  // Video uploads use browser RGB. Convert before the final output transform.
  color=any(greaterThan(abs(sampleUV-.5),vec2(.5)))?vec3(.002):sRGBTransferEOTF(layer).rgb;
 } else {
  color+=vec3(.022,.024,.026)*pow(1.-vUv.x,5.)*(.4+vUv.y*.6);
 }
 float rim=smoothstep(-aa*1.85,-.1,d);
 color=mix(color,mix(vec3(.61+.36*vUv.y),vec3(.52,.99,.81),selected),rim*(.55+.35*selected));
 // Port of the Blood desk panel edge light for sample screens only.
 // Keep the live video surface and the selection indicator unchanged.
 if(glass<.5 && videoAspect==0. && selected<.5){
  float light=.55+.36*cos(4.2*(vUv.x*2.-1.));
  color+=vec3(.42,.68,1.)*light*exp(-abs(d)/max(1.,aa*2.));
 }
 gl_FragColor=vec4(color,alpha*edge);
 #include <colorspace_fragment>
}`
export const composite = `
uniform sampler2D a,b;
uniform float f,finish;
uniform vec2 texel,lighting;
uniform vec4 skyGrade,climate;
varying vec2 uv0;
void main(){
 if(finish>.5){gl_FragColor=texture2D(a,uv0);
 #include <colorspace_fragment>
 return;}
 float v=dot(uv0-.5,uv0-.5);
 float k=smoothstep(.0,1.,clamp(f*1.5-.5*v-.12,0.,1.));
 vec3 c=mix(texture2D(a,uv0).rgb,texture2D(b,uv0).rgb,k);
 float radius=(.28+smoothstep(.18,.62,uv0.y)*1.33)*texel.y*1080.;
 vec3 sum=c;
 for(int i=0;i<10;i++){
  float angle=float(i)*2.4;
  vec2 p=uv0+vec2(cos(angle),sin(angle))*sqrt(float(i)+1.)*.00042*vec2(.5625,1.)*radius;
  sum+=mix(texture2D(a,p).rgb,texture2D(b,p).rgb,k);
 }
 c=sum/11.;
 c=pow(c,vec3(.97,.965,.957));
 float spill=1.-smoothstep(.01,.44,length((uv0-vec2(.5,.19))*vec2(.9,1.2)));
 if(climate.x>.5){
   float day=skyGrade.x, dusk=skyGrade.y, fog=skyGrade.z;
   vec3 grade=mix(vec3(.095,.16,.32),vec3(1.),day);
   vec3 tint=mix(vec3(1.,.35,.14),vec3(1.,.61,.45),skyGrade.w);
   float horizon=1.-smoothstep(.0,.62,abs(uv0.y-.56));
   c*=mix(grade,tint,dusk*(.5+.5*horizon));
   c+=tint*dusk*horizon*.078;
   float billow=sin(uv0.x*10.+climate.y*.21+sin(uv0.y*7.))*sin(uv0.y*15.+climate.y*.13);
   c=mix(c,vec3(.43,.55,.66)*(.25+.75*day),fog*(.56+.44*horizon+.12*billow));
   c*=1.-.45*climate.z;
   c+=vec3(.032,.19,.41)*climate.w*spill;
 }
 c=c*(1.-lighting.x)+vec3(.68,.53,.35)*lighting.y*spill;
 gl_FragColor=vec4(c*(1.07-.76*v),1.);
 #include <colorspace_fragment>
}`
