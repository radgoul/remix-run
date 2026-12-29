// Effects are made here with Web Audio (sizes and layers from the feel guide). Music is one looping track.
import {data,bytes} from './characters.js';
let ctx,out,mus,musGain,noiseBuf,muted=false,want=0,last={};
try{muted=localStorage.rr_mute==='1'}catch{}
export const isMuted=()=>muted;
export function setMuted(m){muted=m;try{localStorage.rr_mute=m?'1':'0'}catch{}if(out)out.gain.setTargetAtTime(m?0:1,ctx.currentTime,.02)}
export function wake(){ // only after a tap: browsers allow no sound before it
  if(!ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;ctx=new C();out=ctx.createGain();out.gain.value=muted?0:1;
    const lim=ctx.createDynamicsCompressor();lim.threshold.value=-8;lim.ratio.value=8;out.connect(lim).connect(ctx.destination);
    noiseBuf=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    musGain=ctx.createGain();musGain.gain.value=0;musGain.connect(out);
    data('music').then(m=>ctx.decodeAudioData(bytes(m.b64)).then(b=>{mus=ctx.createBufferSource();mus.buffer=b;mus.loop=true;mus.loopStart=m.from;mus.loopEnd=m.to;mus.connect(musGain);mus.start(0,0);music(want)})).catch(()=>{})}
  if(ctx.state!=='running')ctx.resume()}
export function sleep(){ctx?.suspend()}
export function music(v,t=.4){want=v;if(musGain)musGain.gain.setTargetAtTime(v*.42,ctx.currentTime,t/3)}
export function dull(on){if(mus)mus.playbackRate.setTargetAtTime(on?.55:1,ctx.currentTime,on?.12:.05)} // the record slows down when you lose
const vary=(n,k)=>{let r;do r=Math.floor(Math.random()*n);while(n>1&&r===last[k]);last[k]=r;return r};
function tone(f0,f1,len,vol,type='sine',at=0,a=.004){const t=ctx.currentTime+at,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+len);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+a);g.gain.exponentialRampToValueAtTime(.0008,t+len);o.connect(g).connect(out);o.start(t);o.stop(t+len+.02)}
function hiss(f,q,len,vol,at=0,f1=f,a=.003,type='bandpass'){const t=ctx.currentTime+at,s=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=noiseBuf;b.type=type;b.Q.value=q;b.frequency.setValueAtTime(f,t);b.frequency.exponentialRampToValueAtTime(f1,t+len);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+a);g.gain.exponentialRampToValueAtTime(.0008,t+len);s.connect(b).connect(g).connect(out);s.start(t,Math.random()*.5);s.stop(t+len+.02)}
const NOTES=[0,2,4,7,9,12,14,16,19,21,24];
const S={
  step(){const p=[1,1.06,.95,1.02][vary(4,'step')];hiss(1500*p,1.4,.045,.05*(.9+Math.random()*.2));tone(190*p,120*p,.05,.05)},
  jump(){const p=[1,1.05,.96][vary(3,'jump')];hiss(500*p,.8,.2,.12,0,1900*p);tone(240*p,520*p,.13,.11,'triangle')},
  land(v=1){const p=[1,1.05,.95][vary(3,'land')];hiss(900*p,1,.07,.12*v);tone(170*p,75,.11,.2*v)},
  bounce(n=0){const f=392*Math.pow(2,NOTES[Math.min(n,10)]/12);hiss(2600,1,.03,.16);tone(f,f*1.002,.34,.2,'triangle');tone(f*2,f*2,.2,.07,'sine',.006);tone(150,62,.13,.26,'sine',.004)},
  hit(){hiss(2200,.7,.05,.42);hiss(420,.8,.3,.42,.004,140);tone(150,42,.34,.6,'sine',.006);tone(330,150,.2,.2,'triangle',.004)},
  fall(){tone(620,95,.75,.2,'triangle',0,.02);hiss(900,.7,.7,.11,0,200,.06)},
  remix(){[0,4,7,12].forEach((n,i)=>{const f=523*Math.pow(2,n/12);tone(f,f,.5,.11,'triangle',i*.055);tone(f*2,f*2,.3,.035,'sine',i*.055)});hiss(700,.6,.6,.09,0,5200,.2)},
  best(){[0,4,7,12,16].forEach((n,i)=>{const f=392*Math.pow(2,n/12);tone(f,f,.6,.13,'triangle',i*.08)})},
  tick(){const p=[1,1.05,.95][vary(3,'tick')];hiss(3200*p,2,.022,.12);tone(900*p,700*p,.03,.05)},
  no(){tone(330,325,.13,.12,'triangle');tone(262,256,.2,.12,'triangle',.13)}};
export function play(n,...a){if(ctx&&ctx.state==='running'&&!muted)try{S[n](...a)}catch{}}
export const state=()=>ctx?ctx.state:'none';
