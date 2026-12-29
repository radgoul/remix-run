// God's Remix, from the 2023 page (gen_2023.html, Remilia, Viral Public License).
// Seed reading, shapes, noise and shader maths are the original ones. "GAME:" marks what was added.
import * as THREE from 'three';
import tokens from './tokens.json';

export const COLORS=['0.5,1.0,1.0','0.5,1.0,0.5','1.0,0.5,0.5','0.5,1.0,1.0','1.0,0.5,1.0','1.0,1.0,0.5','1.0,1.0,0.5','1.0,0.5,1.0'].map(c=>c.split(',').map(Number));
const tbl5=[5,10,18,28,39],tbl6=[5,10,16,22,20,27],tbl7=[5,8,13,15,17,19,23],tbl3=[20,30,50];
const pop_table=[[5,8,12],[3,3,2],[1,1,1],[2,3,5],[1,1,1]];
const ss2=[2,5,3,4,0,1];
export const MOVES=['Snake','Nucleus','Complex','Ring','Standstill'];
export const SHAPES=['Sphere','Tetrahedron','Icosahedron','Dodecahedron','Cube','Octahedron'];
export function piece(n){
  const id=tokens[n-1].replace(/^0+/,''),sseg=(a,b)=>parseInt(id.substr(a,b),16);
  const rar=(a,b,t)=>{const x=sseg(a,b)%100;let y=0;for(let i=0;i<t.length;i++){y+=t[i];if(100-y<x)return i}return 2};
  const orbit=rar(20,4,tbl5);
  return {n,shape:ss2[rar(0,4,tbl6)],color:COLORS[rar(4,4,tbl7)],sky:COLORS[rar(16,4,tbl7)],orbit,count:pop_table[orbit][rar(24,4,tbl3)],ringPhi:sseg(28,4)%Math.PI,land:sseg(8,4)};
}
// ---- mountains ----
function mulberry32(a){return function(){var t=a+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function noise(w,n,rand,ar){const a=new Uint8Array(w),bl=n+1,b=new Float32Array(bl);for(let i=0;i<bl;i++)b[i]=rand();
  for(let i=0;i<w;i++){const j=i*ar+(1-ar)*w/2+w*100,p=w/n;let x=(j%p)/p;x=x*x*(3-2*x);const bi0=Math.floor(j/p)%bl,bi1=(1+Math.floor(j/p))%bl;a[i]=(b[bi0]+(x*(b[bi1]-b[bi0])))*255}return a}
export function mountains(seed,ar){const w=128,rand=mulberry32(seed),a=new Uint8Array(w);
  for(let i=0;i<6;i++){const n=Math.pow(2,i+1),x=noise(w,n,rand,ar);for(let k=0;k<w;k++)a[k]+=x[k]*(1/n)}
  const d=new Uint8Array(w*4);for(let i=0;i<w;i++){const v=a[i]>96?a[i]-96:0;d[i*4]=d[i*4+1]=d[i*4+2]=v;d[i*4+3]=255}
  const t=new THREE.DataTexture(d,w,1);t.magFilter=t.minFilter=THREE.NearestFilter;t.needsUpdate=true;return t}
// ---- shapes ----
const p=1.6180,ip=1/p;
const IN={1:[-1,-1,-1,-1,1,1,1,-1,1,1,1,-1],
 2:[-1,0,-p,0,p,-1,1,0,-p,0,p,1,p,1,0,1,0,p,-p,1,0,-p,-1,0,-1,0,p,0,-p,1,p,-1,0,0,-p,-1],
 3:[-1,1,-1,-p,0,ip,-p,0,-ip,-1,1,1,-ip,p,0,1,1,1,ip,p,0,0,ip,p,-1,-1,1,0,-ip,p,-1,-1,-1,-ip,-p,0,0,-ip,-p,0,ip,-p,1,1,-1,p,0,-ip,p,0,ip,1,-1,1,ip,-p,0,1,-1,-1],
 4:[1,1,-1,1,-1,1,1,-1,-1,1,1,1,-1,-1,-1,-1,1,-1,-1,1,1,-1,-1,1],
 5:[0,0,-1,-1,0,0,0,1,0,1,0,0,0,-1,0,0,0,1]};
const FACES={1:[1,0,2,0,1,3,3,1,2,0,3,2],
 2:[1,6,3,0,6,1,3,4,1,3,6,8,6,0,7,2,0,1,4,3,5,4,2,1,7,8,6,5,3,8,0,11,7,11,0,2,4,5,10,10,2,4,8,7,9,8,9,5,7,11,9,11,2,10,10,5,9,11,10,9],
 3:[1,0,2,0,1,3,0,3,4,4,5,6,5,4,3,5,3,7,8,3,1,3,8,7,7,8,9,8,10,11,10,8,2,2,8,1,0,10,2,10,0,12,12,0,13,0,14,13,14,0,6,6,0,4,15,5,16,5,15,14,5,14,6,9,5,7,5,9,17,5,17,16,18,8,11,8,18,17,8,17,9,19,10,12,10,19,11,11,19,18,13,19,12,19,13,14,19,14,15,19,17,18,17,19,16,16,19,15],
 4:[0,1,2,1,0,3,0,4,5,4,0,2,6,0,5,0,6,3,1,6,7,6,1,3,1,4,2,4,1,7,6,4,7,4,6,5],
 5:[0,1,2,3,0,2,1,0,4,2,1,5,3,2,5,4,0,3,5,1,4,5,4,3]};
const PTS={1:3,2:3,3:9,4:6,5:3};
export const RADIUS=[.5,.62,.86,.8,.66,.5]; // GAME: how big each shape is to the player
const geos={};
export function shapeGeo(s){if(geos[s])return geos[s];
  if(!s)return geos[0]=new THREE.PlaneGeometry(1,1);
  const f=FACES[s],v=IN[s],pos=[],nor=[],at=i=>[v[f[i]*3],v[f[i]*3+1],v[f[i]*3+2]];
  for(let i=0;i<f.length;i++){pos.push(...at(i));const k=i-i%PTS[s],[A,B,C]=[at(k),at(k+1),at(k+2)],a=A.map((x,q)=>x-B[q]),b=A.map((x,q)=>x-C[q]);
    nor.push(a[1]*b[2]-b[1]*a[2],-(a[0]*b[2]-b[0]*a[2]),a[0]*b[1]-b[0]*a[1])}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));return geos[s]=g}
export function mm(a,b){const r=new Float32Array(16);for(let i=0;i<16;i+=4)for(let j=0;j<4;j++)for(let k=0;k<4;k++)r[i+j]+=a[i+k]*b[j+k*4];return r}
export function mrx(d){const s=new Float32Array(16);s[0]=1;s[5]=Math.cos(d);s[6]=-Math.sin(d);s[9]=Math.sin(d);s[10]=Math.cos(d);s[15]=1;return s}
export function mry(d){const s=new Float32Array(16);s[0]=Math.cos(d);s[2]=Math.sin(d);s[5]=1;s[8]=-Math.sin(d);s[10]=Math.cos(d);s[15]=1;return s}

// ---- drawing ----
export const FLOOR=-3.5,TW=7/3,TD=7/12; // the original floor, measured at the size the balls use: a ball's lowest point is exactly the floor
export const HOR=22;
export const drop=d=>d>8?.00833*(d-8)*(d-8):0; // GAME: the floor bends down so its edge stays where the original's edge is
export const U={ar:{value:1},shift:{value:0},color:{value:new THREE.Vector3()},sky:{value:new THREE.Vector3()},sky2:{value:new THREE.Vector3()},mix:{value:0},land:{value:null},land2:{value:null},scroll:{value:0},holes:{value:null},camx:{value:0},dot_:{value:4}};
const raw=(o)=>new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3,uniforms:U,...o});
export const skyMat=raw({depthTest:false,depthWrite:false,
  vertexShader:`in vec3 position;out vec2 b;uniform float shift;void main(){b=vec2(position.x,position.y-shift);gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`precision highp float;in vec2 b;out vec4 o;uniform sampler2D land,land2;uniform vec3 sky,sky2;uniform float mix_;
  void main(){float t=mix(texture(land,vec2((b.x+1.)/2.,0.)).x,texture(land2,vec2((b.x+1.)/2.,0.)).x,mix_);
  if(b.y<t-.25){float m=mix(.2,.8,t-b.y);o=vec4(m,m,m,1.);return;}
  o=vec4(mix(vec3(.9),mix(sky,sky2,mix_)*.8,b.y),1.);}`.replace(/mix_/g,'mixx')});
U.mixx=U.mix;
const floorV=`in vec3 position;uniform mat4 viewMatrix,projectionMatrix;out vec3 w;void main(){w=position;float d=-position.z;float k=max(0.,d-8.);
  gl_Position=projectionMatrix*viewMatrix*vec4(position.x,position.y-.00833*k*k,position.z,1.);}`;
const cell=`uniform sampler2D holes;uniform float scroll;const float TW=${TW.toFixed(6)},TD=${TD.toFixed(6)};
  vec2 cellOf(vec2 xz){return vec2(xz.x/TW+.5,(scroll-xz.y-6.)/TD);}
  bool hole(vec2 c){return texelFetch(holes,ivec2(int(mod(floor(c.x)+16.,32.)),int(mod(floor(c.y),64.))),0).r>.5;}`;
export const floorMat=raw({depthTest:false,depthWrite:false,vertexShader:floorV,
  fragmentShader:`precision highp float;in vec3 w;out vec4 o;uniform vec3 sky,sky2;uniform float mixx,camx;${cell}
  float check(vec2 c,vec2 f){ // the original's 0.1 and 0.9 squares, edges softened by the size of a dot
    vec2 a=abs(fract((c-.5*f)*.5)-.5),b=abs(fract((c+.5*f)*.5)-.5);vec2 i=2.*(a-b)/f;return .5-.5*i.x*i.y;}
  void main(){vec2 c=cellOf(w.xz);vec2 f=max(fwidth(c),vec2(1e-4));
    float by=min(1.,-w.z/5.8333-1.5),sh=mix(1.,.8,by);vec3 col;
    if(hole(c)){ // GAME: a missing square. Look on through it: the thick edge of the next square, or the sky below
      vec3 dir=vec3(w.x-camx,w.y,w.z);vec2 q=w.xz+dir.xz*(.55/3.5);vec2 c2=cellOf(q);
      vec3 s=mix(sky,sky2,mixx);
      if(hole(c2)&&abs(floor(c2.x)-floor(c.x))<2.)col=mix(vec3(.95),s*.8,clamp(.55+by*.35,0.,1.));
      else col=vec3(mod(floor(c2.x)+floor(c2.y),2.)<.5?.32:.06);
    }else col=vec3(mix(.9,.1,check(c,f))*sh);
    o=vec4(col,1.);}`});
export const floorLid=raw({colorWrite:false,vertexShader:floorV,fragmentShader:`precision highp float;in vec3 w;out vec4 o;${cell}void main(){if(hole(cellOf(w.xz)))discard;o=vec4(1.);}`}); // hides a doll that fell under the floor
export function floorGeo(){const N=60,pos=[],idx=[];for(let i=0;i<=N;i++){const z=-.4-(HOR+3-.4)*Math.pow(i/N,1.3);pos.push(-70,FLOOR,z,70,FLOOR,z);if(i<N){const k=i*2;idx.push(k,k+1,k+2,k+1,k+3,k+2)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);return g}
// The original lighting uses the picture-space position, with the original projection. Kept, so faces shine the same way.
const orig=`vec4 B(vec4 v){vec4 m=modelViewMatrix*v;return vec4(m.x/ar,m.y,-m.z-.2,-m.z);}`;
// GAME: a shape that has passed the doll becomes a checkerboard you can look through
const see=`in float vz;uniform float dot_;void look(){if(vz>-5.1){vec2 q=floor(gl_FragCoord.xy/dot_);if(mod(q.x+q.y,2.)<.5||(vz>-4.3&&mod(q.x,2.)<.5))discard;}}`;
export const solidMat=raw({side:THREE.DoubleSide,vertexShader:`in vec3 position,normal;uniform mat4 modelViewMatrix,projectionMatrix;uniform float ar;out vec3 d,p;out float vz;${orig}
  void main(){d=normalize(B(vec4(normal,1.)).xyz);p=normalize(B(vec4(position,1.)).xyz);vz=(modelViewMatrix*vec4(0.,0.,0.,1.)).z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`precision highp float;in vec3 d,p;out vec4 o;uniform vec3 color;${see}void main(){look();vec3 V=p*-1.,L=normalize(vec3(-.5,-1.,3.)),N=normalize(d),R=normalize(2.*dot(L,N)*N-L);
  float dd=dot(L,N),s=pow(max(0.,dot(R,V)),16.);o=mix(mix(vec4(color*.5,1.),vec4(color,1.),dd),vec4(1.),s);o.a=1.;}`});
export const ballMat=raw({vertexShader:`in vec3 position;uniform mat4 modelViewMatrix,projectionMatrix;out vec2 b;out float vz;void main(){vz=(modelViewMatrix*vec4(0.,0.,0.,1.)).z;b=position.xy+.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`precision highp float;in vec2 b;out vec4 o;uniform vec3 color;${see}void main(){look();if(distance(vec2(.5),b)>.5)discard;vec2 c=(b-.5)*2.;vec3 N=vec3(c,sqrt(max(0.,1.-c.x*c.x-c.y*c.y))),L=normalize(vec3(-1.,1.,3.)),V=normalize(vec3(c,4.)),R=normalize(2.*dot(L,N)*N-L);
  float d=dot(L,N),s=pow(max(0.,dot(R,V)),16.);o=mix(mix(vec4(color*.4,1.),vec4(color,1.),d),vec4(1.),s);o.a=1.;}`});
export const shadowMat=raw({blending:THREE.CustomBlending,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.OneFactor,depthTest:false,depthWrite:false,vertexShader:`in vec3 position;uniform mat4 modelViewMatrix,projectionMatrix;out vec2 b;void main(){b=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`precision highp float;in vec2 b;out vec4 o;void main(){if(length(b)>.5)discard;o=vec4(.2,.2,.2,.8);}`});
