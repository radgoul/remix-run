// The box characters: loading, "add your own", and fitting the moves onto any of them.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {MeshoptSimplifier} from 'meshoptimizer';

export const LIST=[
 ['doll_01_everyday','Everyday Milady'],['bro_01_everyday','Everyday Remilio'],['doll_02_angel','Angel'],['bro_03_oni_biker','Oni biker'],
 ['doll_04_star_witch','Star witch'],['bro_02_cowboy','Cowboy'],['doll_03_devil','Devil'],['bro_07_alien','Alien'],
 ['doll_05_space_admiral','Space admiral'],['bro_04_punk','Punk'],['doll_06_new_year','New Year'],['bro_06_miner','Miner']];
export const MOVES=['Idle','Run','Sprint','Running jump','Jump','Fall','Knocked back','Victory','Hello','Star jump','Backflip','Dizzy'];
const BONES=['Hips','Spine','Chest','Neck','Head','LeftShoulder','LeftUpperArm','LeftLowerArm','LeftHand','RightShoulder','RightUpperArm','RightLowerArm','RightHand','LeftUpperLeg','LeftLowerLeg','LeftFoot','RightUpperLeg','RightLowerLeg','RightFoot'];
const HIP=.725,SCALE=1.3; // the box characters are about 1.55 high; in the game about 2
const AIR=new Set(['Running jump','Jump','Fall','Star jump','Backflip']);

// ---- data files: small scripts, so the game also works by double click, without a server ----
const D=window.RR_DATA=window.RR_DATA||{},waiting={};
export function data(name){if(D[name])return Promise.resolve(D[name]);
  return waiting[name]||(waiting[name]=new Promise((ok,no)=>{const s=document.createElement('script');s.src='data/'+name+'.js';s.onload=()=>{s.remove();delete waiting[name];D[name]?ok(D[name]):no(Error('empty '+name))};s.onerror=()=>{s.remove();delete waiting[name];no(Error('missing '+name))};document.head.append(s)}))}
export function bytes(b64){const s=atob(b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u.buffer}

const parse=buf=>new Promise((ok,no)=>{const l=new GLTFLoader();l.setMeshoptDecoder(MeshoptDecoder);l.parse(buf,'',ok,no)});

// ---- one shared set of moves, for files that have none ----
let shared;
const sharedMoves=()=>shared||(shared=data('doll_01_everyday').then(b=>parse(bytes(b))).then(g=>g.animations).catch(e=>{shared=null;throw e}));

function boneMap(gltf){ // name in the moves -> bone in this file
  const j=gltf.parser.json,map={},by=i=>gltf.parser.associations&&[...gltf.parser.associations].find(([o,a])=>o.isObject3D&&a.nodes===i&&!a.meshes&&a.primitives===undefined)?.[0];
  const cap=s=>s[0].toUpperCase()+s.slice(1),v0=j.extensions?.VRM?.humanoid?.humanBones,v1=j.extensions?.VRMC_vrm?.humanoid?.humanBones;
  const nodes=[];gltf.scene.traverse(o=>nodes.push(o));
  for(const b of BONES)map[b]=nodes.find(o=>o.name===b);
  if(BONES.every(b=>map[b]))return map;
  if(v0)for(const h of v0)map[cap(h.bone)]=by(h.node);
  else if(v1)for(const k in v1)map[cap(k)]=by(v1[k].node);
  return map}

function fitMoves(clips,map,flip,hip){ // moves made for the box bones -> this file's bones, whatever its rest pose is
  const out=[],up=new THREE.Quaternion(),q=new THREE.Quaternion(),info={};
  for(const b of BONES){const n=map[b];if(!n)continue;const r=n.userData.rest;info[b]={n,pw:r.parentWorld,pi:r.parentWorld.clone().invert(),lr:r.local,pos:r.pos}}
  for(const c of clips){const tr=[];
    for(const t of c.tracks){const [b,prop]=t.name.split('.'),i=info[b];if(!i)continue;const v=Float32Array.from(t.values);
      if(prop==='quaternion'){for(let k=0;k<v.length;k+=4){q.fromArray(v,k);if(flip){q.x=-q.x;q.z=-q.z}up.copy(i.pi).multiply(q).multiply(i.pw).multiply(i.lr);up.toArray(v,k)}
        tr.push(new THREE.QuaternionKeyframeTrack(i.n.name+'.quaternion',Float32Array.from(t.times),v))}
      else if(prop==='position'&&b==='Hips'){const p=new THREE.Vector3(),s=hip/HIP;for(let k=0;k<v.length;k+=3){p.set(v[k]*(flip?-s:s),(v[k+1]-HIP)*s,v[k+2]*(flip?-s:s)).applyQuaternion(i.pi).divideScalar(i.n.userData.rest.scale);p.add(i.pos);p.toArray(v,k)}
        tr.push(new THREE.VectorKeyframeTrack(i.n.name+'.position',Float32Array.from(t.times),v))}}
    out.push(new THREE.AnimationClip(c.name,c.duration,tr))}
  return out}

const soft=m=>{const o=new THREE.MeshPhongMaterial({name:m.name,color:m.color,map:m.map,vertexColors:m.vertexColors,transparent:m.transparent,opacity:m.opacity,alphaTest:m.alphaTest,side:m.side,depthWrite:m.depthWrite,shininess:24,specular:new THREE.Color().setScalar(/soft|face/.test(m.name)?.03:.16)});
  if(m.emissive&&m.emissiveIntensity){o.emissive=m.emissive;o.emissiveMap=m.emissiveMap}m.dispose();return o};

export async function build(buf,{own=false}={}){
  const g=await parse(buf),root=g.scene,map=boneMap(g);
  const need=['Hips','Head','LeftUpperArm','RightUpperArm','LeftUpperLeg','RightUpperLeg','LeftLowerLeg','RightLowerLeg'];
  if(need.some(b=>!map[b]))throw Object.assign(Error('no body'),{say:'That file has no doll skeleton the game knows. Save your character in Boxmates as a 3D file (.glb) or avatar (.vrm) and pick that one.'});
  root.updateMatrixWorld(true);
  const w=new THREE.Vector3(),s=new THREE.Vector3();
  root.traverse(o=>{if(!o.isMesh){const r=o.userData.rest={local:o.quaternion.clone(),pos:o.position.clone(),parentWorld:new THREE.Quaternion(),scale:1};if(o.parent){o.parent.getWorldQuaternion(r.parentWorld);r.scale=o.parent.getWorldScale(s).x||1}}});
  const hip=map.Hips.getWorldPosition(w).y;if(!(hip>.05))throw Object.assign(Error('size'),{say:'The size of that character does not make sense. Try saving it again.'});
  const flip=map.LeftUpperLeg.getWorldPosition(w).x<map.RightUpperLeg.getWorldPosition(s).x;
  let tris=0;const faces=[];
  root.traverse(o=>{if(!o.isMesh)return;tris+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3;o.frustumCulled=false;
    o.material=Array.isArray(o.material)?o.material.map(soft):soft(o.material);if(o.morphTargetDictionary)faces.push(o)});
  if(own&&tris>400000)throw Object.assign(Error('heavy'),{say:'That character is too detailed for a phone game ('+Math.round(tris/1000)+' thousand triangles).'});
  if(own&&tris>45000){await MeshoptSimplifier.ready;const keep=45000/tris; // lighter for phones
    root.traverse(o=>{if(!o.isMesh||!o.geometry.index||o.geometry.index.count<900||o.morphTargetDictionary)return;const G=o.geometry,P=G.attributes.position;
      const pos=new Float32Array(P.count*3);for(let i=0;i<P.count;i++){pos[i*3]=P.getX(i);pos[i*3+1]=P.getY(i);pos[i*3+2]=P.getZ(i)}
      const [ix]=MeshoptSimplifier.simplify(new Uint32Array(G.index.array),pos,3,Math.floor(G.index.count*keep/3)*3,.012);G.setIndex(new THREE.BufferAttribute(ix,1))})}
  let clips=g.animations.filter(c=>MOVES.includes(c.name));
  if(clips.length<MOVES.length||!BONES.every(b=>map[b]?.name===b))clips=fitMoves(await sharedMoves(),map,flip,hip);
  for(const c of clips)if(AIR.has(c.name))c.tracks=c.tracks.filter(t=>!(t.name===map.Hips.name+'.position')); // the game does the flying
  const holder=new THREE.Group(),turn=new THREE.Group();turn.rotation.y=flip?Math.PI:0;turn.scale.setScalar(SCALE*HIP/hip);turn.add(root);holder.add(turn); // holder faces +z
  const mixer=new THREE.AnimationMixer(root),acts={};for(const c of clips)acts[c.name]=mixer.clipAction(c);
  let cur=null;
  const me={holder,turn,mixer,acts,tris,faces,flip,
    play(n,{fade=.12,speed=1,once=false,from=0}={}){const a=acts[n];if(!a)return;if(cur!==a){a.reset();a.time=from;a.setLoop(once?THREE.LoopOnce:THREE.LoopRepeat);a.clampWhenFinished=once;a.enabled=true;a.setEffectiveWeight(1);a.play();if(cur){if(fade)cur.crossFadeTo(a,fade,false);else cur.stop()}cur=a}a.timeScale=speed;return a},
    face(k){for(const m of faces){const d=m.morphTargetDictionary;for(const n of ['Joy','Surprised','Sorrow','Blink'])if(d[n]!==undefined)m.morphTargetInfluences[d[n]]=k===n?1:0}},
    dispose(){mixer.stopAllAction();root.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const m of [].concat(o.material)){m.map?.dispose();m.emissiveMap?.dispose();m.dispose()}o.skeleton?.dispose()}})}};
  return me}

// ---- add your own ----
// Keeps only the moves the game uses (a saved character has about 250) and throws the rest away before it is stored.
export function slim(buf){
  const v=new DataView(buf);if(buf.byteLength<20||v.getUint32(0,true)!==0x46546C67)throw Object.assign(Error('type'),{say:'That is not a character file. The game reads .glb and .vrm files, the kind Boxmates saves.'});
  const jl=v.getUint32(12,true),j=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,jl))),bo=20+jl+8,bin=new Uint8Array(buf,Math.min(bo,buf.byteLength));
  if(/bonkbox/i.test((j.asset?.copyright||'')+(j.asset?.generator||''))||j.nodes?.some(n=>/^bonkler/i.test(n.name||'')))throw Object.assign(Error('bonkler'),{say:'Bonklers sit this one out. This game is for Milady and Remilio dolls.'});
  if(!j.skins?.length)throw Object.assign(Error('no skin'),{say:'That 3D file has no skeleton, so it cannot run or jump. Save a character in Boxmates and pick that file.'});
  if(j.buffers?.length!==1||j.buffers[0].uri||j.extensionsUsed?.some(x=>/meshopt|draco/i.test(x)))return buf;
  if(j.animations)j.animations=j.animations.filter(a=>MOVES.includes(a.name));if(!j.animations?.length)delete j.animations;
  const acc=new Set(),bvs=new Set(),A=i=>i!==undefined&&acc.add(i);
  for(const m of j.meshes)for(const p of m.primitives){A(p.indices);for(const k in p.attributes)A(p.attributes[k]);for(const t of p.targets||[])for(const k in t)A(t[k])}
  for(const s of j.skins)A(s.inverseBindMatrices);for(const a of j.animations||[])for(const s of a.samplers){A(s.input);A(s.output)}
  const am=new Map([...acc].sort((a,b)=>a-b).map((x,i)=>[x,i])),M=i=>i===undefined?i:am.get(i);
  j.accessors=[...am.keys()].map(i=>j.accessors[i]);
  for(const m of j.meshes)for(const p of m.primitives){if(p.indices!==undefined)p.indices=M(p.indices);for(const k in p.attributes)p.attributes[k]=M(p.attributes[k]);for(const t of p.targets||[])for(const k in t)t[k]=M(t[k])}
  for(const s of j.skins)if(s.inverseBindMatrices!==undefined)s.inverseBindMatrices=M(s.inverseBindMatrices);for(const a of j.animations||[])for(const s of a.samplers){s.input=M(s.input);s.output=M(s.output)}
  for(const a of j.accessors){if(a.bufferView!==undefined)bvs.add(a.bufferView);if(a.sparse){bvs.add(a.sparse.indices.bufferView);bvs.add(a.sparse.values.bufferView)}}
  for(const i of j.images||[])if(i.bufferView!==undefined)bvs.add(i.bufferView);
  const parts=[],bm=new Map();let off=0;const nv=[];
  for(const i of [...bvs].sort((a,b)=>a-b)){const b=j.bufferViews[i],s=b.byteOffset||0;bm.set(i,nv.length);nv.push({...b,byteOffset:off});parts.push([off,bin.subarray(s,s+b.byteLength)]);off+=(b.byteLength+3)&~3}
  for(const a of j.accessors){if(a.bufferView!==undefined)a.bufferView=bm.get(a.bufferView);if(a.sparse){a.sparse.indices.bufferView=bm.get(a.sparse.indices.bufferView);a.sparse.values.bufferView=bm.get(a.sparse.values.bufferView)}}
  for(const i of j.images||[])if(i.bufferView!==undefined)i.bufferView=bm.get(i.bufferView);
  j.bufferViews=nv;j.buffers=[{byteLength:off}];
  const t=new TextEncoder().encode(JSON.stringify(j)),tl=(t.length+3)&~3,out=new Uint8Array(28+tl+off),o=new DataView(out.buffer);
  o.setUint32(0,0x46546C67,true);o.setUint32(4,2,true);o.setUint32(8,out.length,true);o.setUint32(12,tl,true);o.setUint32(16,0x4E4F534A,true);out.fill(32,20,20+tl);out.set(t,20);
  o.setUint32(20+tl,off,true);o.setUint32(24+tl,0x004E4942,true);for(const [at,b] of parts)out.set(b,28+tl+at);
  return out.buffer}

// ---- the browser's own storage ----
let mem=new Map(),dbp;
const db=()=>dbp||(dbp=new Promise((ok,no)=>{try{const r=indexedDB.open('remix-run',1);r.onupgradeneeded=()=>r.result.createObjectStore('own',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}}));
const tx=async(m,f)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction('own',m),r=f(t.objectStore('own'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)})};
export const own={
  async all(){let l=[];try{l=await tx('readonly',s=>s.getAll())}catch{}return [...l,...mem.values()].map(({buf,...r})=>r).sort((a,b)=>a.at-b.at)},
  async get(id){if(mem.has(id))return mem.get(id);return tx('readonly',s=>s.get(id))},
  async put(r){try{await tx('readwrite',s=>s.put(r));return true}catch{mem.set(r.id,r);return false}},
  async drop(id){mem.delete(id);try{await tx('readwrite',s=>s.delete(id))}catch{}}};
