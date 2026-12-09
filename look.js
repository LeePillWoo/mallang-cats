// One flat-toon material for everything (cats, props, floor): two tones with a warm shadow side,
// soft cast shadows, and the late-afternoon window light falling across the room.
import * as T from 'three';
export const SUN=new T.Vector3(-.5,.75,-.45).normalize(); // direction toward the sun
// Each room sets these (room.js): the room's own light (uAmb), what the window beam adds (uBeam, uSunAmt), a warm lamp (uLampC within uLampR of uLampP) and the glow in the air (uHazeC).
export const shared={uT:{value:0},uSunDir:{value:SUN},uWinO:{value:new T.Vector2(-7.2,-6.4)},uSunAmt:{value:1},uAmb:{value:new T.Vector3(.86,.79,.79)},uBeam:{value:new T.Vector3(.62,.44,.20)},
 uLampP:{value:new T.Vector3()},uLampC:{value:new T.Vector3()},uLampR:{value:1},uHazeC:{value:new T.Vector3(1,.74,.40)}};
const SUN_GLSL=`
uniform float uT,uSunAmt,uLampR;uniform vec3 uSunDir,uAmb,uBeam,uLampP,uLampC,uHazeC;uniform vec2 uWinO;
// Two windows side by side, projected on the floor along the low sun: each 2 panes across and 3 along, the frame's shadow between them.
// The outer edge of each is a curtain that sways a little; edges blur with distance from the window.
float sunPatch(vec3 w){vec2 p=w.xz-uSunDir.xz/uSunDir.y*w.y,g=normalize(-uSunDir.xz),d=p-uWinO;
 float a=dot(d,g),b=dot(d,vec2(-g.y,g.x));b-=5.9*step(2.95,b);
 float e=.045+.014*max(a,0.),sway=sin(uT*.35+a*.5)*.06,bb=abs(b+sway*.3);
 float across=smoothstep(.11-e,.11+e,bb)*(1.-smoothstep(2.05-e,2.05+e,bb+(b>0.?sway*1.5+.12*sin(a*1.7+uT*.5):0.)));
 float f=mod(a,4.2),along=smoothstep(.13-e,.13+e,f)*(1.-smoothstep(4.07-e,4.07+e,f))*step(0.,a)*(1.-smoothstep(12.4,12.6,a));
 return across*along*uSunAmt;}
// The same light as a soft glow hanging in the air (no frame lines): what a bloom would add around the beam.
float sunHaze(vec3 w){vec2 p=w.xz-uSunDir.xz/uSunDir.y*w.y,g=normalize(-uSunDir.xz),d=p-uWinO;
 float a=dot(d,g),b=dot(d,vec2(-g.y,g.x));b-=5.9*step(2.95,b);
 return (1.-smoothstep(1.2,2.9,abs(b)))*smoothstep(-2.,2.,a)*(1.-smoothstep(9.,14.5,a))*uSunAmt;}`;
// Same pattern on the CPU, for the dust that only glints inside the beam.
export function sunPatch(x,y,z,t){const k=1/SUN.y,px=x-SUN.x*k*y,pz=z-SUN.z*k*y,gl=Math.hypot(SUN.x,SUN.z),gx=-SUN.x/gl,gz=-SUN.z/gl,dx=px-shared.uWinO.value.x,dz=pz-shared.uWinO.value.y;
 let b=dx*-gz+dz*gx;if(b>2.95)b-=5.9;b=Math.abs(b);const a=dx*gx+dz*gz,f=((a%4.2)+4.2)%4.2;return a>0&&a<12.5&&b>.11&&b<2.05&&f>.13&&f<4.07?1:0;}
const VERT=`
#include <common>
#include <color_pars_vertex>
#include <shadowmap_pars_vertex>
uniform float uOutline;varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying vec3 vW;
void main(){vUv=uv;
#include <color_vertex>
#include <beginnormal_vertex>
#include <defaultnormal_vertex>
#include <begin_vertex>
transformed+=normal*uOutline;
#include <project_vertex>
#include <worldpos_vertex>
#include <shadowmap_vertex>
vN=normalize(transformedNormal);vV=-mvPosition.xyz;vW=(modelMatrix*vec4(transformed,1.)).xyz;}`;
const FRAG=`
#include <common>
#include <packing>
#include <color_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform sampler2D map,face;uniform float uMap,uFace,uSpec,uUseFlat,uFur;uniform vec3 uShade,uFlat,uColor;uniform vec2 uRep;
varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying vec3 vW;
${SUN_GLSL}
// Fur for the rugs and blankets (uFur = how much): fine strands in world space, lying in a slowly turning direction, so the pile looks combed by hand,
// and a soft sheen where the surface turns away from the camera (rims, the puffy squares' edges): velvet, not plastic. A few noise lookups a pixel, no texture.
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
void main(){
 vec3 base=uColor;
#ifdef USE_COLOR
 base*=vColor.rgb;
#endif
 if(uMap>.5)base*=texture2D(map,vUv*uRep).rgb;
 // The face (eyes, brows, mouth) is drawn by the game into a canvas that covers the middle of the head texture.
 vec2 f=(vUv-.25)*2.;if(uFace>.5&&f.x>0.&&f.y>0.&&f.x<1.&&f.y<1.){vec4 o=texture2D(face,f);base=mix(base,o.rgb,o.a);}
 vec3 n=normalize(vN),l=directionalLights[0].direction,v=normalize(vV);
 if(uFur>0.){vec2 q=vW.xz+(vec2(vn(vW.xz*1.7),vn(vW.xz*1.7+7.))-.5)*.3; // combed one way (corner to corner), gently wavy
  float f=vn(vec2(q.x+q.y,q.x-q.y)*vec2(6.,44.))*.45+vn(q*30.)*.35+vn(q*6.)*.2;base*=1.+uFur*(.34*f-.17);}
 float lit=smoothstep(.02-.4*uFur,.10+.1*uFur,dot(n,normalize(l+vec3(0.,.55,0.))))*getShadowMask(); // the toon terminator sits lower than the real sun, so round bodies keep a broad lit top (fur: a soft wrap, no hard dark rim)
 vec3 col=mix(base*uShade,base,lit);
 float lamp=pow(max(0.,1.-distance(vW,uLampP)/uLampR),2.);
 col=col*uAmb+col*uBeam*sunPatch(vW)*lit+col*uLampC*lamp*(.55+.45*lit); // the room's own light, the beam where the window lets it in, and the lamp's warm pool
 col+=uSpec*pow(max(dot(n,normalize(l+v)),0.),50.);
 if(uFur>0.)col=mix(col,col*1.12+vec3(.05,.045,.04),uFur*pow(1.-clamp(n.z,0.,1.),1.5));
 if(uUseFlat>.5)col=uFlat;
 gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}`;
const lin=c=>{const k=new T.Color(c);return new T.Vector3(k.r,k.g,k.b);};
export function softMat({kind='prop',color='#ffffff',map=null,vcol=false,shade=[.80,.62,.55],outline=0,ink='#5b2b3a',face=null,rep=[1,1],fur=0}={}){
 const u=T.UniformsUtils.merge([T.UniformsLib.lights,{}]);
 const tint=kind==='cloth'?[.72,.58,.62]:kind==='ink'?[1,1,1]:kind==='gold'?[.78,.6,.42]:shade;
 Object.assign(u,shared,{map:{value:map},face:{value:face},uMap:{value:map?1:0},uFace:{value:face?1:0},uRep:{value:new T.Vector2(...rep)},uSpec:{value:{skin:.25,gold:.5}[kind]||0},
  uShade:{value:new T.Vector3(...tint)},uColor:{value:lin(color)},uFlat:{value:lin(ink)},uUseFlat:{value:outline?1:0},uOutline:{value:outline},uFur:{value:fur}});
 return new T.ShaderMaterial({uniforms:u,vertexShader:VERT,fragmentShader:FRAG,lights:true,vertexColors:vcol,toneMapped:false,side:outline?T.BackSide:T.FrontSide});
}
// Inverted hull sharing the mesh's geometry: an even, bold outline that follows every deformation.
export function addOutline(mesh,w=.024,ink){const o=new T.Mesh(mesh.geometry,softMat({outline:w,ink}));o.raycast=()=>{};o.userData.outline=true;mesh.add(o);return o;}
// A sheet of warm air over the room that glows where the beam passes. Additive, never written to depth.
export function hazeMat(){return new T.ShaderMaterial({uniforms:shared,transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,toneMapped:false,
 vertexShader:`varying vec3 vW;void main(){vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
 fragmentShader:`varying vec3 vW;${SUN_GLSL}\nvoid main(){float h=sunHaze(vW)*(.85+.15*sin(uT*.23));gl_FragColor=vec4(uHazeC*h*.10,1.);}`});}
export const mesh=(geo,opt,shadow=true)=>{const m=new T.Mesh(geo,softMat(opt));m.castShadow=shadow;m.receiveShadow=true;return m;};
