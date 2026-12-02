// One flat-toon material for everything (cats, props, floor): two tones with a warm shadow side,
// soft cast shadows, and the late-afternoon window light falling across the room.
import * as T from 'three';
export const SUN=new T.Vector3(-.5,.75,-.45).normalize(); // direction toward the sun
export const shared={uT:{value:0},uSunDir:{value:SUN},uWinO:{value:new T.Vector2(-7.2,-6.4)},uSunAmt:{value:1}};
const SUN_GLSL=`
uniform float uT,uSunAmt;uniform vec3 uSunDir;uniform vec2 uWinO;
// Window panes projected on the floor along the sun: 2 across, 3 along, the right edge softened by a swaying curtain.
float sunPatch(vec3 w){vec2 p=w.xz-uSunDir.xz/uSunDir.y*w.y,g=normalize(-uSunDir.xz),d=p-uWinO;
 float a=dot(d,g),b=dot(d,vec2(-g.y,g.x)),e=.05+.012*max(a,0.),sway=sin(uT*.35+a*.5)*.06,bb=abs(b+sway*.3);
 float across=smoothstep(.10-e,.10+e,bb)*(1.-smoothstep(2.05-e,2.05+e,bb+(b>0.?sway*1.5+.12*sin(a*1.7+uT*.5):0.)));
 float f=mod(a,3.6),along=smoothstep(.12-e,.12+e,f)*(1.-smoothstep(3.48-e,3.48+e,f))*step(0.,a)*(1.-smoothstep(10.6,10.8,a));
 return across*along*uSunAmt;}`;
// Same pattern on the CPU, for the dust that only glints inside the beam.
export function sunPatch(x,y,z,t){const k=1/SUN.y,px=x-SUN.x*k*y,pz=z-SUN.z*k*y,gl=Math.hypot(SUN.x,SUN.z),gx=-SUN.x/gl,gz=-SUN.z/gl,dx=px-shared.uWinO.value.x,dz=pz-shared.uWinO.value.y;
 const a=dx*gx+dz*gz,b=Math.abs(dx*-gz+dz*gx),f=((a%3.6)+3.6)%3.6;return a>0&&a<10.7&&b>.1&&b<2.05&&f>.12&&f<3.48?1:0;}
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
uniform sampler2D map,face;uniform float uMap,uFace,uSpec,uUseFlat;uniform vec3 uShade,uFlat,uColor;uniform vec2 uRep;
varying vec2 vUv;varying vec3 vN;varying vec3 vV;varying vec3 vW;
${SUN_GLSL}
void main(){
 vec3 base=uColor;
#ifdef USE_COLOR
 base*=vColor.rgb;
#endif
 if(uMap>.5)base*=texture2D(map,vUv*uRep).rgb;
 // The face (eyes, brows, mouth) is drawn by the game into a canvas that covers the middle of the head texture.
 vec2 f=(vUv-.25)*2.;if(uFace>.5&&f.x>0.&&f.y>0.&&f.x<1.&&f.y<1.){vec4 o=texture2D(face,f);base=mix(base,o.rgb,o.a);}
 vec3 n=normalize(vN),l=directionalLights[0].direction,v=normalize(vV);
 float lit=smoothstep(.02,.10,dot(n,normalize(l+vec3(0.,.55,0.))))*getShadowMask(); // the toon terminator sits lower than the real sun, so round bodies keep a broad lit top
 vec3 col=mix(base*uShade,base,lit);
 col=col*vec3(.93,.88,.86)+col*vec3(.46,.33,.14)*sunPatch(vW)*lit; // room shade, plus the beam where the sun reaches
 col+=uSpec*pow(max(dot(n,normalize(l+v)),0.),50.);
 if(uUseFlat>.5)col=uFlat;
 gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}`;
const lin=c=>{const k=new T.Color(c);return new T.Vector3(k.r,k.g,k.b);};
export function softMat({kind='prop',color='#ffffff',map=null,vcol=false,shade=[.80,.62,.55],outline=0,ink='#5b2b3a',face=null,rep=[1,1]}={}){
 const u=T.UniformsUtils.merge([T.UniformsLib.lights,{}]);
 const tint=kind==='cloth'?[.72,.58,.62]:kind==='ink'?[1,1,1]:kind==='gold'?[.78,.6,.42]:shade;
 Object.assign(u,shared,{map:{value:map},face:{value:face},uMap:{value:map?1:0},uFace:{value:face?1:0},uRep:{value:new T.Vector2(...rep)},uSpec:{value:{skin:.25,gold:.5}[kind]||0},
  uShade:{value:new T.Vector3(...tint)},uColor:{value:lin(color)},uFlat:{value:lin(ink)},uUseFlat:{value:outline?1:0},uOutline:{value:outline}});
 return new T.ShaderMaterial({uniforms:u,vertexShader:VERT,fragmentShader:FRAG,lights:true,vertexColors:vcol,toneMapped:false,side:outline?T.BackSide:T.FrontSide});
}
// Inverted hull sharing the mesh's geometry: an even, bold outline that follows every deformation.
export function addOutline(mesh,w=.024,ink){const o=new T.Mesh(mesh.geometry,softMat({outline:w,ink}));o.raycast=()=>{};o.userData.outline=true;mesh.add(o);return o;}
export const mesh=(geo,opt,shadow=true)=>{const m=new T.Mesh(geo,softMat(opt));m.castShadow=shadow;m.receiveShadow=true;return m;};
