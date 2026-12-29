// Remix Run: a dodge game inside God's Remix. Viral Public License, see LICENSE.txt.
import * as THREE from 'three';
import * as A from './art.js';
import * as C from './characters.js';
import * as S from './sound.js';

const $=i=>document.getElementById(i),{U,FLOOR,TW,TD,drop}=A;
const store={get(k,d){try{const v=localStorage.getItem('rr_'+k);return v===null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem('rr_'+k,JSON.stringify(v))}catch{}}};
const calm=matchMedia('(prefers-reduced-motion: reduce)');
const PZ=-6,FIELD=3,G=30,JUMP=12,BOUNCE=13.2,HOME_Z=-4.3,STAY=22; // STAY: seconds in one piece
const rnd=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),ease=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt)),smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};

// ---------- scene ----------
const canvas=$('c'),renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(90,1,.2,60);
let ratio=Math.min(devicePixelRatio||1,2);renderer.setPixelRatio(ratio);renderer.setClearColor(0,0);
const flat=(geo,mat,order)=>{const m=new THREE.Mesh(geo,mat);m.renderOrder=order;m.frustumCulled=false;scene.add(m);return m};
const sky=flat(new THREE.PlaneGeometry(2,2),A.skyMat,-10),fgeo=A.floorGeo(),floor=flat(fgeo,A.floorMat,-9),lid=flat(fgeo,A.floorLid,-7);lid.visible=false;
const holes=new Uint8Array(32*64),holeTex=new THREE.DataTexture(holes,32,64,THREE.RedFormat);holeTex.needsUpdate=true;U.holes.value=holeTex;
scene.add(new THREE.HemisphereLight(0xffffff,0xb9b9c4,2.1));const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(-1,2.2,3);scene.add(sun);
const sgeo=new THREE.PlaneGeometry(1,1),shadow=()=>{const m=flat(sgeo,A.shadowMat,-8);m.visible=false;return m};
const pool=[];for(let i=0;i<16;i++){const m=new THREE.Mesh(A.shapeGeo(0),A.ballMat);m.frustumCulled=false;m.visible=false;scene.add(m);pool.push({m,sh:shadow(),on:false,x:0,y:0,z:0,squash:0,i})}
const pshadow=shadow();

// ---------- state ----------
let mode='home',now=0,world=A.piece(1),next=null,hero=null,heroId='',heroJob=0;
let shift=.42,wantShift=.42,camx=0,shake=0,stop=0,S_=0,v=0,genRow=0,orbitT=0,cx=0,aim=0,aimAt=0,arrive=1,leaving=false,level=0,pieceT=0,bonus=0,combo=0,runT=0,deadT=0,cause='',stepT=0,outrun=0,blinkAt=2;
const P={x:0,y:0,z:HOME_Z,vy:0,tx:0,ground:true,coyote:0,buffer:0,turn:0,lean:0,air:0,fallen:false};
let best=store.get('best',0);const seen=new Set(store.get('seen',[]));
let land,land2;
function paint(w){land?.dispose();land=A.mountains(w.land,U.ar.value);U.land.value=land;if(!next){U.land2.value=land;U.mix.value=0}U.sky.value.fromArray(w.sky);if(!next)U.sky2.value.fromArray(w.sky);U.color.value.fromArray(w.color)}
function setWorld(n){world=A.piece(n);next=null;paint(world);useShape();label();arrive=0}
function useShape(){const g=A.shapeGeo(world.shape);for(const o of pool){o.m.geometry=g;o.m.material=world.shape?A.solidMat:A.ballMat}}
function label(){$('world').textContent=`#${world.n} ${A.MOVES[world.orbit]}`;$('hudw').textContent=`#${world.n} ${A.MOVES[world.orbit]}`;$('bestline').textContent=best?`Best ${best}. Outran ${seen.size} of 512.`:'';document.documentElement.style.setProperty('--sky',`rgb(${world.sky.map(c=>c*204|0)})`);document.documentElement.style.setProperty('--shape',`rgb(${world.color.map(c=>c*255|0)})`)}

let size='';
function resize(){const w=innerWidth,h=innerHeight,k=w+'x'+h+'@'+ratio;if(k===size)return;size=k;renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);cam.aspect=w/h;U.dot_.value=Math.round(2.5*ratio);cam.updateProjectionMatrix();U.ar.value=w/h;paint(world);if(next){land2?.dispose();U.land2.value=land2=A.mountains(next.land,U.ar.value)}document.body.classList.toggle('wide',w>h*1.15)}
const wide=()=>innerWidth>innerHeight*1.15;

// ---------- hero ----------
async function wear(id,{hello=false}={}){
  const job=++heroJob;$('busy').hidden=false;
  try{let buf,own=false;if(id.startsWith('own_')){const r=await C.own.get(id);if(!r)throw Object.assign(Error('gone'),{say:'That character is no longer in this browser.'});buf=r.buf;own=true}else buf=C.bytes(await C.data(id));
    const h=await C.build(buf,{own});if(job!==heroJob){h.dispose();return false}
    if(hero){scene.remove(hero.holder);hero.dispose()}
    hero=h;heroId=id;store.set('who',id);scene.add(h.holder);h.play(hello?'Hello':'Idle',{fade:0,once:hello});if(hello)h.face('Joy');helloUntil=hello?now+2.3:0;return true}
  finally{if(job===heroJob)$('busy').hidden=true}}
let helloUntil=0;

// ---------- floor with missing squares ----------
const setHole=(r,c,on)=>{holes[((r%64+64)%64)*32+((c+16)%32+32)%32]=on?255:0};
const isHole=(r,c)=>holes[((r%64+64)%64)*32+((c+16)%32+32)%32]>0;
const blankRow=r=>{for(let c=-16;c<16;c++)setHole(r,c,false)};
let stones=[],lastPath=0;
function makeAhead(){const need=Math.floor(S_/TD)+36;let changed=false;
  while(genRow<need){changed=true;const sp=Math.max(v,5),beat=sp*.8/TD, o=world.orbit; // beat: rows crossed in one jump
    const calmRows=Math.round(beat*rnd(1.55,2.1)*(1-Math.min(level,7)*.04));for(let i=0;i<calmRows;i++)blankRow(genRow+i);
    const stoneRow=genRow+Math.round(calmRows*.62);genRow+=calmRows;
    if(o===4&&arrive>.5&&!leaving){ // standstill: the shapes wait on the floor
      const cols=[-1,0,1].sort(()=>Math.random()-.5),k=level<1&&Math.random()<.6?1:2;
      for(let i=0;i<k;i++)stones.push({x:cols[i]*2.15+rnd(-.2,.2),s:(stoneRow+rnd(-1,1))*TD})}
    const chance=[.3,.45,.75,.48,.4][o]*(runT<8?.7:1);
    if(Math.random()<chance){const kind=Math.random();
      if(kind<.45){const L=Math.max(2,Math.round(rnd(2,Math.min(beat*.55,2.3+level*.6))));for(let i=0;i<L;i++)for(let c=-16;c<16;c++)setHole(genRow+i,c,true);genRow+=L} // jump it
      else if(kind<.8){const L=Math.round(beat*rnd(.7,1.3)),two=Math.random()<.15+level*.05;let path=Math.floor(rnd(-1,2));if(path===lastPath)path=path===1?-1:path+1;lastPath=path; // go round, or jump
        for(let i=0;i<L;i++){for(let c=-16;c<16;c++)setHole(genRow+i,c,Math.abs(c)>1?((c*7+genRow*3)%5+5)%5<2:two?c!==path:c===path)}genRow+=L}
      else{const L=Math.round(beat*1.2);for(let i=0;i<L;i++)for(let c=-16;c<16;c++)setHole(genRow+i,c,i%3===0&&Math.random()<.4);genRow+=L}} // loose ones
  }
  if(changed)holeTex.needsUpdate=true}

// ---------- the shapes on their orbits (the original formulas) ----------
const s_=.002;
function orbit(i,t){const n=world.count;let th,ph,r=3;
  switch(world.orbit){
    case 1:t+=i*(2*Math.PI/n)/s_;th=t*s_;ph=i*(Math.PI/n);break;
    case 3:t+=i*(2*Math.PI/n)/s_;th=t*s_;ph=world.ringPhi;break;
    case 0:t+=i*200;
    case 2:th=t*s_;ph=Math.cos(t*.1*s_);r=3+Math.sin(t*.001*s_);break}
  return [th%(2*Math.PI),ph,r]}
function moveShapes(dt){
  const running=mode!=='home',R=A.RADIUS[world.shape],spin=now*1000;let used=0;
  const put=(x,y,z,k=1)=>{const o=pool[used++];if(!o)return;o.on=true;o.x=x;o.y=y;o.z=z;o.k=k;o.squash=Math.max(0,o.squash-dt*4);
    const sq=1-.3*Math.sin(o.squash*Math.PI),wd=1/Math.sqrt(sq),sc=(world.shape?.5:1)*k,yy=y-drop(-z);
    if(world.shape){const t=spin+(world.orbit===0?o.i*200:o.i*700);o.m.matrixAutoUpdate=false;o.m.matrix.fromArray(A.mm(A.mrx(t*.001*(Math.PI/4)),A.mry(t*.001*(Math.PI/4))));o.m.matrix.premultiply(M4.makeScale(sc*wd,sc*sq,sc*wd)).setPosition(x,yy,z);o.m.matrixWorldNeedsUpdate=true}
    else{o.m.matrixAutoUpdate=true;o.m.position.set(x,yy,z);o.m.scale.set(sc*wd,sc*sq,1)}
    o.m.visible=k>.01&&z<-.3;const col=Math.floor(x/TW+.5),row=Math.floor((S_-z-6)/TD);
    o.sh.visible=o.m.visible&&!isHole(row,col);o.sh.position.set(x,FLOOR-drop(-z),z);const w=2*R*k*clamp(1.1-(y-FLOOR)*.07,.5,1);o.sh.scale.set(w,w*.2,1)};
  arrive=clamp(arrive+dt*(leaving?-1.1:mode==='run'?.42:.75),0,1);const up=(1-smooth(arrive))*8;
  if(running&&world.orbit===4){for(const q of stones){if(!q.gone)put(q.x,FLOOR+R+(1-smooth(arrive))*8*(leaving?1:0),PZ-(q.s-S_),1);pool[used-1]&&(pool[used-1].stone=q)}
    stones=stones.filter(q=>q.s-S_>-5.7)}
  else{
    const tempo=running?[1,.92,1.45,1,1][world.orbit]*(.74+Math.min(level,8)*.045)*(world.orbit===3&&world.count===5?.62:world.orbit===1&&world.count===3?.9:1):1;orbitT+=dt*1000*tempo;
    if(running){if(now>aimAt){const many=world.count>=5;aimAt=now+(many?rnd(2.6,4.2):rnd(1.4,2.6));aim=many?(Math.random()<.5?-1:1)*rnd(1.5,2.6):rnd(-1.3,1.3)}}
    for(let i=0;i<world.count;i++){let [th,ph,r]=orbit(i,orbitT),x,y,z;
      if(running){ // GAME: same circles, turned so the low end is always the end that comes at you, and carried along so it skims the floor
        if(world.orbit===3){const e=[0,0,.55,.34,0,.28][world.count];ph=Math.PI/2+clamp(ph-Math.PI/2,-e,e)+.14*Math.sin(now*.45)}
        else if(world.orbit===1)ph+=Math.PI/(2*world.count)+.18*Math.sin(now*.6);
        else ph=Math.PI/2+.85*Math.cos((orbitT+(world.orbit===0?i*200:0))*.45*s_);
        if(i===0){const lowx=-r*Math.cos(ph)*(world.orbit===1?0:1),to=clamp(P.x+(world.count>=5&&Math.abs(P.x+aim)>3?-aim:aim),-2.7,2.7)-lowx,lim=[1.35,1.2,2.6,2,0][world.orbit]*(.72+level*.04)*(world.count===12||world.orbit===3&&world.count===5?.45:world.count>=5?.65:1);cx+=clamp((to-cx)*2.2,-lim,lim)*dt}
        x=cx+r*Math.sin(th)*Math.cos(ph);y=FLOOR+R+.03+r*Math.sin(ph)+r*Math.sin(th)*Math.sin(ph)+up;z=PZ+r*Math.cos(th)}
      else{x=r*Math.sin(th)*Math.cos(ph);y=r*Math.sin(th)*Math.sin(ph)+up;z=-10+r*Math.cos(th);if(world.orbit===4){x=0;y=up+.4;z=-7}}
      put(x,y,z)}}
  for(;used<pool.length;used++){const o=pool[used];o.on=false;o.stone=null;o.m.visible=o.sh.visible=false}}
const M4=new THREE.Matrix4();

/*!
⠀  ⠀⣠⠶⠾⠟⠃⠀⠀⠀⠀⠀⠀⠈⠙⠳⣆
    ⣤ ⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀ ⢠ ⣶⣶
⠘⠁ ⢶⢾⣯⣍⡁⠀⠀⠀⠀  ⢰ ⣨⣿⢸⠄
⣠⢾ ⣾⣿⣿⣷⠀⠀⠀⠀     ⢠ ⣿⡿⡎
⠃⢹ ⢿⣿⡟⣹⠀⠀⠀     ⠀⠘ ⣉⣑⠁
  ⠀⠙ ⣤⠔⠋
*/
// ---------- the run ----------
function start(){if(!hero)return;S.wake();S.play('tick');
  mode='run';S_=far=0;v=5;genRow=0;holes.fill(0);holeTex.needsUpdate=true;stones=[];level=0;pieceT=0;bonus=0;combo=0;runT=0;outrun=0;deadT=0;stop=0;shake=0;cx=0;leaving=false;arrive=0;aimAt=now+3.6;aim=Math.random()<.5?-2.4:2.4;for(const o of pool)o.on=false;orbitT=0;lid.visible=false;
  if(next){world=next;next=null;paint(world);useShape();label()}
  for(let i=0;i<26;i++)blankRow(i);genRow=26;
  Object.assign(P,{x:0,y:0,vy:0,tx:0,ground:true,coyote:0,buffer:0,fallen:false,lean:0});
  hero.holder.visible=true;hero.holder.rotation.set(0,hero.holder.rotation.y,0);hero.face(null);hero.play('Run',{fade:.15,speed:1.05});
  S.music(1);S.dull(false);show(null);$('hud').hidden=false;$('hudw').hidden=false;$('score').textContent='0';hint()}
let hinted=store.get('hinted',0);
function hint(){if(hinted>=3)return;hinted++;store.set('hinted',hinted);const h=$('hint');h.textContent=hinted===2?'Land on top of a shape to bounce.':matchMedia('(pointer: coarse)').matches?'Drag to move. Tap to jump.':'Arrows or drag to move. Space or click to jump.';h.hidden=false;clearTimeout(hint.t);hint.t=setTimeout(()=>h.hidden=true,3600)}
function jump(){if(mode!=='run')return;P.buffer=.17}
function pop(t,big){const e=$('pop');e.textContent=t;e.className='';void e.offsetWidth;e.className=big?'go big':'go'}
function die(how){cause=how;mode='dead';deadT=0;combo=0;S.music(.5,.5);S.dull(true);
  if(how==='hit'){stop=.11;shake=calm.matches?0:1;S.play('hit');hero.face('Surprised');hero.play('Knocked back',{fade:.05,once:true,speed:1.25});navigator.vibrate?.(28)}
  else{P.fallen=true;lid.visible=true;S.play('fall');hero.face('Surprised');hero.play('Fall',{fade:.1})}}
function finish(){const sc=score(),rec=sc>best;if(rec){best=sc;store.set('best',best)}
  $('final').textContent=sc;$('beststate').textContent=rec?'New best':`Best ${best}`;
  $('why').textContent=(cause==='hit'?`Caught by ${/^[AEIOU]/.test(A.SHAPES[world.shape])?'an':'a'} ${A.SHAPES[world.shape].toLowerCase()} in #${world.n}.`:`Fell through the floor of #${world.n}.`)+(outrun?` You outran ${outrun} ${outrun===1?'piece':'pieces'}.`:'');
  if(rec&&sc>0)S.play('best');mode='over';show('over');label()}
let far=0;const score=()=>Math.floor(far/TD)+bonus;
function remix(){ // the piece is outrun: on to another one
  if(!seen.has(world.n)){seen.add(world.n);store.set('seen',[...seen])}
  outrun++;leaving=true;pop(`Outran #${world.n}`,true);
  const easy=level<1?[3,4]:level<2?[3,4,2,1]:[0,1,2,3,4];let n=0;
  const bag=[0,1,2,3,4].filter(o=>easy.includes(o)&&o!==world.orbit),pick=bag[Math.floor(Math.random()*bag.length)];
  for(let k=0;k<400;k++){n=1+Math.floor(Math.random()*512);const w=A.piece(n);if(w.orbit===pick&&(k>300||!seen.has(n))&&String(w.sky)!==String(world.sky))break}
  next=A.piece(n);land2?.dispose();U.land2.value=land2=A.mountains(next.land,U.ar.value);U.sky2.value.fromArray(next.sky);S.play('remix')}

function tick(dt){
  runT+=dt;pieceT+=dt;v=Math.min(8.4,5+level*.36+pieceT*.012);S_+=v*dt;far=S_;makeAhead();
  if(!next&&pieceT>STAY)remix();
  if(next){U.mix.value=clamp(U.mix.value+dt/1.6,0,1);if(U.mix.value>=1&&arrive<=0){world=next;next=null;level++;pieceT=0;leaving=false;stones=[];paint(world);useShape();label();aim=P.x>0?-2.4:2.4;aimAt=now+3.2;cx=clamp(P.x+aim,-2.7,2.7)}}
  // sideways
  const key=(keys.right?1:0)-(keys.left?1:0);if(key)P.tx=clamp(P.x+key*1.1,-FIELD,FIELD);else if(keys.was)P.tx=P.x;keys.was=!!key;
  const ox=P.x;P.x=ease(P.x,P.tx,key?7.5:19,dt);const side=(P.x-ox)/dt;
  P.lean=ease(P.lean,clamp(side*.055,-.42,.42),12,dt);
  // up and down
  P.buffer-=dt;P.coyote-=dt;const row=S_/TD;
  const solid=[-.32,.32].some(dx=>[-.3,.3].some(dr=>!isHole(Math.floor(row+dr),Math.floor((P.x+dx)/TW+.5))));
  if(P.ground){if(solid)P.coyote=.13;else if(P.coyote<=0)P.ground=false}
  if(P.buffer>0&&(P.ground||P.coyote>0)&&P.vy<=0){P.vy=JUMP;P.ground=false;P.coyote=0;P.buffer=0;P.air=0;S.play('jump');hero.play('Running jump',{fade:.07,once:true,speed:1.35,from:JUMPFROM})}
  if(!P.ground){P.air+=dt;P.vy-=G*dt;P.y+=P.vy*dt;
    if(P.y<=0&&P.vy<=0){if(solid){const hard=clamp(-P.vy/13,.4,1);P.y=0;P.vy=0;P.ground=true;combo=0;S.play('land',hard);squash=1;hero.play('Run',{fade:.1,speed:runSpeed()});stepT=.1}
      else if(P.y<-.35){die('fall');return}}}
  else{hero.mixer&&hero.play('Run',{speed:runSpeed()});stepT-=dt*runSpeed();if(stepT<=0){stepT+=.31;S.play('step')}}
  // shapes
  const R=A.RADIUS[world.shape],fy=FLOOR+P.y;
  for(const o of pool){if(!o.on||Math.abs(o.z-PZ)>2||(world.orbit!==4&&(arrive<.97||leaving))){if(leaving||arrive<.97)o.live=false;continue}const dx=o.x-P.x,dz=o.z-PZ;if(!o.live&&world.orbit!==4){if(Math.hypot(dx,dz,o.y-FLOOR-P.y-1)>2.3)o.live=true;else continue}
    if(P.vy<1&&!P.ground&&fy>o.y-R*.15&&fy<o.y+R+.35&&dx*dx+dz*dz<(R+.55)**2){ // from above: bounce
      P.vy=BOUNCE;P.y=Math.max(P.y,o.y+R*.8-FLOOR);combo++;const pts=10*combo;bonus+=pts;o.squash=1;stop=.045;S.play('bounce',combo-1);pop('+'+pts,combo>2);hero.play(combo%2?'Star jump':'Backflip',{fade:.06,once:true,speed:combo%2?1.35:2.4,from:combo%2?.1:.45});hero.face('Joy');joy=now+.7;continue}
    if(P.vy>4&&fy>o.y)continue; // just bounced off it
    for(const [h,r] of [[.55,.24],[1.4,.33]]){const dy=o.y-(fy+h);if(dx*dx+dy*dy+dz*dz<(R*.8+r)**2){die('hit');return}}}
  if(joy&&now>joy){hero.face(null);joy=0}}
let squash=0,joy=0;const JUMPFROM=.55,runSpeed=()=>.95+(v-5)*.07;

// ---------- every frame ----------
let prev=0,slow=0,frames=0,saveT=0,paused=false,shown=-1;
function frame(t){requestAnimationFrame(frame);let dt=Math.min(.04,(t-prev)/1000||.016);const real=(t-prev)/1000;prev=t;if(paused)return;
  // drop picture sharpness when the phone cannot keep up
  if(real<.2){slow=slow*.97+real*.03;if(++frames>120&&slow>.0225&&ratio>1){ratio=Math.max(1,ratio-.25);frames=0;resize()}}
  step(dt);draw()}
function step(dt){
  now+=dt;if(stop>0){stop-=dt;return}
  if(mode==='run')tick(dt);
  else if(mode==='dead'){deadT+=dt;if(P.fallen){P.vy-=G*dt;P.y+=P.vy*dt;S_+=v*dt*Math.max(0,1-deadT*2.2)}
    else{v=ease(v,0,6,dt);S_-=dt*2.4*Math.max(0,1-deadT*1.6);if(P.y>0){P.vy-=G*dt;P.y=Math.max(0,P.y+P.vy*dt)}P.lean=ease(P.lean,0,8,dt)}
    if(deadT>(P.fallen?.75:.95))finish()}
  if(mode==='home'||mode==='pick'){P.x=ease(P.x,0,8,dt);P.y=0;if(hero){if(helloUntil&&now>helloUntil){helloUntil=0;hero.face(null);hero.play('Idle',{fade:.3})}
    if(!helloUntil){if(now>blinkAt){hero.face('Blink');if(now>blinkAt+.12){hero.face(null);blinkAt=now+rnd(1.8,4.5)}}}}}
  moveShapes(dt);
  const home=mode==='home'||mode==='pick';
  wantShift=home?(wide()?.2:.44):(wide()?.08:.2);shift=ease(shift,wantShift,5,dt);
  P.z=ease(P.z,home?HOME_Z:PZ,6,dt);P.turn=ease(P.turn,home?0:Math.PI,9,dt);
  camx=ease(camx,home?(wide()?1.1:0):P.x*(wide()?.35:.55),7,dt);
  shake=Math.max(0,shake-dt/.3);squash=Math.max(0,squash-dt/.2);
  if(hero){const k=1-.13*Math.sin(squash*Math.PI);hero.holder.position.set(P.x,FLOOR+P.y,P.z);hero.holder.rotation.set(0,P.turn-P.lean*1.1,0);hero.holder.rotation.z=-P.lean*.5;hero.holder.scale.set(1/Math.sqrt(k),k,1/Math.sqrt(k));hero.mixer.update(dt)}
  const c=Math.floor(P.x/TW+.5);pshadow.visible=!!hero&&!P.fallen&&!isHole(Math.floor((S_-P.z-6)/TD),c);pshadow.position.set(P.x,FLOOR,P.z);const w=1.15*clamp(1-P.y*.13,.4,1);pshadow.scale.set(w,w*.2,1);
  if(mode==='run'){const n=score();if(n!==shown){shown=n;$('score').textContent=n}}}
function draw(){
  U.scroll.value=((S_%(64*TD))+64*TD)%(64*TD);U.camx.value=camx;
  const sy=shake?Math.sin(now*70)*.012*shake*shake:0;U.shift.value=shift+sy;
  cam.position.x=camx;cam.projectionMatrix.elements[9]=-(shift+sy);cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  renderer.render(scene,cam)}

// ---------- finger, mouse, keys ----------
const keys={left:false,right:false,was:false},touch=new Map();
canvas.addEventListener('pointerdown',e=>{S.wake();if(mode==='run'){if(touch.size)jump();touch.set(e.pointerId,{x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,t:e.timeStamp,flick:false,first:!touch.size,trail:[[e.timeStamp,e.clientY]]});try{canvas.setPointerCapture(e.pointerId)}catch{}}});
canvas.addEventListener('pointermove',e=>{const f=touch.get(e.pointerId);if(!f)return;if(mode!=='run'){f.x=e.clientX;return}
  if(f.first){const half=-PZ*Math.min(innerWidth/innerHeight,.8);P.tx=clamp(P.tx+(e.clientX-f.x)/Math.min(innerWidth,innerHeight*.8)*2*half*1.45,-FIELD,FIELD)}
  f.x=e.clientX;f.trail.push([e.timeStamp,e.clientY]);while(f.trail[0][0]<e.timeStamp-150)f.trail.shift();
  const rise=f.trail[0][1]-e.clientY;if(!f.flick&&rise>30){f.flick=true;jump()}else if(f.flick&&rise<4)f.flick=false});
const lift=e=>{const f=touch.get(e.pointerId);if(!f)return;touch.delete(e.pointerId);if(e.type==='pointerup'&&f.first&&!f.flick&&e.timeStamp-f.t<230&&Math.hypot(e.clientX-f.x0,e.clientY-f.y0)<14)jump()};
canvas.addEventListener('pointerup',lift);canvas.addEventListener('pointercancel',lift);
addEventListener('keydown',e=>{if(e.target.closest?.('button')&&(e.code==='Space'||e.code==='Enter')&&mode!=='run')return;
  if(e.code==='ArrowLeft'||e.code==='KeyA')keys.left=true;else if(e.code==='ArrowRight'||e.code==='KeyD')keys.right=true;
  else if(['Space','ArrowUp','KeyW'].includes(e.code)){e.preventDefault();if(e.repeat)return;if(paused)resume();else if(mode==='run')jump();else if(mode==='over'||mode==='home')start()}
  else if(e.code==='Escape'){if(mode==='pick')show('home');else if(mode==='run')paused?resume():pause()}else if(e.code==='KeyM')mute()});
addEventListener('keyup',e=>{if(e.code==='ArrowLeft'||e.code==='KeyA')keys.left=false;if(e.code==='ArrowRight'||e.code==='KeyD')keys.right=false});
addEventListener('contextmenu',e=>{if(e.target===canvas)e.preventDefault()});

// ---------- screens ----------
function show(n){for(const i of ['home','pick','over','pause'])$(i).hidden=i!==n;if(n){$('hint').hidden=true;$('hud').hidden=n!=='pause';$('hudw').hidden=n!=='pause'}if(n==='home'||n==='pick')mode=n;$('mute').hidden=false}
function goHome(){S.play('tick');next=null;leaving=false;stones=[];S_=0;holes.fill(0);holeTex.needsUpdate=true;lid.visible=false;P.fallen=false;P.y=0;P.lean=0;paint(world);arrive=0;hero.face(null);hero.play('Idle',{fade:.25});S.dull(false);S.music(.5);show('home');label()}
function pause(){if(mode!=='run'||paused)return;paused=true;touch.clear();keys.left=keys.right=false;show('pause');S.sleep()}
function resume(){if(!paused)return;paused=false;prev=performance.now();show(null);$('hud').hidden=$('hudw').hidden=false;S.wake()}
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();S.sleep()}else if(!paused&&S.state()!=='none')S.wake()});
function mute(){S.wake();S.setMuted(!S.isMuted());icon();S.play('tick')}
function icon(){const m=S.isMuted(),b=$('mute');b.setAttribute('aria-pressed',m);b.setAttribute('aria-label',m?'Turn sound on':'Turn sound off');b.classList.toggle('off',m)}
$('run').onclick=start;$('again').onclick=start;$('tohome').onclick=goHome;$('mute').onclick=mute;$('go').onclick=resume;$('quit').onclick=()=>{paused=false;prev=performance.now();S.wake();goHome()};
$('other').onclick=()=>{S.wake();S.play('tick');let n;do n=1+Math.floor(Math.random()*512);while(n===world.n);setWorld(n);store.set('world',n)};
$('change').onclick=()=>{S.wake();S.play('tick');openPick()};$('back').onclick=()=>{S.play('tick');show('home')};

async function openPick(){show('pick');say('');await fillPick()}
async function fillPick(){const g=$('grid');g.textContent='';const faces=await C.data('faces').catch(()=>({}));
  const cell=(name,pic,id,own)=>{const b=document.createElement('button');b.className='sq'+(id===heroId?' me':'');b.type='button';if(id===heroId)b.setAttribute('aria-current','true');
    if(pic){const i=new Image;i.src=pic;i.alt='';b.append(i)}const s=document.createElement('span');s.textContent=name;b.append(s);
    b.onclick=async()=>{S.play('tick');for(const x of g.querySelectorAll('.me'))x.classList.remove('me');b.classList.add('me');try{if(await wear(id,{hello:true})&&mode==='pick')show('home')}catch(e){console.warn(e);say(e.say||'That character did not load. Try another one.')}};
    const w=document.createElement('div');w.className='cell';w.append(b);if(own){const x=document.createElement('button');x.type='button';x.className='x';x.textContent='Remove';x.setAttribute('aria-label','Remove '+name);x.onclick=async()=>{if(!x.classList.contains('sure')){x.classList.add('sure');x.textContent='Sure?';return}await C.own.drop(id);if(heroId===id)await wear(C.LIST[0][0]);fillPick()};w.append(x)}g.append(w);return b};
  for(const [id,name] of C.LIST)cell(name,faces[id],id);
  for(const o of await C.own.all())cell(o.name,o.pic,o.id,true);
  const add=cell('Add your own',null,'');add.classList.add('add');add.onclick=()=>{S.play('tick');$('file').click()}}
const say=t=>{$('msg').textContent=t;$('msg').hidden=!t};
$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f)await addOwn(f)};
async function addOwn(f){say('');$('busy').hidden=false;
  try{if(f.size>120e6)throw Object.assign(Error('big'),{say:'That file is over 120 MB, too big for a phone game.'});
    let buf=await f.arrayBuffer(),h;try{buf=C.slim(buf)}catch(e){if(e.say)throw e;throw Object.assign(Error('broken '+e.message),{say:'That file looks damaged. Save the character again and retry.'})}
    try{h=await C.build(buf,{own:true})}catch(e){if(e.say)throw e;throw Object.assign(Error('unreadable '+e.message),{say:'The game could not read that file. Boxmates .glb and .vrm files work.'})}
    const name=(f.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim()||'My character').slice(0,22),pic=portrait(h);h.dispose();
    const r={id:'own_'+Date.now().toString(36),name,pic,buf,at:Date.now()},kept=await C.own.put(r);
    await wear(r.id,{hello:true});if(kept)show('home');else{await fillPick();say('Added for now. This browser does not let the game keep it, so add it again next time.')}
    return true}
  catch(e){console.warn(e);S.play('no');say(e.say||'That did not work. Try another file.');return false}
  finally{$('busy').hidden=true}}
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f&&(mode==='home'||mode==='pick')){openPick().then(()=>addOwn(f))}});

function portrait(h){ // a cut-out picture for the pick screen
  const s=new THREE.Scene(),c=new THREE.PerspectiveCamera(24,1,.1,30);s.add(new THREE.HemisphereLight(0xffffff,0xb9b9c4,2.1));const l=new THREE.DirectionalLight(0xffffff,2);l.position.set(-1,2.2,3);s.add(l);s.add(h.holder);
  h.play('Idle',{fade:0});h.mixer.update(.5);c.position.set(-.5,1.65,4.9);c.lookAt(0,1.2,0);
  renderer.setPixelRatio(1);renderer.setSize(256,256,false);renderer.render(s,c);const u=canvas.toDataURL('image/webp',.85);s.remove(h.holder);size='';resize();draw();return u}

// ---------- begin ----------
addEventListener('resize',resize);
const first=store.get('world',0)||[82,38,333,13][Math.floor(Math.random()*4)];
setWorld(first);resize();icon();show('home');requestAnimationFrame(frame);
wear(store.get('who',C.LIST[Math.floor(Math.random()*2)][0])).catch(()=>wear(C.LIST[0][0])).catch(e=>{console.error(e);$('busy').hidden=true;$('bestline').textContent='The characters did not load. Keep the game folder together and open it again.'});
window.RR={get st(){return {mode,world,next,P,S:S_,v,level,score:score(),hero,heroId,pool,cause,pieceT,ratio,slow,stones,runT,lvl:level}},start,step,draw,jump,portrait,setWorld,addOwn,C,isHole,orbit,floorY:FLOOR,setTx(x){P.tx=x},set(o){if('orbitT'in o)orbitT=o.orbitT;if('level'in o)level=o.level;if('pieceT'in o)pieceT=o.pieceT;if('still'in o)paused=o.still},TD,TW,info:renderer.info,A};
