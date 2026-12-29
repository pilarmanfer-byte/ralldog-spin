'use strict';
/* ---------- Things that are fun to tweak ---------- */
const SPEEDS = [                       // arm speed in radians per second; cat tricks (null = all) and dodges between them
  { start:.8,  max:1.3, ramp:.012, tricks:['nap','sneeze','turn','dance'], every:[5,9] },
  { start:1.15,max:2.1, ramp:.025, tricks:null, every:[4,8] },
  { start:1.6, max:2.9, ramp:.035, tricks:null, every:[4,8] },
];
const JUMP_V = 6.2, GRAVITY = 15;      // jump strength, gravity while playing
const RUN = 1.6, RUN_ACC = 11;         // sideways speed and acceleration (radians along the ring)
const ARC = 1.12;                      // how far left and right you can go from the front (radians)
const LAUNCH = 1;                      // how hard hits throw you: try 1.5 for silly
const FLOP_GRAVITY = 10.5, BOUNCE = .66; // gravity and floor bounciness while flopping
const FLOP_MIN = .9, FLOP_MAX = 2.8;   // seconds: from FLOP_MIN on, pressing jump gets you up early
const SLOWMO = .55;                    // seconds of slow motion after a hit (0 turns it off)
const HIT_WINDOW = .07;                // half-width of the arm when testing hits (radians): smaller is kinder

const BONE_POINTS = 3, BONE_LIFE = 6.5, BONE_EVERY = [2.5,5];   // bones: value, seconds on screen, seconds between them
const CLOSE_POINTS = 2;                // bonus for dodging at the very last moment
const CLOSE_JUMP = .85, CLOSE_DUCK = .25; // how close counts: height over the arm (m), seconds since ducking
const TRICKS = { turn:0, nap:0, sneeze:1, dance:2, burst:3, fake:4, double:5, 'switch':6 };   // streak needed before the cat uses each trick

const DOVE_POINTS = 5, DOVES = 1, DOVE_REACH = 1.05;             // points per dove, how many at once, how easy they are to hit (m)
const DOVE_EVERY = [12,20], DOVE_HEIGHT = [2.75,3.3];             // seconds between doves, how high they fly (m)
const DOVE_BOOST = 5.6;                                         // hitting one relaunches you across the ring at this speed (m/s)
const DOVE_LIFT = [7,9.5];                                      // ...and upward: often right off the top of the screen (m/s)

/* ---------- World measurements ---------- */
const TAU = Math.PI*2, FRONT = Math.PI/2;
const RING = 2.7, ARM_LEN = 3.7, LOW_Y = .32, HIGH_Y = 1.32, ARM_R = .19;
const PLAT = 4.1, RIM = 4.45, GRASS = -.8;
const COL_JUMP = '#19c9a3', COL_DUCK = '#ff8b2e', INK = '#15132b';
const FONT = '"Avenir Next","Segoe UI",system-ui,sans-serif';
const $ = id => document.getElementById(id);
const clamp = (v,a,b) => v<a?a:v>b?b:v;
const lerp = (a,b,t) => a+(b-a)*t;
const mod = (a,m) => ((a%m)+m)%m;
const wrap = a => mod(a+Math.PI,TAU)-Math.PI;
const rnd = (a,b) => a+Math.random()*(b-a);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get(k,d){ try { return localStorage.getItem(k) ?? d; } catch { return d; } },
                set(k,v){ try { localStorage.setItem(k,v); } catch {} } };

/* ---------- Camera: a real perspective projection onto the 2D canvas ---------- */
const cv = $('c'), screen2d = cv.getContext('2d'); let g = screen2d;
let W=0, H=0, F=1, CX=0, CY=0, bg, platform, rimFront;
const CAM = {y:3.9, z:9.5}, camLen = Math.hypot(3.1,9.5);
const fy = -3.1/camLen, fz = -9.5/camLen;        // looking at (0, .8, 0)
function proj(x,y,z) {
  const dy=y-CAM.y, dz=z-CAM.z, d=Math.max(dy*fy+dz*fz,1.5), s=F/d;
  return { x:CX+x*s, y:CY-(dy*-fz+dz*fy)*s, s, d };
}
function resize() {
  const dpr = Math.min(devicePixelRatio||1, 2);
  W=innerWidth; H=innerHeight;
  cv.width=W*dpr; cv.height=H*dpr; g.setTransform(dpr,0,0,dpr,0,0);
  // Fit the whole attraction between the score bar and the bottom (or the touch pads / menu)
  const portrait = H>W;
  const top = mode==='menu' ? (portrait && W<=560 ? 145 : H*.17) : 74;
  const bottom = mode==='menu' ? H*.24 : (touchUI && portrait ? Math.min(130,W*.22)+40 : 6);
  F=1; CX=CY=0;
  const yTop=Math.min(proj(0,3.2,0).y, mode==='menu'?0:proj(0,3.2,RING).y), yBot=proj(0,-.55,RIM).y, half=proj(portrait?3.75:4.9,0,0).x;
  F = Math.min((H-top-bottom)/(yBot-yTop), W/2/half);
  CX = W/2; CY = top + (H-top-bottom)/2 - F*(yTop+yBot)/2;
  paintBackground(dpr); paintPlatform(dpr);
}
function seeded(n) { return ()=>{ n=(n*16807)%2147483647; return n/2147483647; }; }      // same meadow every time
function tuft(b,x,y,h,color,R,blades=5) {
  b.strokeStyle=color; b.lineCap='round'; b.lineWidth=Math.max(.7,h*.11); b.beginPath();
  for (let i=0;i<blades;i++) { const t=i/(blades-1)-.5, lean=t*h*1.1+(R()-.5)*h*.4, top=h*(1-Math.abs(t)*.7)*(.8+R()*.4); b.moveTo(x+t*h*.5,y); b.quadraticCurveTo(x+t*h*.6,y-top*.6,x+lean,y-top); }
  b.stroke();
}
function paintMeadow(b,hz,u) {
  const R=seeded(77), D=H-hz, c=proj(0,GRASS,0), pool=c.s*8.5;
  let gr=b.createLinearGradient(0,hz,0,H); gr.addColorStop(0,'#5d6f55'); gr.addColorStop(.12,'#3f6550'); gr.addColorStop(1,'#173833');
  b.fillStyle=gr; b.fillRect(0,hz,W,D);
  b.save(); b.beginPath(); b.rect(0,hz,W,D); b.clip();
  for (let i=0;i<26;i++) {                                        // soft uneven patches, flatter toward the horizon
    const t=R()**1.5, x=R()*W, y=hz+D*t, w=u*lerp(9,38,t)*(.6+R()); b.fillStyle=i%2?'rgba(116,160,96,.1)':'rgba(10,34,44,.16)';
    b.beginPath(); b.ellipse(x,y,w,w*lerp(.1,.26,t),0,0,TAU); b.fill(); }
  b.save(); b.translate(c.x,c.y); b.scale(1,.42);                 // pool of light around the ride
  gr=b.createRadialGradient(0,0,pool*.3,0,0,pool); gr.addColorStop(0,'rgba(255,200,120,.5)'); gr.addColorStop(.5,'rgba(235,190,110,.2)'); gr.addColorStop(1,'rgba(235,190,110,0)');
  b.fillStyle=gr; b.fillRect(-pool,-pool,2*pool,2*pool); b.restore();
  const lit=(x,y)=>clamp(1.15-Math.hypot(x-c.x,(y-c.y)/.42)/pool,0,1);
  const mix=(p,q,k)=>`rgb(${p.map((v,i)=>Math.round(lerp(v,q[i],k)))})`;
  const n=Math.round(clamp(W*D/330,500,2200)), T=[];
  for (let i=0;i<n;i++) T.push([R()*W,R()**1.25]);
  T.sort((p,q)=>p[1]-q[1]);
  T.forEach(([x,t],i)=>{ const y=hz+D*t+u*.5, L=lit(x,y), h=u*lerp(.55,3.1,t)*(.7+R()*.6), tone=i%3;
    tuft(b,x,y,h,mix(tone===0?[24,62,52]:tone===1?[50,98,68]:[74,122,76],[186,186,96],L*(tone?.75:.35)),R);
    if (i%17===0) {                                               // wildflowers, some closed for the night
      const col=['#f3e9ff','#ffd27a','#e58fb0'][i/17%3|0], r=Math.max(.8,h*.17), fx=x+h*.2, fy=y-h*1.15;
      b.strokeStyle='#3d6b4c'; b.lineWidth=Math.max(.6,h*.07); b.beginPath(); b.moveTo(x,y); b.quadraticCurveTo(x,y-h*.6,fx,fy); b.stroke();
      b.fillStyle=col; for (let k=0;k<5;k++) { b.beginPath(); b.arc(fx+Math.cos(k*TAU/5)*r,fy+Math.sin(k*TAU/5)*r*.75,r*.72,0,TAU); b.fill(); }
      b.fillStyle='#8a5a2c'; b.beginPath(); b.arc(fx,fy,r*.5,0,TAU); b.fill(); }
  });
  b.restore();
  for (let x=-u*2;x<W+u*4;x+=u*(1.6+R()*1.6)) {                   // hedge line hides the hard horizon
    b.fillStyle=R()<.5?'#2b3f4a':'#334b4c'; b.beginPath(); b.ellipse(x,hz+u*.5,u*(1.6+R()*1.3),u*(.9+R()*1.1),0,Math.PI,TAU); b.fill(); }
}
function paintBackground(dpr) {
  bg = document.createElement('canvas'); bg.width=W*dpr; bg.height=H*dpr;
  const b=bg.getContext('2d'); b.scale(dpr,dpr);
  const hz = Math.max(proj(0,GRASS,-60).y, H*.2)+Math.min(W,H)*.03, u=Math.min(W,H)/100;
  const dot=(x,y,r,c)=>{ b.fillStyle=c; b.beginPath(); b.arc(x,y,r,0,TAU); b.fill(); };
  let gr=b.createLinearGradient(0,0,0,hz); gr.addColorStop(0,'#1b1a44'); gr.addColorStop(.55,'#6b3f86'); gr.addColorStop(1,'#ff9a6b');
  b.fillStyle=gr; b.fillRect(0,0,W,hz+2);
  for (let i=0;i<50;i++) dot(W*mod(i*.618,1),hz*.6*mod(i*.377,1),(i%3+1)*.5,'rgba(255,255,255,.55)');
  b.fillStyle='#573a7c'; b.beginPath(); b.moveTo(0,hz);                     // distant hills
  for (let x=0;x<=W+8;x+=8) b.lineTo(x,hz-u*(5+3*Math.sin(x/W*7)+2*Math.sin(x/W*17+1))); b.lineTo(W,hz); b.fill();
  const night='#2c2350', wx=W*.84, wr=Math.min(u*15,hz*.42), wy=hz-wr*1.12;  // fairground silhouette
  b.strokeStyle=night; b.lineWidth=u*.5; b.beginPath(); b.arc(wx,wy,wr,0,TAU); b.stroke();
  b.lineWidth=u*.25; b.beginPath(); for (let i=0;i<12;i++) { b.moveTo(wx,wy); b.lineTo(wx+Math.cos(i*TAU/12)*wr,wy+Math.sin(i*TAU/12)*wr); } b.stroke();
  b.lineWidth=u*.8; b.beginPath(); b.moveTo(wx-wr*.5,hz); b.lineTo(wx,wy); b.lineTo(wx+wr*.5,hz); b.stroke();
  for (let i=0;i<12;i++) { const x=wx+Math.cos(i*TAU/12)*wr, y=wy+Math.sin(i*TAU/12)*wr; dot(x,y+u*.6,u*1.1,night); dot(x,y,u*.35,'#ffd98a'); }
  for (const [x,w,h] of [[.06,13,11],[.17,10,8],[.29,8,6],[.68,9,7]]) {
    const X=W*x; b.fillStyle=night; b.beginPath(); b.moveTo(X-w*u/2,hz); b.lineTo(X-w*u/2,hz-h*u*.45); b.lineTo(X,hz-h*u); b.lineTo(X+w*u/2,hz-h*u*.45); b.lineTo(X+w*u/2,hz); b.fill();
    b.fillStyle='#ffc46b'; b.beginPath(); b.moveTo(X-u,hz); b.lineTo(X,hz-h*u*.35); b.lineTo(X+u,hz); b.fill();
  }
  paintMeadow(b,hz,u);
  const n=Math.max(2,Math.round(W/320));                                    // strings of lights
  for (let i=0;i<n;i++) { const x0=W*i/n, x1=W*(i+1)/n, y0=hz*.3, sag=hz*.28, at=t=>[lerp(x0,x1,t),y0+sag*4*t*(1-t)*.6];
    b.strokeStyle='rgba(20,16,45,.7)'; b.lineWidth=1.5; b.beginPath(); for (let k=0;k<=20;k++) b.lineTo(...at(k/20)); b.stroke();
    for (let k=1;k<9;k++) { const [x,y]=at(k/9); dot(x,y+3,9,'rgba(255,205,120,.16)'); dot(x,y+3,2.8,'#ffe2a6'); } }
}

/* ---------- Sound: everything is synthesised, no files ---------- */
let ac, master, soundOn = store.get('ralldog-sound','1')==='1';
function wakeAudio() {
  if (!ac) { const A=window.AudioContext||window.webkitAudioContext; if(!A) return;
    ac=new A(); master=ac.createGain(); master.gain.value=soundOn?.35:0; master.connect(ac.destination); }
  if (ac.state!=='running') ac.resume().catch(()=>{});
}
function tone(f0,f1,dur,type='sine',vol=.5,delay=0) {
  if (!ac || !soundOn || mode==='menu' || ac.state!=='running') return;
  const t=ac.currentTime+delay, o=ac.createOscillator(), a=ac.createGain();
  o.type=type; o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(f1,t+dur);
  a.gain.setValueAtTime(.0001,t); a.gain.exponentialRampToValueAtTime(vol,t+.012); a.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(a).connect(master); o.start(t); o.stop(t+dur+.02);
}
let noiseBuf;
function thud(vol,freq=500,dur=.16) {        // filtered noise: the body of every impact
  if (!ac || !soundOn || mode==='menu' || ac.state!=='running') return;
  if (!noiseBuf) { noiseBuf=ac.createBuffer(1,ac.sampleRate*.5,ac.sampleRate); const d=noiseBuf.getChannelData(0); for (let i=0;i<d.length;i++) d[i]=Math.random()*2-1; }
  const t=ac.currentTime, n=ac.createBufferSource(), f=ac.createBiquadFilter(), a=ac.createGain();
  n.buffer=noiseBuf; f.type='lowpass'; f.frequency.setValueAtTime(freq,t); f.frequency.exponentialRampToValueAtTime(70,t+dur);
  a.gain.setValueAtTime(vol,t); a.gain.exponentialRampToValueAtTime(.0001,t+dur); n.connect(f).connect(a).connect(master); n.start(t); n.stop(t+dur);
}
const sfx = {
  jump:i=>tone(170+i*30,330+i*40,.13,'triangle',.3),
  duck:()=>thud(.25,900,.1),
  point:n=>tone(440*2**([0,3,5,7,10][n%5]/12),440*2**([0,3,5,7,10][n%5]/12),.12,'triangle',.28),
  smack:p=>{ thud(1.6,2600,.22); tone(150,42,.38,'sine',1); tone(420,90,.3,'sawtooth',.1+.04*p); },
  land:v=>{ thud(clamp(v*.16,.1,1),700,.15); tone(95,50,.14,'sine',clamp(v*.1,.05,.6)); },
  shove:()=>{ thud(.7,1200,.1); tone(210,110,.1,'triangle',.3); },
  bone:()=>{ tone(620,620,.07,'triangle',.35); tone(930,930,.14,'triangle',.35,.07); },
  dove:()=>{ [0,.07,.14,.21].forEach(d=>tone(700-d*900,420,.05,'triangle',.3,d)); thud(.5,3000,.12); },
  close:()=>tone(300,1200,.16,'sine',.3),
  beat:n=>{ thud(.4,n%2?300:1800,.08); tone([220,277,330,277][n%4],[220,277,330,277][n%4],.16,'triangle',.25); },
  sneeze:()=>{ thud(1.3,5000,.35); tone(700,160,.25,'sawtooth',.12); },
  warn:()=>[0,.16,.32].forEach(d=>tone(330,330,.09,'square',.12,d)),
  streak:()=>[440,554,659,880].forEach((f,i)=>tone(f,f,.16,'triangle',.3,i*.07)),
  turn:()=>{ tone(240,90,.45,'sawtooth',.14); tone(90,240,.45,'sawtooth',.14,.5); },
};

/* ---------- Game state ---------- */
let mode='menu', speedIx=clamp(+store.get('ralldog-speed','0')||0,0,2);
let touchUI = matchMedia('(hover: none) and (pointer: coarse)').matches;
let ang=0, omega=0, target=1, dir=1, passes=0, nextTrick=3, turnT=0, dirNext=1;   // turnT>0 while changing direction
let trick=null, lastTrick='', armSwap=0, faceOff=0, headYaw=0;      // what the cat is up to; armSwap 0 to .5 = arms trading heights
let bones=[], nextBone=2, doves=[], nextDove=4;
let pair=null, pairK=0;                                  // 'low' or 'high' while both arms share a height; pairK 0..1 = how far they have moved
const armY = arm => { const a=arm ? HIGH_Y-(HIGH_Y-LOW_Y)*armSwap : LOW_Y+(HIGH_Y-LOW_Y)*armSwap; return pair && (arm===1)===(pair==='low') ? lerp(a,pair==='low'?LOW_Y:HIGH_Y,pairK) : a; };
const isLow = arm => pair && pairK>=.5 ? pair==='low' : arm===0;
let armWob=0, armWobV=0, time=0, shake=0, spun=0;
let slow=0, zoom=0; const focus={x:0,y:1,z:0};      // slow motion and camera punch-in after a hit
let players=[], parts=[], ripples=[], texts=[];

/* ---------- Dogs: a soft skeleton of springy points ----------
   While playing, every point is pulled toward a pose, so it wobbles like jelly.
   When hit, the pull is switched off and only the bones remain: ragdoll dog. */
const HIP=0,CHEST=1,HEAD=2,PAWL=3,PAWR=4,FOOTL=5,FOOTR=6,EARL=7,EARR=8,TAIL=9;
const RAD=[.2,.23,.28,.09,.09,.1,.1,.06,.06,.06];
const BONES=[[HIP,CHEST,.4],[CHEST,HEAD,.42],[HIP,HEAD,.76],[CHEST,PAWL,.5],[CHEST,PAWR,.5],[HIP,FOOTL,.56],[HIP,FOOTR,.56],[FOOTL,FOOTR,.42],[HIP,TAIL,.45]];
const POSE = {
  stand:[[0,.6,0],[0,1,0],[0,1.42,.05],[-.36,.86,.2],[.36,.86,.2],[-.23,.09,.05],[.23,.09,.05]],
  duck: [[0,.28,0],[0,.46,.05],[0,.66,.14],[-.4,.2,.25],[.4,.2,.25],[-.36,.09,.05],[.36,.09,.05]],
  air:  [[0,.64,0],[0,1.04,0],[0,1.45,.04],[-.5,1.2,.1],[.5,1.2,.1],[-.3,.3,.18],[.26,.38,.18]],
};
const SKINS=[
  { fur:'#c98247', dark:'#3b2118', ear:'#6e3b22', light:'#f3dfc4', scarf:'#e63b55' },
  { fur:'#8792a8', dark:'#1f2638', ear:'#414c66', light:'#eef1f6', scarf:'#5b8cff' },
];
function makePlayer(i,n) {
  const a = n===1 ? FRONT : FRONT+(i===0?.62:-.62);           // player 1 on the left
  const p = { i, skin:SKINS[i], a, w:0, left:false, right:false, stride:0, look:0, inv:0, streak:0, hits:0, lastArm:0, duckT:0, close:false, doves:0, air:0, boost:0, path:0, from:null, landed:false, done:[-9,-9],
    x:Math.cos(a)*RING, z:Math.sin(a)*RING, y:0, vy:0, rx:0, rz:0,
    state:'play', t:0, score:0, hints:5, duckHeld:false, duckMin:0, buffer:0, duck:0, sq:0, sqv:0,
    headA:0, blink:rnd(1,4), rel:[9,9], happy:0, bot:false, pts:[] };
  p.rx=p.x; p.rz=p.z;
  for (let k=0;k<10;k++) { const o=POSE.stand[k]||[0,1,0]; p.pts.push({x:p.x+o[0],y:o[1],z:p.z+o[2],vx:0,vy:0,vz:0}); }
  return p;
}
function press(p,what,down) {
  if (!p) return;
  if (what==='jump') { if (down) p.buffer=.16; }
  else { if (down && !p.duckHeld) { p.duckMin=.38; if (p.state==='play') sfx.duck(); } p.duckHeld=down; }
}

/* ---------- Simulation ---------- */
// Seconds until an arm arrives, counting how the player is moving
const armTime = (p,arm) => armGap(p,arm)/Math.max(Math.abs(omega)-p.w*dir,.25);
const armGap = (p,arm) => mod((p.a-(ang+arm*Math.PI))*dir, TAU);  // angle until an arm (0 low, 1 high) arrives
const active = () => players.filter(p=>p.state==='play');
function stepArms(dt) {
  if (turnT>0) {                                       // a real reverse and a fake one start exactly the same
    const before=turnT; turnT-=dt;
    const k=1-clamp(turnT/1.1,0,1), fake=trick?.kind==='fake', half=before>.55&&turnT<=.55;
    if (fake) omega=target*dir*(1-.92*Math.sin(k*Math.PI));
    else { if (k>.5) dir=dirNext; omega=target*Math.cos(k*Math.PI)*-dirNext; }     // slow down, stop, go the other way
    if (half) say(fake?'FAKE!':'REVERSE!',0,3.1,0,'#ffd27a',.9);
    if (turnT<=0) { omega=target*dir; trick=null; }
  } else {
    let goal=target, acc=1.2;
    if (trick) {
      trick.t+=dt;
      if (trick.kind==='burst') {                      // wind up, then sprint
        const go=trick.t>.9; goal=go?Math.min(3.4,target*1.7):target*.75; acc=go?4:2;
        if (trick.t>3) trick=null;
      } else if (trick.kind==='nap') {                 // dozes off, then wakes with a jolt
        goal=trick.t<2.8?target*.25:target; acc=trick.t<2.8?2:6;
        if (trick.t>(trick.n||0)*.8 && trick.t<2.6) { trick.n=(trick.n||0)+1; say('Z',.5+trick.n*.12,2.9,.3,'#cfd6ff',1.2); }
        if (trick.t>2.8 && !trick.up) { trick.up=true; say('!',0,3.1,0,'#ff8a7a',.6); sfx.warn(); armWobV+=2; }
        if (trick.t>3.4) trick=null;
      } else if (trick.kind==='dance') {               // speeds up and slows down on the beat
        goal=Math.min(3.4,target*(1+.5*Math.sin(trick.t*TAU/1.1))); acc=9;
        if (trick.t>(trick.n||0)*.55) { const n=trick.n=(trick.n||0)+1; sfx.beat(n); if (n%2) say('♪',rnd(-.9,.9),2.9,.3,['#ffd27a','#7df5dc','#ff9ec0'][n%3],.8); }
        if (trick.t>4.4) trick=null;
      } else if (trick.kind==='sneeze') {              // a gust that slides everybody sideways
        goal=target*.55; acc=3;
        if (trick.t>1.1 && !trick.done && (armsClear(.9,.3) || trick.t>5)) { trick.done=true; trick.t=1.1; sneeze(); }
        if (trick.done && trick.t>1.7) trick=null;
      } else if (trick.kind==='double') {              // both arms low (jump, jump!) or both high (duck, duck!) for a while
        const move=trick.go||trick.back; if (move||trick.wait) { goal=target*.5; acc=3; }
        if (trick.wait) { if (trick.t>.8 && armsClear(1.05,.25)) { trick.t=0; trick.wait=false; if (pairK<.5) trick.go=true; else trick.back=true; } }
        else if (move) {
          const was=isLow(0)===isLow(1); pairK=clamp(trick.go?trick.t/.4:1-trick.t/.4,0,1);
          if (was!==(isLow(0)===isLow(1))) for (const p of players) p.hints=Math.max(p.hints,2);
          if (trick.t>=.4) { if (trick.back) { pair=null; pairK=0; trick=null; } else { trick.go=false; trick.t=0; } }
        } else if (trick.t>5) { trick.wait=true; trick.t=0; sfx.warn(); }
      } else if (trick.kind==='switch') {              // arms slow down and flash, then trade heights when nobody is near
        goal=target*.5; acc=3;
        if (!trick.go) {
          if (trick.t>.8 && armsClear(1.05,.25)) { trick.go=true; trick.t=0; }
          else if (trick.t>5) trick=null;
        } else {
          const k=trick.t/.4; armSwap=clamp(k<.5||!trick.done?k:1-k,0,.5);
          if (k>=.5 && !trick.done) {                  // halfway up the arms are level: from here the other one is the low one
            trick.done=true; ang+=Math.PI; faceOff+=Math.PI;
            for (const p of players) { p.rel.reverse(); p.done=[-9,-9]; p.hints=Math.max(p.hints,1); }
          }
          if (k>=1) { armSwap=0; trick=null; }
        }
      }
    }
    omega += clamp(goal*dir-omega,-dt*acc,dt*acc);
  }
  ang = mod(ang+omega*dt,TAU); spun+=Math.abs(omega)*dt;
  armWobV += (-armWob*160-armWobV*5)*dt; armWob += armWobV*dt;
  // The head turns with the arms, but looks at you while it is up to something
  headYaw+=(trick?0:omega*dt)+wrap((trick?FRONT:ang+faceOff+FRONT)-headYaw)*Math.min(1,dt*(trick?9:5));
  if (!trick && passes>=nextTrick && mode==='play') pickTrick();
}
// Is every arm at least `secs` away from everybody, and past them by `past` radians?
const armsClear = (secs,past) => active().every(p=>{ const d=mod(armGap(p,0),Math.PI); return d>Math.abs(omega)*secs && Math.PI-d>past; });
function sneeze() {
  const side=Math.random()<.5?-1:1;                    // +1 blows to the right of the screen
  say('CHOO!',0,3.1,0,'#7df5dc',.9); sfx.sneeze(); armWobV+=5; if (!calm) shake=Math.max(shake,.22);
  for (const p of players) { if (p.state==='play') { p.w-=side*(p.duck>.5?1.4:3); p.sqv-=2; } else if (p.state==='flop') for (const q of p.pts) q.vx+=side*3.5; }
  for (const b of doves) b.vx+=side*1.5;
  for (let k=0;k<34;k++) parts.push({x:rnd(-.3,.3),y:rnd(.5,2.4),z:rnd(.6,2.6),vx:side*rnd(5,12),vy:rnd(0,1.5),vz:rnd(-.5,1),color:['#dff8ff','#7df5dc'][k%2],kind:'streak',t:0,life:rnd(.3,.7),r:.08,spin:0});
}
function pickTrick() {
  if (players.some(p=>p.state!=='play')) return;
  const heat=Math.max(...players.map(p=>p.streak));
  // Turning starts only when no arm is close to anybody, so it is always fair
  const clear=players.every(p=>{ const d=mod(armGap(p,0),Math.PI); return d>1 && Math.PI-d>.45; });
  let pool=(SPEEDS[speedIx].tricks||Object.keys(TRICKS)).filter(k=>heat>=TRICKS[k]);
  if (pool.length>1) pool=pool.filter(k=>k!==lastTrick);
  if (!clear) return;
  const kind=pool[Math.floor(Math.random()*pool.length)];
  trick={kind,t:0}; lastTrick=kind; nextTrick=passes+Math.floor(rnd(...SPEEDS[speedIx].every))*players.length;
  if (kind==='turn'||kind==='fake') { turnT=1.1; dirNext=kind==='turn'?-dir:dir; sfx.turn(); say('?!',0,3.1,0,'#fff',.5); if (kind==='turn') players.forEach(p=>p.done=[-9,-9]); }
  else {
    if (kind==='double') { pair=Math.random()<.5?'low':'high'; pairK=0; trick.wait=true; }
    if (kind!=='nap' && kind!=='dance') sfx.warn();
    say({burst:'FASTER!','switch':'SWITCH!',nap:'NAP TIME',dance:'DANCE!',sneeze:'AH... AH...',double:pair==='low'?'BOTH LOW!':'BOTH HIGH!'}[kind],0,3.1,0,'#ffd27a',1.2);
  }
}

/* Bones: they float between the two arms, or up where only a jump can reach */
function stepBones(dt) {
  nextBone-=dt;
  if (nextBone<=0 && bones.length<2 && active().length) {
    nextBone=rnd(...BONE_EVERY); let bestScore=1e9, a=FRONT;
    for (let i=0;i<12;i++) { const c=FRONT+rnd(-1,1)*(ARC-.08), d=players.map(p=>Math.abs(p.a-c));      // not on top of anyone, and a fair race for two
      const v=(Math.min(...d)<.45?5:0)+(d.length>1?Math.abs(d[0]-d[1]):0)+(bones.some(b=>Math.abs(b.a-c)<.4)?5:0); if (v<bestScore) { bestScore=v; a=c; } }
    bones.push({a,x:Math.cos(a)*RING,z:Math.sin(a)*RING,y:Math.random()<.45?2.35:.8,t:0});
  }
  for (const b of bones) { b.t+=dt;
    for (const p of players) {
      const got = p.state==='play' ? Math.abs(p.a-b.a)*RING<.5 && b.y>p.y-.1 && b.y<p.y+lerp(1.8,1,p.duck)
        : p.state==='flop' && [HIP,CHEST,HEAD].some(k=>Math.hypot(p.pts[k].x-b.x,p.pts[k].y-b.y,p.pts[k].z-b.z)<.5);   // catching one mid-flop counts too
      if (got && !b.gone) { b.gone=true; p.score+=BONE_POINTS; p.happy=.35; sfx.bone(); say('+'+BONE_POINTS,b.x,b.y+.4,b.z,'#fff',.8); showScore(p);
        for (let k=0;k<10;k++) puff(b.x,b.y,b.z,['#fff','#ffd27a'][k%2],4,'streak'); }
    }
  }
  bones=bones.filter(b=>!b.gone && b.t<BONE_LIFE);
}
/* Doves: they glide across the ride at flop height. A launched dog can bowl them over;
   they lose some feathers and their dignity, then fly off. */
function stepDoves(dt) {
  nextDove-=dt;
  if (nextDove<=0 && doves.length<DOVES) {
    nextDove=rnd(...DOVE_EVERY); const d=Math.random()<.5?-1:1, edge=W/2/proj(0,2.5,1.5).s+.8;
    doves.push({d,x:-d*edge,edge,y0:rnd(...DOVE_HEIGHT),z:rnd(.8,2),y:0,vx:d*rnd(1.1,1.9),vy:0,vz:0,ph:rnd(0,TAU),t:0,hit:0,spin:0});
  }
  for (const b of doves) {
    b.t+=dt;
    if (!b.hit) {
      b.ph+=dt*13; b.x+=b.vx*dt; b.y=b.y0+Math.sin(b.t*1.7+b.z)*.22;
      const near=players.find(p=>p.state==='flop'); if (near) b.z+=(clamp(near.pts[HIP].z,0,3)-b.z)*dt*2.5;      // a little luck: drift into the flight path
      for (const p of players) if (p.state==='flop' && !b.hit && [HIP,CHEST,HEAD,PAWL,PAWR,FOOTL,FOOTR].some(k=>Math.hypot(p.pts[k].x-b.x,p.pts[k].y-b.y,p.pts[k].z-b.z)<DOVE_REACH)) {
        const c=p.pts[CHEST]; b.hit=1; b.t=0; p.doves++; p.score+=DOVE_POINTS;
        b.vx=c.vx*.7+rnd(-1,1); b.vz=c.vz*.4; b.vy=1.2;
        // Near the edge you ricochet back over the whole ring, otherwise you just keep going
        const h=p.pts[HIP], way=h.x*Math.sign(c.vx)>.8?-Math.sign(h.x):Math.sign(c.vx)||1, ux=way*DOVE_BOOST-c.vx, uz=(2.3-h.z)*.7-c.vz;
        const up=rnd(...DOVE_LIFT)-h.vy;
        for (const q of p.pts) { q.vx+=ux; q.vz+=uz; q.vy+=up; }                                   // the whole body gets a second launch
        p.boost=1.5; p.landed=false; p.lastArm=p.t;
        p.air=.8;                                                                                  // and time to enjoy it
        for (let k=0;k<16;k++) puff(b.x,b.y,b.z,['#fff','#dfe4f2'][k%2],3.2,'feather');
        impact(b.x,b.y,b.z,.9); sfx.dove(); showScore(p);
        say((p.doves>1?p.doves+' DOVES! +':'DOVE! +')+DOVE_POINTS,b.x,b.y+.5,b.z,'#fff',1);
      }
    } else if (b.t<.75) {                              // tumbling
      b.vy-=7*dt; b.spin+=dt*13*b.d; b.x+=b.vx*dt; b.y=Math.max(.5,b.y+b.vy*dt); b.z+=b.vz*dt;
    } else {                                           // recovered, and leaving in a hurry
      b.ph+=dt*26; b.spin*=1-Math.min(1,dt*9); b.d=b.x<0?-1:1; b.vx+=(b.d*3.4-b.vx)*dt*3; b.vy+=(3-b.vy)*dt*3; b.x+=b.vx*dt; b.y+=b.vy*dt;
    }
  }
  doves=doves.filter(b=>Math.abs(b.x)<=b.edge+.1 && b.y<6);
}
function drawDove(b) {
  const p=proj(b.x,b.y,b.z), flap=b.hit&&b.t<.75?-.5:Math.sin(b.ph), O='#2b2d4a';
  g.save(); g.translate(p.x,p.y); g.scale(p.s*b.d*.95,p.s*.95); g.rotate(b.spin*b.d-.06); g.lineJoin=g.lineCap='round'; g.lineWidth=.035; g.strokeStyle=O;
  const shape=(c,f)=>{ g.fillStyle=c; g.beginPath(); f(); g.closePath(); g.stroke(); g.fill(); };
  const wing=(c,k)=>shape(c,()=>{ g.moveTo(.1,-.05); g.quadraticCurveTo(.06,-.32*k,-.16,-.52*k); g.quadraticCurveTo(-.2,-.3*k,-.27,-.27*k); g.quadraticCurveTo(-.22,-.12*k,-.15,-.02); });
  wing('#b4bcd4',flap*.85+.12);
  shape('#d5dbea',()=>{ g.moveTo(-.18,-.05); g.lineTo(-.46,-.09); g.lineTo(-.44,.0); g.lineTo(-.47,.07); g.lineTo(-.16,.06); });
  shape('#f7f8fc',()=>{ g.moveTo(-.24,0); g.quadraticCurveTo(-.05,-.15,.14,-.12); g.quadraticCurveTo(.2,-.23,.3,-.2); g.quadraticCurveTo(.4,-.15,.34,-.05); g.quadraticCurveTo(.24,.15,.02,.13); g.quadraticCurveTo(-.14,.12,-.24,0); });
  g.fillStyle='#f2a25c'; g.beginPath(); g.moveTo(.365,-.15); g.lineTo(.45,-.105); g.lineTo(.36,-.085); g.fill();
  g.fillStyle=O; if (b.hit) { g.lineWidth=.02; g.beginPath(); g.moveTo(.26,-.16); g.lineTo(.31,-.11); g.moveTo(.31,-.16); g.lineTo(.26,-.11); g.stroke(); g.lineWidth=.035; } else { g.beginPath(); g.arc(.29,-.135,.02,0,TAU); g.fill(); }
  wing('#e6eaf5',flap);
  g.restore();
}
function drawBone(b) {
  if (b.t>BONE_LIFE-1.6 && Math.sin(b.t*18)<-.2) return;             // about to vanish
  const p=proj(b.x,b.y+Math.sin(b.t*4)*.05,b.z), u=p.s*Math.min(1,b.t*5), turn=Math.cos(b.t*2.6);
  g.save(); g.translate(p.x,p.y); g.rotate(-.5); g.scale(u*(.35+.65*Math.abs(turn)),u); g.lineCap='round';
  for (const [w,c] of [[.07,INK],[0,'#fff6e2']]) { g.strokeStyle=g.fillStyle=c; g.lineWidth=.13+w; g.beginPath(); g.moveTo(-.2,0); g.lineTo(.2,0); g.stroke();
    for (const [x,y] of [[-.24,-.08],[-.24,.08],[.24,-.08],[.24,.08]]) { g.beginPath(); g.arc(x,y,.095+w/2,0,TAU); g.fill(); } }
  g.restore();
}

function launch(p,tx,tz,pow,low,lift) {        // switch the muscles off and throw the skeleton
  p.state='flop'; p.t=0; p.hits=1; p.doves=0; p.air=0; p.boost=0; p.path=0; p.lastArm=0; p.landed=false; p.lastB=0; p.from=[p.x,p.z]; p.streak=0;
  p.hints=Math.max(p.hints,2); p.duckMin=0; p.buffer=0; p.w=0;
  pow*=LAUNCH; lift*=LAUNCH; const inX=-Math.cos(p.a)*1.5, inZ=-Math.sin(p.a)*1.5;   // a little inward, so the arms get another go
  p.pts.forEach((q,k)=>{
    const feet=k===FOOTL||k===FOOTR, head=k===HEAD||k===EARL||k===EARR;
    const m=pow*(low ? (feet?2:head?.15:.95) : (head?1.8:feet?.15:.95));   // hit low: feet fly; hit high: head flies
    q.vx=tx*m+inX+rnd(-.7,.7); q.vz=tz*m+inZ+rnd(-.4,.4); q.vy=lift+(low&&feet?2:0)+rnd(-.4,.4);
  });
  showScore(p);
}
function impact(x,y,z,big) {                    // everything that makes a hit feel heavy
  if (mode!=='play') return;
  if (!calm) { shake=Math.max(shake,.28*big); if (big>.8) { slow=SLOWMO; Object.assign(focus,{x,y,z}); } }
  parts.push({x,y,z,vx:0,vy:0,vz:0,kind:'flash',color:'#fff',t:0,life:.22,r:.75*big,spin:0});
  for (let k=0;k<16*big;k++) puff(x,y,z,['#fff','#ffd27a'][k%2],9*big,'streak');
  if (touchUI) navigator.vibrate?.(big>.8?60:25);
}
function knock(p,low) {
  const s=Math.sign(omega-p.w)||1, tx=-Math.sin(p.a)*s, tz=Math.cos(p.a)*s, rel=Math.abs(omega-p.w);   // running into the arm hurts more
  const h=p.pts[low?FOOTL:HEAD], pow=2.9+rel*1.1;
  launch(p,tx,tz,pow,low,4.4+rel*.45);
  armWobV+=low?-4:4; impact(h.x,h.y,h.z,1); sfx.smack(rel);
  target=Math.max(SPEEDS[speedIx].start,target*.85);
}
function scorePoint(p,close) {
  p.score+=1+(close?CLOSE_POINTS:0); p.streak++; passes++; p.hints=Math.max(0,p.hints-1); p.happy=.35;
  target=Math.min(SPEEDS[speedIx].max,target+SPEEDS[speedIx].ramp/players.length);
  sfx.point(p.streak);
  if (close) { sfx.close(); say('CLOSE! +'+CLOSE_POINTS,p.x,p.y+2,p.z,'#7df5dc',.9);
    if (mode==='play' && players.length===1 && !calm) { slow=Math.max(slow,SLOWMO*.55); Object.assign(focus,{x:p.x,y:1,z:p.z}); } }
  if (p.streak%10===0) {
    say(p.streak+' IN A ROW',p.x,2.6,p.z,'#ffd27a',1.3); sfx.streak();
    for (let k=0;k<26;k++) puff(p.x,1.4,p.z,[p.skin.scarf,'#ffd27a','#fff'][k%3],6,'conf');
  }
  if (mode==='play' && !p.bot && p.streak>best()) store.set('ralldog-best-'+speedIx,p.streak);
  showScore(p);
}
const best = () => +store.get('ralldog-best-'+speedIx,'0')||0;
function botPlay(p) {            // the dogs play by themselves behind the menu
  const lo=armTime(p,0), hi=armTime(p,1); p.duckHeld=false;
  for (const arm of [0,1]) { const t=armTime(p,arm); if (isLow(arm)) { if (p.y===0 && t<.38) p.buffer=.05; } else if (t<.4 || armGap(p,arm)>TAU-.2) p.duckHeld=true; }
  if (p.goal===undefined || Math.random()<.006) p.goal=players.length>1 ? FRONT+(p.i?-1:1)*rnd(.3,1) : FRONT+rnd(-1,1);
  const b=bones.find(b=>players.length<2||(b.a>FRONT)===(p.i===0)), d=(b?b.a:p.goal)-p.a, calmNow=Math.min(lo,hi)>.8;
  if (b && b.y>2 && Math.abs(d)<.12 && p.y===0 && lo>1.2 && hi>1.2) p.buffer=.05;
  p.left=calmNow&&d>.1; p.right=calmNow&&d<-.1;
}
function stepPlayer(p,dt) {
  p.t+=dt; p.buffer-=dt; p.duckMin-=dt; p.happy-=dt; p.inv-=dt; p.blink-=dt; if (p.blink<-.13) p.blink=rnd(1.5,4.5);
  if (p.bot) botPlay(p);
  const wantDuck=p.duckHeld||p.duckMin>0, steer=(p.left?1:0)-(p.right?1:0);   // screen left = growing angle
  p.look+=(-steer-p.look)*Math.min(1,dt*12);

  if (p.state==='play') {
    const ducked=wantDuck&&p.y<=0, goal=steer*RUN*(ducked?.35:1), acc=RUN_ACC*(p.y>0?.55:ducked?.3:1);   // duck while running to slide
    p.w+=clamp(goal-p.w,-acc*dt,acc*dt); p.a+=p.w*dt;
    if (Math.abs(p.a-FRONT)>ARC) { p.a=FRONT+Math.sign(p.a-FRONT)*ARC; p.w*=-.3; }
    p.x=Math.cos(p.a)*RING; p.z=Math.sin(p.a)*RING;
    if (p.y===0) p.stride+=p.w*dt*7.5;
    if (p.y<=0 && p.buffer>0) { p.vy=JUMP_V; p.y=.001; p.buffer=0; p.duckMin=0; p.sqv+=3; sfx.jump(p.i); }
    if (p.y>0) {
      if (wantDuck && p.vy>-8) p.vy-=60*dt;            // duck in the air to drop quickly
      p.vy-=GRAVITY*dt; p.y+=p.vy*dt;
      if (p.y<=0) { p.sqv=clamp(p.vy*.6,-6,0); sfx.land(-p.vy*.4); ripple(p.x,p.z,.9); p.y=0; p.vy=0; dust(p.x,0,p.z,5); }
    }
    p.duck=clamp(p.duck+(wantDuck&&p.y<.5?dt:-dt)*11,0,1); p.duckT=p.duck>0?p.duckT+dt:0;
    for (let arm=0;arm<2;arm++) {
      const rel=wrap(ang+arm*Math.PI-p.a), was=p.rel[arm]; p.rel[arm]=rel;
      if (p.inv>0) continue;
      if (Math.abs(rel)<HIT_WINDOW) {
        const low=isLow(arm), hit = low ? p.y<.28 : p.y<HIGH_Y+.05 && p.y+lerp(1.65,.95,p.duck)>HIGH_Y-.1;
        if (hit) { knock(p,low); break; }
        if (Math.abs(was)>=HIT_WINDOW) p.close=!low&&p.duckT<CLOSE_DUCK;
        if (low && p.y<CLOSE_JUMP) p.close=true;
      } else if (Math.abs(was)<HIT_WINDOW && Math.sign(rel)===Math.sign(omega) && spun-p.done[arm]>2) { p.done[arm]=spun; scorePoint(p,p.close); }
    }
  } else if (p.state==='flop') {
    const c=p.pts[CHEST]; p.boost-=dt; p.path+=Math.hypot(c.vx,c.vz)*dt;
    for (const q of p.pts) q.vx-=steer*4.5*dt;         // steer your fall
    if (p.t>FLOP_MIN && p.buffer>0 || p.t>FLOP_MAX+p.air && p.pts[HIP].y<2) {
      const h=p.pts[HIP], a=h.z>0?Math.atan2(h.z,h.x):h.x>0?0:Math.PI;
      p.state='rise'; p.t=0; p.buffer=0; p.duck=0; p.from=[h.x,Math.max(h.y-.6,GRASS),h.z]; p.a=clamp(a,FRONT-ARC,FRONT+ARC);
      p.x=Math.cos(p.a)*RING; p.z=Math.sin(p.a)*RING; [p.rx,p.y,p.rz]=p.from; sfx.jump(p.i);
    }
  } else {                                             // spring back onto the ring
    const k=clamp(p.t/.6,0,1);
    p.rx=lerp(p.from[0],p.x,k); p.rz=lerp(p.from[2],p.z,k); p.y=lerp(p.from[1],0,k)+4*k*(1-k)*1.3;
    if (k===1) { p.state='play'; p.y=0; p.vy=0; p.w=0; p.inv=1.1; p.rel=[9,9]; p.duckMin=0; p.sqv=-4; ripple(p.x,p.z,.9); dust(p.x,0,p.z,6); sfx.land(3); }
  }
  p.sqv+=(-p.sq*260-p.sqv*13)*dt; p.sq=clamp(p.sq+p.sqv*dt,-.35,.3);
  stepBody(p,dt);
}
let shoveT=0;
function stepContacts(dt) {                      // two dogs: shove, stomp, or bowl each other over
  shoveT-=dt; if (players.length<2) return;
  const [a,b]=players;
  if (a.state==='play' && b.state==='play') {
    const gap=(a.a-b.a)*RING, near=Math.abs(gap)<.72;
    for (const [p,o] of [[a,b],[b,a]]) { const top=o.y+lerp(1.3,.75,o.duck);
      if (near && p.vy<0 && p.y<top && p.y>top-.4) { p.y=top; p.vy=5.6; o.sqv=-6; o.vy=Math.min(o.vy,-2); sfx.shove(); impact(p.x,top,p.z,.4); return; } }
    if (near && Math.abs(a.y-b.y)<1) {
      const n=Math.sign(gap)||1, push=(.72-Math.abs(gap))/RING/2, v=(b.w-a.w)*n;
      a.a+=n*push; b.a-=n*push;
      if (v>0) { const j=v*.85; a.w+=n*j; b.w-=n*j;                      // bouncy exchange of speed
        if (v>.6 && shoveT<0) { shoveT=.2; sfx.shove(); a.sqv-=2; b.sqv-=2; impact((a.x+b.x)/2,1+a.y,(a.z+b.z)/2,.35); } }
    }
    return;
  }
  for (const [p,o] of [[a,b],[b,a]]) if (p.state==='flop' && o.state==='play' && o.inv<=0) for (const k of [HIP,CHEST,HEAD]) {
    const q=p.pts[k], dx=o.x-q.x, dz=o.z-q.z, D=Math.hypot(dx,dz)||1e-3, sp=Math.hypot(q.vx,q.vz);
    if (D<.5 && q.y>o.y && q.y<o.y+lerp(1.7,.95,o.duck) && sp>2.2 && (q.vx*dx+q.vz*dz)>0) {
      launch(o,q.vx/sp,q.vz/sp,2.2+sp*.55,q.y<o.y+.7,4.5); impact(q.x,q.y,q.z,.9); sfx.smack(1);
      say('DOUBLE',q.x,2.2,q.z,'#ffd27a',1); for (const u of p.pts) { u.vx*=.35; u.vz*=.35; } return;
    }
  }
  if (a.state==='flop' && b.state==='flop') for (let i=0;i<7;i++) for (let j=0;j<7;j++) {   // tangled heap
    const p=a.pts[i], q=b.pts[j], dx=p.x-q.x, dy=p.y-q.y, dz=p.z-q.z, D=Math.hypot(dx,dy,dz)||1e-3, m=RAD[i]+RAD[j];
    if (D<m) { const f=(m-D)/D*8; p.vx+=dx*f; p.vy+=dy*f; p.vz+=dz*f; q.vx-=dx*f; q.vy-=dy*f; q.vz-=dz*f; }
  }
}
function dust(x,y,z,n) { for (let k=0;k<n;k++) puff(x,y+.08,z,'rgba(255,255,255,.5)',2,'dot'); }
function stepBody(p,dt) {
  const P=p.pts, flop=p.state==='flop', air=p.state==='play'?clamp(p.y*3,0,1):p.state==='rise'?1:0, run=clamp(Math.abs(p.w)/RUN,0,1)*(1-air)*(1-p.duck);
  const px=p.state==='play'?p.x:p.rx, pz=p.state==='play'?p.z:p.rz;
  const bob=Math.sin(time*5+p.i*2)*.018, st=1+p.sq, wide=1-p.sq*.7;
  for (let k=0;k<7;k++) {
    const q=P[k];
    if (flop) { q.vy-=FLOP_GRAVITY*dt; const R=Math.hypot(q.x,q.z); if (R>3.3 && p.boost<=0) { const f=(R-3.3)*16*dt/R; q.vx-=q.x*f; q.vz-=q.z*f; } continue; }   // flights curve back over the ring
    const a=POSE.stand[k], b=POSE.duck[k], c=POSE.air[k];
    let ox=lerp(lerp(a[0],c[0],air),b[0],p.duck), oy=lerp(lerp(a[1],c[1],air),b[1],p.duck), oz=lerp(a[2],b[2],p.duck);
    if (k<5) oy+=bob*(k+1)*.6;
    ox-=p.w*(k===HEAD?.13:k===CHEST?.07:k>=FOOTL?-.03:0);          // lean into the run
    const leg=Math.sin(p.stride*2+(k===FOOTR||k===PAWL?Math.PI:0));
    if (k>=FOOTL) { oy+=Math.max(0,leg)*.26*run; ox+=Math.cos(p.stride*2+(k===FOOTR?Math.PI:0))*.16*run; }
    else if (k>=PAWL) { oy+=leg*.16*run; oz+=leg*.12*run; }
    const s=420, d=22, vy=p.state==='play'?p.vy:0, vx=p.state==='play'?-Math.sin(p.a)*p.w*RING:0, vz=p.state==='play'?Math.cos(p.a)*p.w*RING:0;
    q.vx+=((px+ox*wide-q.x)*s-(q.vx-vx)*d)*dt;
    q.vy+=((p.y+oy*st-q.y)*s-(q.vy-vy)*d)*dt;
    q.vz+=((pz+oz-q.z)*s-(q.vz-vz)*d)*dt;
  }
  // Ears and tail are always floppy
  const hd=P[HEAD], ca=Math.cos(p.headA), sa=Math.sin(p.headA);
  for (let k=EARL;k<=TAIL;k++) P[k].vy-=9*dt;
  const wag=Math.sin(time*(p.happy>0?22:11)+p.i)*.3;
  if (!flop) { const q=P[TAIL],h=P[HIP]; q.vx+=((h.x+.12+wag-q.x)*160-q.vx*9)*dt; q.vy+=((h.y+.34-q.y)*160-q.vy*9)*dt; q.vz+=((h.z-.25-q.z)*160-q.vz*9)*dt; }
  for (const q of P) {
    const sp=Math.hypot(q.vx,q.vy,q.vz); if (sp>14) { const f=14/sp; q.vx*=f; q.vy*=f; q.vz*=f; }
    q.ox=q.x; q.oy=q.y; q.oz=q.z; q.x+=q.vx*dt; q.y+=q.vy*dt; q.z+=q.vz*dt; q.hit=0; q.arm=0; q.rim=false; q.wall=false; q.inVx=q.vx; q.inVy=q.vy;
  }
  if (flop) for (let it=0;it<5;it++) {
    for (const [a,b,len] of BONES) stick(P[a],P[b],len,a===HIP&&b===HEAD?.35:.9);
    P.forEach((q,k)=>collide(q,RAD[k]));
  }
  for (const [k,s] of [[EARL,-1],[EARR,1]]) {
    const ex=s*.22, ey=.14, q=P[k], ax=hd.x+ex*ca+ey*sa, ay=hd.y-ex*sa+ey*ca, az=hd.z;
    let dx=q.x-ax, dy=q.y-ay, dz=q.z-az; const L=Math.hypot(dx,dy,dz)||1e-3, f=.32/L;
    q.x=ax+dx*f; q.y=ay+dy*f; q.z=az+dz*f;
    const out=(q.x-hd.x)*ca-(q.y-hd.y)*sa;             // keep ears on the outside of the head
    if (out*s<.27) { q.x+=(s*.27-out)*ca*.4; q.y-=(s*.27-out)*sa*.4; }
  }
  for (const q of P) {
    const wasVy=q.vy; q.vx=(q.x-q.ox)/dt; q.vy=(q.y-q.oy)/dt; q.vz=(q.z-q.oz)/dt;
    if (q.wall && Math.abs(q.inVx)>.5) q.vx=-Math.sign(q.x)*Math.abs(q.inVx)*.5;
    if (q.hit) { if (wasVy<-1) q.vy=-wasVy*(q.hit===1?BOUNCE:.35); q.vx*=.985; q.vz*=.985;
      if (q.rim) { const R=Math.hypot(q.x,q.z), o=(q.vx*q.x+q.vz*q.z)/R; if (o>-2) { const j=(o+2)*.5; q.vx-=q.x/R*j; q.vz-=q.z/R*j; } } }   // the rim springs you back in
  }
  if (flop) {                                            // contacts may bounce a dog, never fire it like a cannon
    let gain=0; for (let k=0;k<7;k++) gain+=(P[k].vy-P[k].inVy)/7;
    if (gain>1.6) for (const q of P) q.vy-=gain-1.6;
  }
  for (const k of [EARL,EARR]) { P[k].vx*=.975; P[k].vz*=.975; P[k].vy*=.985; }
  if (flop) {
    const h=P[HIP], c=P[CHEST], struck=P.slice(0,7).some(q=>q.arm);
    const down=[HIP,CHEST,HEAD].find(k=>P[k].hit && P[k].vy>1);
    if (down!==undefined && p.t-p.lastB>.18) { const q=P[down], v=q.vy; p.lastB=p.t; ripple(q.x,q.z,.6+v*.2); sfx.land(v*1.3); dust(q.x,q.y-RAD[down],q.z,4+v|0); if (!calm&&mode==='play') shake=Math.max(shake,v*.02);
      if (!p.landed && p.t>.3) { p.landed=true; say(p.path.toFixed(1)+' m',h.x,1.1,h.z,'#fff',1.1); } }
    if (struck && p.t>.45 && p.t-p.lastArm>.5) {        // the arm catches you again: juggle!
      p.lastArm=p.t; p.hits++; const s=Math.sign(omega)||1, R=Math.hypot(c.x,c.z)||1, tx=-c.z/R*s, tz=c.x/R*s, pow=(1.6+Math.abs(omega)*R*.45)*LAUNCH;
      for (const q of P) { q.vx+=tx*pow+c.x/R*.8; q.vz+=tz*pow+c.z/R*.8; q.vy=Math.max(q.vy,0)+rnd(3,4.6)*LAUNCH; }
      impact(c.x,c.y,c.z,.6); sfx.smack(.5); armWobV+=2; say('×'+p.hits,c.x,c.y+.9,c.z,'#ffd27a',.9);
    }
  }
  const wantA=Math.atan2(hd.x-P[CHEST].x,hd.y-P[CHEST].y);
  p.headA=wrap(p.headA+wrap(wantA-p.headA)*Math.min(1,dt*(flop?18:14)));
}
function stick(a,b,len,k) {
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,L=Math.hypot(dx,dy,dz)||1e-3,f=(L-len)/L*.5*k;
  a.x+=dx*f;a.y+=dy*f;a.z+=dz*f; b.x-=dx*f;b.y-=dy*f;b.z-=dz*f;
}
function collide(q,r) {
  let R=Math.hypot(q.x,q.z)||1e-3;
  if (R<.62+r && q.y<2.7) { const f=(.62+r)/R; q.x*=f; q.z*=f; R=.62+r; }          // the pillar
  for (let arm=0;arm<2;arm++) {                                                    // arms shove flopping dogs around
    const a=ang+arm*Math.PI, c=Math.cos(a), s=Math.sin(a), along=q.x*c+q.z*s;
    if (along<.5||along>ARM_LEN) continue;
    const side=-q.x*s+q.z*c, up=q.y-armY(arm), D=Math.hypot(side,up)||1e-3, m=ARM_R+r;
    if (D<m) { const f=(m-D)/D*.35; q.x-=s*side*f; q.z+=c*side*f; q.y+=Math.abs(up)*f+.004; q.arm=1; }
  }
  R=Math.hypot(q.x,q.z)||1e-3;
const SKIRT=RIM+.34;                                    // from outside, the ride is a wall: no popping up through it
  if (R<SKIRT && (q.y<-.25 || Math.hypot(q.ox,q.oz)>=SKIRT-.02 && q.y<.28+r-.1)) { const f=SKIRT/R; q.x*=f; q.z*=f; R=SKIRT; }
  const onRim=Math.abs(R-RIM)<.32, fl = R<RIM-.32 ? 0 : onRim ? .28 : GRASS;
  if (q.y<fl+r && (R>RIM+.32 || q.y>-.25)) { q.y=fl+r; q.hit=fl===GRASS?2:1; q.rim=onRim; }
  q.z=clamp(q.z,-5.5,3.9);
  const edge=Math.min(7,W/2/proj(0,q.y,q.z).s-r-.25);      // invisible wall: never leave the screen
  if (Math.abs(q.x)>edge) { q.x=Math.sign(q.x)*edge; q.wall=true; }
}
function step(dt) {
  time+=dt; stepArms(dt); players.forEach(p=>stepPlayer(p,dt)); stepContacts(dt); stepBones(dt); stepDoves(dt);
  shake=Math.max(0,shake-dt);
  for (const o of parts) { o.t+=dt; o.vy-=o.kind==='flash'?0:o.kind==='feather'?3*dt:o.kind==='conf'?5*dt:7*dt; o.x+=o.vx*dt; o.y+=o.vy*dt; o.z+=o.vz*dt; if(o.kind==='feather'){o.vx*=.97;o.vz*=.97;o.vy=Math.max(o.vy,-.55);o.x+=Math.sin(o.t*5+o.spin)*.006;} if(o.kind==='conf'){o.vx*=.985;o.vy=Math.max(o.vy,-1.6);} }
  parts=parts.filter(o=>o.t<o.life);
  ripples.forEach(r=>r.t+=dt); ripples=ripples.filter(r=>r.t<.5);
  texts.forEach(t=>t.t+=dt); texts=texts.filter(t=>t.t<t.life);
}
function puff(x,y,z,color,v,kind) { const a=rnd(0,TAU); parts.push({x,y,z,vx:Math.cos(a)*rnd(.2,v)*.6,vy:rnd(.3,1)*v,vz:Math.sin(a)*rnd(0,v)*.4,color,kind,t:0,life:kind==='conf'?rnd(1,1.8):kind==='feather'?rnd(1.2,2.4):kind==='streak'?rnd(.15,.4):rnd(.4,.8),r:rnd(.05,.11),spin:rnd(-8,8)}); }
function ripple(x,z,size) { ripples.push({x,z,size,t:0}); }
function say(s,x,y,z,color,life) { texts.push({s,x,y,z,color,life,t:0}); }

/* ---------- Drawing ---------- */
const sprites={};
function ballSprite(color) {                 // shaded balloon, drawn once per colour
  if (sprites[color]) return sprites[color];
  const c=document.createElement('canvas'); c.width=c.height=128; const b=c.getContext('2d');
  b.beginPath(); b.arc(64,64,62,0,TAU); b.fillStyle=color; b.fill(); b.clip();
  let gr=b.createRadialGradient(48,38,20,64,60,70); gr.addColorStop(0,'rgba(255,255,255,.28)'); gr.addColorStop(.5,'rgba(255,255,255,0)'); gr.addColorStop(1,'rgba(40,10,80,.38)');
  b.fillStyle=gr; b.fillRect(0,0,128,128);
  return sprites[color]=c;
}
function ball(x,y,z,r,color) { const p=proj(x,y,z), R=r*p.s; g.drawImage(ballSprite(color),p.x-R,p.y-R,R*2,R*2); }
const shades={};
function shade(c,k) { return shades[c+k] ??= '#'+[1,3,5].map(i=>clamp(Math.round(parseInt(c.substr(i,2),16)*(k<1?k:1)+(k>1?(255-parseInt(c.substr(i,2),16))*(k-1):0)),0,255).toString(16).padStart(2,'0')).join(''); }
function tube(A,B,ha,hb,r,c,SIDES=10) {       // a piece of tube from A to B as real 3D facets; ha, hb = level sideways direction at each end
  let pa,pb;
  for (let i=0;i<=SIDES;i++) {
    const f=i/SIDES*TAU, u=Math.sin(f)*r, v=Math.cos(f)*r;
    const qa=proj(A[0]+ha[0]*v,A[1]+u,A[2]+ha[1]*v), qb=proj(B[0]+hb[0]*v,B[1]+u,B[2]+hb[1]*v);
    if (i) {
      const m=(i-.5)/SIDES*TAU, ny=Math.sin(m), nx=ha[0]*Math.cos(m), nz=ha[1]*Math.cos(m);
      if (nx*(0-A[0])+ny*(CAM.y-A[1])+nz*(CAM.z-A[2])>-.35) {          // facing the camera
        const light=clamp(.8+ny*.38-nx*.12+nz*.05,.45,1.22);
        g.beginPath(); g.moveTo(pa.x,pa.y); g.lineTo(qa.x,qa.y); g.lineTo(qb.x,qb.y); g.lineTo(pb.x,pb.y); g.closePath();
        g.fillStyle=g.strokeStyle=shade(c,Math.round(light*25)/25); g.lineWidth=.8; g.lineJoin='round'; g.fill(); g.stroke();
      }
    }
    pa=qa; pb=qb;
  }
}
function hull(P) {                   // outline around a set of points
  P=[...P].sort((a,b)=>a.x-b.x||a.y-b.y); const half=Q=>{ const o=[]; for (const p of Q) { while (o.length>1 && (o.at(-1).x-o.at(-2).x)*(p.y-o.at(-2).y)-(o.at(-1).y-o.at(-2).y)*(p.x-o.at(-2).x)<=0) o.pop(); o.push(p); } o.pop(); return o; };
  g.beginPath(); for (const p of [...half(P),...half(P.reverse())]) g.lineTo(p.x,p.y); g.closePath();
}
function floorPath(r,y,a0=0,a1=TAU,x=0,z=0) {
  const n=Math.max(4,Math.ceil((a1-a0)*9));
  for (let i=0;i<=n;i++) { const a=lerp(a0,a1,i/n), p=proj(x+Math.cos(a)*r,y,z+Math.sin(a)*r); g.lineTo(p.x,p.y); }
}
// The inflatable never moves, so it is painted once per screen size: back part and front rim separately
function paintPlatform(dpr) {
  const layer=f=>{ const c=document.createElement('canvas'); c.width=W*dpr; c.height=H*dpr; g=c.getContext('2d'); g.scale(dpr,dpr); f(); g=screen2d; return c; };
  const rim=front=>{ const N=96, Q=[];
    for (let i=0;i<N;i++) { const a=i/N*TAU, b=(i+1)/N*TAU; if ((Math.sin((a+b)/2)>=0)===front) Q.push([a,b,i]); }
    Q.sort((p,q)=>Math.sin((p[0]+p[1])/2)-Math.sin((q[0]+q[1])/2));
    for (const [a,b,i] of Q) tube([Math.cos(a)*RIM,.04,Math.sin(a)*RIM],[Math.cos(b)*RIM,.04,Math.sin(b)*RIM],[Math.cos(a),Math.sin(a)],[Math.cos(b),Math.sin(b)],.36,(i>>3)%2?'#d23a55':'#efe4d4',20); };
  platform=layer(()=>{ paintFloor(); rim(false);
    const R=seeded(5); for (let i=0;i<150;i++) { const a=lerp(-.12,Math.PI+.12,R()), d=RIM+.24+R()*.22, p=proj(Math.cos(a)*d,GRASS,Math.sin(a)*d); tuft(g,p.x,p.y+2,p.s*(.12+R()*.11),['#2c5743','#56813f','#8c9a4e'][i%3],R); } });   // grass growing against the ride
  rimFront=layer(()=>rim(true));
}
function paintFloor() {
  g.fillStyle='rgba(8,8,30,.45)'; g.beginPath(); floorPath(RIM+.7,GRASS); g.fill();
  // Side of the inflatable
  g.beginPath(); floorPath(RIM+.28,0,Math.PI,TAU); floorPath(RIM+.22,GRASS,0,Math.PI); g.closePath(); g.fillStyle='#a52843'; g.fill();
  for (let i=0;i<28;i+=2) { const a=i/28*TAU, b=(i+1)/28*TAU; if (Math.sin((a+b)/2)<0) continue;
    g.beginPath(); floorPath(RIM+.28,0,a,b); const p=proj(Math.cos(b)*(RIM+.22),GRASS,Math.sin(b)*(RIM+.22)),q=proj(Math.cos(a)*(RIM+.22),GRASS,Math.sin(a)*(RIM+.22));
    g.lineTo(p.x,p.y); g.lineTo(q.x,q.y); g.closePath(); g.fillStyle='#e8dccb'; g.fill(); }
  for (let i=0;i<12;i++) {
    g.beginPath(); const c=proj(0,0,0); g.moveTo(c.x,c.y); floorPath(RIM,0,i/12*TAU,(i+1)/12*TAU+.01); g.closePath();
    g.fillStyle=i%2?'#3f63b5':'#4a71c6'; g.fill();
  }
  g.lineWidth=.04*proj(0,0,0).s; g.strokeStyle='rgba(255,255,255,.16)';
  g.beginPath(); floorPath(1.5,0); g.stroke();
  g.beginPath(); floorPath(RING+.45,0,FRONT-ARC-.2,FRONT+ARC+.2); g.lineTo(proj(Math.cos(FRONT+ARC+.2)*(RING-.45),0,Math.sin(FRONT+ARC+.2)*(RING-.45)).x,proj(0,0,Math.sin(FRONT+ARC+.2)*(RING-.45)).y);
  for (let i=20;i>=0;i--) { const a=lerp(FRONT-ARC-.2,FRONT+ARC+.2,i/20), p=proj(Math.cos(a)*(RING-.45),0,Math.sin(a)*(RING-.45)); g.lineTo(p.x,p.y); }
  g.closePath(); g.fillStyle='rgba(255,255,255,.1)'; g.fill();                     // the track you can run along
}
function drawFloor() {
  for (const p of players) if (p.state!=='flop') { g.beginPath(); floorPath(.55,0,0,TAU,p.x,p.z); g.lineWidth=.07*proj(p.x,0,p.z).s; g.strokeStyle=p.skin.scarf; g.stroke(); }
  for (const b of bones) { g.beginPath(); floorPath(.26,0,0,TAU,b.x,b.z); g.fillStyle=b.y>2?'rgba(25,201,163,.75)':'rgba(255,246,226,.5)'; g.fill(); }   // green = jump for it
  g.fillStyle='rgba(10,14,50,.25)'; for (const b of doves) if (Math.hypot(b.x,b.z)<RIM-.5) { g.beginPath(); floorPath(.2,0,0,TAU,b.x,b.z); g.fill(); }
  for (const r of ripples) { const k=r.t/.5; g.beginPath(); floorPath(.4+k*r.size,0,0,TAU,r.x,r.z); g.lineWidth=(1-k)*7; g.strokeStyle=`rgba(255,255,255,${.8*(1-k)})`; g.stroke(); }
  // Shadows tell you where the arms really are
  g.lineCap='round'; g.fillStyle='rgba(10,14,50,.38)';
  for (let arm=0;arm<2;arm++) {
    const a=ang+arm*Math.PI, c=Math.cos(a), s=Math.sin(a), w=arm?.15:.2;
    g.beginPath(); for (const [r,d] of [[.5,w],[ARM_LEN,w],[ARM_LEN+.12,0],[ARM_LEN,-w],[.5,-w]]) { const p=proj(c*r-s*d,0,s*r+c*d); g.lineTo(p.x,p.y); } g.fill();
  }
  g.beginPath(); floorPath(.85,0); g.fill();
  for (const p of players) { const h=p.pts[HIP], R=Math.hypot(h.x,h.z), y=R<RIM+.3?0:GRASS, k=clamp(1-(h.y-y)*.22,.35,1);
    g.beginPath(); floorPath(.5*k,y,0,TAU,h.x,h.z); g.fill(); }
}
function drawPillar() {
  const a0=proj(0,0,0), n=10, h=1.95;
  for (let i=0;i<n;i++) {                                 // turning stripes
    const a=ang+faceOff+i/n*TAU, b=a+TAU/n, A=wrap(a-FRONT), B=A+TAU/n;
    if (Math.max(Math.cos(A),Math.cos(B))<-.05) continue;
    g.beginPath(); for (const [t,y,r] of [[a,0,.68],[b,0,.68],[b,h*.5,.52],[b,h,.56],[a,h,.56],[a,h*.5,.52]]) { const p=proj(Math.cos(t)*r,y,Math.sin(t)*r); g.lineTo(p.x,p.y); }
    g.closePath(); g.fillStyle=i%2?'#2d2850':'#f0a02c'; g.fill();
  }
  const s=a0.s, x0=a0.x-.7*s, gr=g.createLinearGradient(x0,0,x0+1.4*s,0);
  gr.addColorStop(0,'rgba(255,255,255,.2)'); gr.addColorStop(.35,'rgba(255,255,255,.1)'); gr.addColorStop(1,'rgba(40,10,80,.45)');
  g.fillStyle=gr; g.beginPath(); for (const [x,y] of [[-.68,0],[-.52,h/2],[-.56,h],[.56,h],[.52,h/2],[.68,0]]) { const p=proj(x,y,0); g.lineTo(p.x,p.y); } g.fill();
  // The cheeky cat on top: its face turns with the arms
  const mood=trick?.kind, beat=mood==='dance'?Math.abs(Math.sin(trick.t*TAU/1.1)):0;
  const face=headYaw, R=.66, cy=2.35+beat*.14+(mood==='nap'?-.06+Math.sin(time*2.5)*.03:mood==='sneeze'?(trick.done?-.12:Math.min(trick.t,1.1)*.14):0);
  const on=(yaw,pitch,r=R)=>{ const c=Math.cos(pitch), X=Math.cos(yaw)*c, Y=Math.sin(pitch), Z=Math.sin(yaw)*c; const p=proj(X*r,cy+Y*r,Z*r); p.f=Z*.96+Y*.2; p.vis=Y*.161+Z*.987>.069; return p; };
  const cf=Math.cos(face), sf=Math.sin(face);
  const at=(side,up,fwd)=>proj(cf*fwd-sf*side,cy+up,sf*fwd+cf*side);
  // Ears are cones standing on the head. First the whole ear, then the head over it, then only the
  // facets whose foot is on the visible side of the head: so it turns from front to back without a jump.
  const ear=(sd,front)=>{
    const N=20, base=[]; for (let k=0;k<N;k++) { const t=k/N*TAU, a=Math.cos(.38), b=Math.sin(.38)*Math.cos(t), v=Math.sin(.3)*Math.sin(t);
      const side=sd*(.6*a+.8*b), up=.8*a-.6*b, L=Math.hypot(side,up,v), q=at(side/L*R,up/L*R,v/L*R); q.vis=(up*.161+(sf*v+cf*side)*.987)/L>.069; base.push(q); }
    const T=at(sd*.6,1.04,0), show=front?base.filter(q=>q.vis):base; if (!show.length) return;
    const c=proj(0,cy,0); g.save();
    if (front) { g.beginPath(); g.arc(c.x,c.y,R*c.s,0,TAU); g.clip(); }      // beyond the head the first pass is already right
    hull([T,...show]); g.fillStyle='#4d4279'; g.strokeStyle='#2d2850'; g.lineWidth=.045*s; g.lineJoin='round'; g.stroke(); g.fill(); g.restore();
    const open=clamp(sf*2.2,0,1);                          // inside of the ear, fading in as the face comes round
    if (front && open>0) { g.save(); hull([T,...base]); g.clip(); const m=[at(sd*.58,.92,.05),at(sd*.27,.62,.2),at(sd*.5,.46,.2)]; g.globalAlpha=open; g.fillStyle='#a8718f'; g.beginPath(); m.forEach(q=>g.lineTo(q.x,q.y)); g.closePath(); g.fill(); g.restore(); }
  };
  const whiskers=front=>{ g.strokeStyle='#15132b'; g.lineCap='round'; g.lineWidth=.02*s;
    for (const d of [-1,1]) for (const v of [-.12,-.02]) { const A=on(face+d*.75,v), B=on(face+d*1.15,v*1.8+.03,R*1.12); if (front && !A.vis) continue; g.beginPath(); g.moveTo(A.x,A.y); g.lineTo(B.x,B.y); g.stroke(); } };
  whiskers(false); for (const d of cf>0?[-1,1]:[1,-1]) ear(d,false);      // far ear first
  ball(0,cy,0,R,'#5d5092');
  for (const d of cf>0?[-1,1]:[1,-1]) ear(d,true);
  // A patch painted on the ball itself, so it narrows and slides out of sight naturally. `lid` cuts off the top.
  const spot=(yaw,pitch,w,h,color,lid=9)=>{
    g.beginPath(); let n=0;
    for (let k=0;k<32;k++) { const t=k/32*TAU, v=Math.min(Math.sin(t)*h,lid), q=on(face+yaw+Math.cos(t)*w/R/Math.cos(pitch),pitch+v/R); if (q.vis) { g.lineTo(q.x,q.y); n++; } }
    if (n>2) { g.closePath(); g.fillStyle=color; g.fill(); }
  };
  const shut=mood==='nap'&&trick.t<2.8 || mood==='sneeze', cross=trick && mood!=='dance' && !shut;
  for (const d of [-1,1]) {                               // glowing, unimpressed eyes
    if (shut) { spot(d*.42,.17,.15,.03,'#15132b'); continue; }
    const lid=trick?9:.035;                               // half closed when bored, wide open when plotting
    if (!trick) spot(d*.42,.22,.18,.165,'#4d4279');
    spot(d*.42,.2,.16,.14,cross?'#ff5a4d':'#ffd84a',lid); spot(d*.42+(trick?0:dir*.07),.19,trick?.07:.035,.12,'#15132b',lid+.01*.66);
  }
  spot(0,-.02,.07,.05,'#c9748f');
  g.strokeStyle='#15132b'; g.lineWidth=.035*s; g.lineCap='round'; g.beginPath(); let pen=false;
  for (let i=-6;i<=6;i++) { const p=on(face+i*.07,-.32+Math.abs(Math.sin(i/6*Math.PI))*-.12+Math.abs(i)*.018); if (!p.vis) { pen=false; continue; } pen?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y); pen=true; } g.stroke();
  whiskers(true);
}
function drawDog(p) {
  const P=p.pts.map(q=>proj(q.x,q.y,q.z)), s=P[CHEST].s, K=p.skin, flop=p.state==='flop';
  const A=p.headA, ca=Math.cos(A), sa=Math.sin(A), hs=P[HEAD].s*.76;
  const onHead=(x,y)=>({x:P[HEAD].x+(x*ca-y*sa)*hs, y:P[HEAD].y+(x*sa+y*ca)*hs});
  const seg=(a,b,w,c)=>[a,b,w*s,c], mid=(a,b,t)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)}), dot=(a,w,c)=>seg(a,{x:a.x+.01,y:a.y},w,c);
  const bend=(a,b,side,len)=>{ const m=mid(a,b,.5), dx=b.x-a.x, dy=b.y-a.y, L=Math.hypot(dx,dy)||1, slack=Math.sqrt(Math.max(0,(len*s)**2-L*L))*.42; return {x:m.x+dy/L*slack*side,y:m.y-dx/L*slack*side}; };   // knees and elbows
  const limb=(a,b,side,len,w)=>{ const m=bend(a,b,side,len); return [seg(a,m,w*1.15,K.fur),seg(m,b,w,K.fur)]; };
  const hipL={x:P[HIP].x-.1*s*ca,y:P[HIP].y-.1*s*sa}, hipR={x:P[HIP].x+.1*s*ca,y:P[HIP].y+.1*s*sa};
  const shL={x:P[CHEST].x-.17*s*ca,y:P[CHEST].y-.17*s*sa}, shR={x:P[CHEST].x+.17*s*ca,y:P[CHEST].y+.17*s*sa};
  const body=[ seg(P[HIP],P[TAIL],.1,K.ear), ...limb(hipL,P[FOOTL],1,.6,.16), ...limb(hipR,P[FOOTR],-1,.6,.16),
    seg(P[FOOTL],{x:P[FOOTL].x-.06*s,y:P[FOOTL].y},.18,K.light), seg(P[FOOTR],{x:P[FOOTR].x+.06*s,y:P[FOOTR].y},.18,K.light),
    seg(P[HIP],P[CHEST],.36,K.fur), seg(mid(P[HIP],P[CHEST],.75),P[CHEST],.46,K.fur) ];
  const arms=[ ...limb(shL,P[PAWL],1,.5,.13), ...limb(shR,P[PAWR],-1,.5,.13), dot(P[PAWL],.17,K.light), dot(P[PAWR],.17,K.light) ];
  const stroke=(L,o)=>{ g.lineCap='round'; for (const [a,b,w,c] of L) { g.beginPath(); g.moveTo(a.x,a.y); g.lineTo(b.x,b.y); g.lineWidth=w+(o?.05*s:0); g.strokeStyle=o?K.dark:c; g.stroke(); } };
  g.save(); if (p.state==='rise'||p.inv>0) g.globalAlpha=.65+.25*Math.sin(time*22);      // cannot be hit right now
  stroke(body,true); stroke(body,false);
  const belly=mid(P[HIP],P[CHEST],.55); g.fillStyle=K.light; g.beginPath(); g.ellipse(belly.x,belly.y,.12*s,.24*s,A*.6,0,TAU); g.fill();
  stroke(arms,true); stroke(arms,false);
  stroke([seg({x:P[CHEST].x-.13*s*ca+.2*s*sa,y:P[CHEST].y-.13*s*sa-.2*s*ca},{x:P[CHEST].x+.13*s*ca+.2*s*sa,y:P[CHEST].y+.13*s*sa-.2*s*ca},.11,K.scarf)],false);   // collar

  g.save(); g.translate(P[HEAD].x,P[HEAD].y); g.rotate(A); g.scale(hs*(1-p.sq*.3),hs*(1+p.sq*.3));
  const el=(x,y,a,b,c,r=0)=>{ g.fillStyle=c; g.beginPath(); g.ellipse(x,y,a,b,r,0,TAU); g.fill(); };
  el(0,-.02,.4,.38,K.dark); el(0,.16,.27,.24,K.dark); el(0,-.02,.365,.345,K.fur); el(0,.16,.235,.205,K.fur);
  const lx=flop?0:p.look*.07; g.translate(lx,0);
  if (p.i) { el(-.15,-.06,.12,.13,K.light,-.3); el(.15,-.06,.12,.13,K.light,.3); } else el(.16,-.07,.14,.16,K.ear,.2);
  el(0,-.16,.05,.16,K.light); el(0,.17,.19,.155,K.light);
  g.strokeStyle='#1c1418'; g.lineCap='round'; g.lineJoin='round';
  const open=flop||p.state==='rise'||p.y>.1;
  for (const d of [-1,1]) {
    const x=d*.15, y=-.06; g.lineWidth=.035; g.beginPath();
    if (flop) { g.moveTo(x-.05,y-.05); g.lineTo(x+.05,y+.05); g.moveTo(x+.05,y-.05); g.lineTo(x-.05,y+.05); g.stroke(); }
    else if (p.blink<0) { g.moveTo(x-.05,y); g.lineTo(x+.05,y); g.stroke(); }
    else { const L=lookAt(p); el(x,y,.062,.062,'#fff'); el(x+L*.018,y+.005,.042,.048,'#1c1418'); el(x+L*.018+.014,y-.016,.013,.013,'#fff');
      g.strokeStyle=K.dark; g.lineWidth=.045; g.beginPath(); g.moveTo(x-d*.07,y-.055); g.lineTo(x+d*.075,y-.095); g.stroke(); g.strokeStyle='#1c1418'; }
  }
  if (open) { el(0,.235,.085,.07,'#4d1420'); el(flop?.05:0,.27,.045,flop?.1:.035,'#e0697e'); }
  else { g.lineWidth=.028; g.beginPath(); g.moveTo(0,.13); g.lineTo(0,.19); g.moveTo(-.09,.2); g.quadraticCurveTo(-.03,.24,0,.19); g.quadraticCurveTo(.04,.25,.1,.18); g.stroke(); }
  el(0,.09,.065,.045,'#1c1418'); el(-.02,.077,.018,.01,'rgba(255,255,255,.5)');
  g.restore();
  const ears=[seg(onHead(-.27,-.22),P[EARL],.14,K.ear),seg(onHead(.27,-.22),P[EARR],.14,K.ear)];
  stroke(ears,true); stroke(ears,false);
  g.restore();
}
// Off the top of the screen: a magnifier follows the dog and shows how high it is
function drawLens(p) {
  const c=p.pts[CHEST], q=proj(c.x,c.y,c.z), out=p.state!=='play' && q.y<-.15*q.s;
  p.lens=clamp((p.lens||0)+(out?.14:-.14),0,1); if (p.lens<=0) return;
  const R=clamp(Math.min(W,H)*.105,40,68)*p.lens, x=clamp(q.x,R+14,W-R-14), y=74+R+14, k=R/(1.02*q.s), size=clamp(R*.46,17,30);
  g.beginPath(); g.moveTo(x-R*.3,y-R*.93); g.lineTo(x,y-R*1.32); g.lineTo(x+R*.3,y-R*.93); g.closePath(); g.fillStyle=p.skin.scarf; g.fill();
  g.save(); g.beginPath(); g.arc(x,y,R,0,TAU); const gr=g.createLinearGradient(0,y-R,0,y+R); gr.addColorStop(0,'#2a2a63'); gr.addColorStop(1,'#a06aa8'); g.fillStyle=gr; g.fill(); g.clip();
  g.fillStyle='rgba(255,255,255,.35)'; for (let i=0;i<5;i++) g.fillRect(x-R+mod(i*.38,1)*2*R,y-R+mod(i*.27-c.y*.35,1)*2*R*1.3-R*.2,2,R*.3);       // speed lines scroll with height
  g.translate(x,y); g.scale(k,k); g.translate(-q.x,-q.y); drawDog(p); g.restore();
  g.beginPath(); g.arc(x,y,R,0,TAU); g.lineWidth=Math.max(4,R*.09); g.strokeStyle=p.skin.scarf; g.stroke();
  g.beginPath(); g.arc(x,y,R*.82,3.6,4.4); g.lineWidth=R*.07; g.lineCap='round'; g.strokeStyle='rgba(255,255,255,.6)'; g.stroke();
  label(p.pts[HIP].y.toFixed(1)+' m',x,y+R+size*.55,size,'#fff');
}
function lookAt(p) { const low=armGap(p,0)<armGap(p,1), a=ang+(low?0:Math.PI); return clamp(Math.cos(a)*RING-p.x,-1.2,1.2); }
function label(s,x,y,size,color) { g.font=`800 ${size}px ${FONT}`; g.textAlign='center'; g.textBaseline='middle'; g.lineJoin='round';
  const half=g.measureText(s).width/2+8; x=clamp(x,half,Math.max(half,W-half));
  g.lineWidth=size*.2; g.strokeStyle=INK; g.strokeText(s,x,y); g.fillStyle=color; g.fillText(s,x,y); }
function drawHint(p) {        // colour-coded arrow: green = jump, orange = duck (no reading needed)
  if (p.hints<=0 || p.state!=='play' || turnT>0 || armSwap>0 || mode!=='play') return;
  const lo=armTime(p,0), hi=armTime(p,1), low=isLow(lo<hi?0:1), t=Math.min(lo,hi);
  if (t>(low?.55:.9) || low&&p.y>0) return;
  const c=proj(p.x,2.35+Math.sin(time*16)*.06,p.z), u=c.s*.28; g.save(); g.translate(c.x,c.y); if (!low) g.scale(1,-1);
  g.beginPath(); for (const [x,y] of [[0,-1],[.95,.05],[.42,.05],[.42,.9],[-.42,.9],[-.42,.05],[-.95,.05]]) g.lineTo(x*u,y*u); g.closePath();
  g.lineJoin='round'; g.lineWidth=u*.35; g.strokeStyle=INK; g.stroke(); g.fillStyle=low?COL_JUMP:COL_DUCK; g.fill(); g.restore();
}
function draw() {
  g.save();
  if (zoom>.001) { const f=proj(focus.x,focus.y,focus.z), k=1+zoom*.16; g.translate(f.x,f.y); g.scale(k,k); g.translate(-f.x,-f.y); }
  g.drawImage(bg,0,0,W,H);
  g.save(); if (shake>0) g.translate(rnd(-1,1)*shake*20,rnd(-1,1)*shake*20);
  const where=p=>{ const h=p.pts[HIP], R=Math.hypot(h.x,h.z); return R<RIM-(h.z>0?.2:0)?0:h.z>0?1:-1; };   // inside the rim, in front of it, or behind it
  players.filter(p=>where(p)<0).forEach(drawDog);
  g.drawImage(platform,0,0,W,H); drawFloor();
  // Painter's algorithm: collect everything, draw far to near
  const Q=[]; const add=(x,y,z,f)=>Q.push([proj(x,y,z).d,f]);
  add(0,1,0,drawPillar);
  for (let arm=0;arm<2;arm++) {
    const at=i=>{ const r=lerp(.45,ARM_LEN,i/14), a=ang+arm*Math.PI-(omega*.008+(arm?1:-1)*armWob*.05)*(r*r-RING*RING); return [Math.cos(a)*r,armY(arm)+(arm?armWob:-armWob)*r*.12,Math.sin(a)*r]; };
    const flash=trick && (trick.kind==='switch' || trick.kind==='double'&&(trick.wait||trick.go||trick.back)), c=flash&&Math.sin(time*26)>.2?'#fffaf0':isLow(arm)?COL_JUMP:COL_DUCK;
    const side=i=>{ const p=at(Math.max(i-1,0)), q=at(Math.min(i+1,14)), x=q[0]-p[0], z=q[2]-p[2], L=Math.hypot(x,z); return [-z/L,x/L]; };
    for (let i=0;i<14;i++) { const A=at(i), B=at(i+1); add((A[0]+B[0])/2,A[1],(A[2]+B[2])/2,()=>tube(A,B,side(i),side(i+1),ARM_R,i%4===3?'#f4efe6':c)); }
    const T=at(14); add(T[0]*1.02,T[1],T[2]*1.02,()=>ball(T[0],T[1],T[2],ARM_R*1.25,c));
  }
  for (const b of doves) add(b.x,b.y,b.z,()=>drawDove(b));
  for (const b of bones) add(b.x,b.y,b.z,()=>drawBone(b));
  for (const p of players) if (!where(p)) { const h=p.pts[HIP]; add(h.x,.8,h.z,()=>drawDog(p)); }
  Q.sort((a,b)=>b[0]-a[0]); for (const q of Q) q[1]();
  g.drawImage(rimFront,0,0,W,H); players.filter(p=>where(p)>0).forEach(drawDog);
  for (const o of parts) { const p=proj(o.x,o.y,o.z), k=1-o.t/o.life, r=o.r*p.s*(o.kind==='conf'?1:k+.3);
    if (o.kind==='flash') { g.globalAlpha=k; g.strokeStyle='#fff'; g.lineWidth=k*.07*p.s; g.beginPath(); g.arc(p.x,p.y,o.r*p.s*(1.5-k),0,TAU); g.stroke(); g.globalAlpha=1; }
    else if (o.kind==='streak') { const q=proj(o.x-o.vx*.05,o.y-o.vy*.05,o.z-o.vz*.05); g.strokeStyle=o.color; g.lineCap='round'; g.lineWidth=.05*p.s*k; g.beginPath(); g.moveTo(p.x,p.y); g.lineTo(q.x,q.y); g.stroke(); }
    else if (o.kind==='feather') { g.save(); g.translate(p.x,p.y); g.rotate(Math.sin(o.t*5+o.spin)*.9+o.spin); g.globalAlpha=Math.min(1,k*3); g.fillStyle=o.color; g.beginPath(); g.ellipse(0,0,.13*p.s,.042*p.s,0,0,TAU); g.fill(); g.restore(); }
    else if (o.kind==='conf') { g.save(); g.translate(p.x,p.y); g.rotate(o.t*o.spin); g.scale(1,Math.cos(o.t*o.spin*1.3)); g.fillStyle=o.color; g.fillRect(-r,-r*.6,r*2,r*1.2); g.restore(); }
    else { g.fillStyle=o.color; g.beginPath(); g.arc(p.x,p.y,r,0,TAU); g.fill(); } }
  players.forEach(drawHint);
  for (const t of texts) { const p=proj(t.x,t.y+t.t*.5,t.z), k=Math.min(1,t.t*9); g.globalAlpha=clamp((t.life-t.t)*5,0,1); label(t.s,p.x,Math.max(p.y,95),p.s*.34*k*(1+.25*Math.sin(Math.min(t.t*9,Math.PI))),t.color); g.globalAlpha=1; }
  g.restore();
  g.restore();
  players.forEach(drawLens);
}

/* ---------- Menu, score, controls ---------- */
function showScore(p) {
  const el=$('scores').children[p.i]; if (!el) return;
  const pts=el.querySelector('b'), up=+pts.textContent!==p.score; pts.textContent=p.score;
  el.querySelector('span').textContent=`Streak ${p.streak}`+(players.length===1?` / best ${best()}`:'');
  if (up) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
}
function start(n) {
  mode = n ? 'play' : 'menu';
  const count = n || 2;
  players=Array.from({length:count},(_,i)=>makePlayer(i,count));
  if (!n) players.forEach(p=>{p.bot=true;p.hints=0;});
  ang=FRONT+Math.PI+.9; dir=dirNext=1; omega=0; target=SPEEDS[speedIx].start; passes=0; nextTrick=3*count; pair=null; pairK=0; turnT=0; trick=null; lastTrick=''; armSwap=0; faceOff=0; bones=[]; nextBone=2; doves=[]; nextDove=4;
  if (!n) ang=0;
  parts=[]; ripples=[]; texts=[]; keys.clear(); touches.clear();
  $('scores').innerHTML = n ? players.map(p=>`<div class="score" style="border-color:${p.skin.scarf}"><b>0</b><span></span></div>`).join('') : '';
  slow=zoom=0; players.forEach(showScore);
  $('menu').hidden=!!n; $('left').hidden=!n; $('scores').hidden=!n;
  if (document.activeElement) document.activeElement.blur();
  refreshUI();
}
function refreshUI() {
  const pads = mode==='play' && players.length===1 && touchUI;
  PADS.forEach(k=>$(k).hidden=!pads);
  $('p2').hidden=touchUI; $('k1').hidden=touchUI;
  document.querySelectorAll('.speed').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.speed===speedIx));
  $('waves').style.display=soundOn?'':'none'; $('muted').style.display=soundOn?'none':''; $('mute').setAttribute('aria-pressed',soundOn);
  resize();
}
const PADS=['left','right','duck','jump'].map(k=>'pad-'+k);
const keys=new Set(), touches=new Map();
const KEYMAP={ ArrowUp:[1,'jump'], ArrowDown:[1,'duck'], ArrowLeft:[1,'left'], ArrowRight:[1,'right'],
               KeyW:[0,'jump'], KeyS:[0,'duck'], KeyA:[0,'left'], KeyD:[0,'right'], Space:[0,'jump'] };
function syncHeld() {                 // work out what is being held from all keys and fingers
  if (mode!=='play') return;
  players.forEach((p,i)=>{
    const on=new Set(i===0?touches.values():[]);
    for (const c of keys) if (Math.min(KEYMAP[c][0],players.length-1)===i) on.add(KEYMAP[c][1]);
    p.left=on.has('left'); p.right=on.has('right'); if (on.has('duck')!==p.duckHeld) press(p,'duck',on.has('duck'));
  });
  const t=new Set(touches.values()); PADS.forEach(k=>$(k).classList.toggle('on',t.has(k.slice(4))));
}
addEventListener('keydown',e=>{
  wakeAudio();
  if (touchUI && KEYMAP[e.code]) { touchUI=false; refreshUI(); }        // a keyboard is attached after all
  if (mode!=='play') return;
  if (e.code==='Escape') return start(0);
  const k=KEYMAP[e.code]; if (!k || e.target.closest?.('button') && e.code==='Space') return;
  e.preventDefault(); if (e.repeat) return;
  keys.add(e.code); syncHeld(); if (k[1]==='jump') press(players[Math.min(k[0],players.length-1)],'jump',true);
});
addEventListener('keyup',e=>{ if (keys.delete(e.code)) syncHeld(); });
// Touch: a finger anywhere on the screen uses the nearest button, and can slide from one to another
function nearestPad(e) {
  let bestD=1e9, hit; for (const k of PADS) { const r=$(k).getBoundingClientRect(), d=Math.hypot(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2); if (d<bestD) { bestD=d; hit=k.slice(4); } }
  return hit;
}
function touch(e) { const what=nearestPad(e); if (touches.get(e.pointerId)===what) return; touches.set(e.pointerId,what); syncHeld(); if (what==='jump') press(players[0],'jump',true); }
cv.addEventListener('pointerdown',e=>{
  wakeAudio();
  if (mode!=='play' || players.length!==1 || e.pointerType==='mouse') return;
  if (!touchUI) { touchUI=true; refreshUI(); }
  touch(e);
});
addEventListener('pointermove',e=>{ if (touches.has(e.pointerId)) touch(e); });
function lift(e) { if (touches.delete(e.pointerId)) syncHeld(); }
addEventListener('pointerup',lift); addEventListener('pointercancel',lift);
cv.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('pointerup',wakeAudio);
function letGo() { keys.clear(); touches.clear(); syncHeld(); }
addEventListener('blur',letGo);
document.addEventListener('visibilitychange',()=>{ if (document.hidden) { letGo(); ac?.suspend(); } else if (ac) ac.resume().catch(()=>{}); });
$('p1').onclick=()=>start(1); $('p2').onclick=()=>start(2); $('home').onclick=()=>start(0);
$('mute').onclick=()=>{ soundOn=!soundOn; store.set('ralldog-sound',soundOn?'1':'0'); wakeAudio(); if (master) master.gain.value=soundOn?.35:0; refreshUI(); $('mute').blur(); };
document.querySelectorAll('.speed').forEach(b=>b.onclick=()=>{ speedIx=+b.dataset.speed; store.set('ralldog-speed',speedIx); target=SPEEDS[speedIx].start; refreshUI(); });
addEventListener('resize',resize);

/* ---------- Main loop: fixed physics steps, so it plays the same on every screen ---------- */
const DT=1/120; let last=0, acc=0;
function frame(now) {
  const real=Math.min((now-last)/1000||0,.06); last=now;
  slow=Math.max(0,slow-real);                                    // a hit nearly freezes time, then eases back
  const k=SLOWMO?1-slow/SLOWMO:1; acc+=real*(slow>0?(k<.14?.04:lerp(.2,1,k*k)):1);
  zoom+=((slow>0?1:0)-zoom)*Math.min(1,real*(slow>0?14:4));
  while (acc>=DT) { step(DT); acc-=DT; }
  draw(); requestAnimationFrame(frame);
}
start(0); requestAnimationFrame(frame);
