const $=id=>document.getElementById(id),T=THREE,touch='ontouchstart' in window;
const show=id=>{['s1','s2','s3','s4','s5','s6','s7','s8','s11','s12','s14','s15','s17','s21','s22','s23'].forEach(s=>$(s).classList.toggle('h',s!=id));if(window.mnReady)mnSet(id)};
let pendNext=null; // what to do after the player typed a name

// ---------- player name ----------
const NK='csf_name',cleanName=v=>String(v||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,12);
let myName='',NM={}; // NM: key ('H' / 'P'+peerId) -> player name
try{myName=cleanName(localStorage.getItem(NK))}catch(e){}
$('ni').value=myName;
function saveName(jn){const n=cleanName($('ni').value);
 if(!n){$('nerr').textContent='Please enter a name first';return}
 myName=n;$('nerr').textContent='';try{localStorage.setItem(NK,n)}catch(e){}if(jn)show('s2');else if(pendNext){const f=pendNext;pendNext=null;f()}else show('s21')}
$('ni').addEventListener('keydown',e=>{if(e.key=='Enter')saveName()});
const sendNames=()=>{if(typeof conns!='undefined')conns.forEach(c=>c.open&&c.send({t:'names',m:NM}))};
const showLobbyNames=()=>{const t=Object.keys(NM).map(k=>NM[k]).join(' · ');['pl','pl2'].forEach(id=>{const L=$(id);if(L)L.textContent=t})};
// team is chosen in the lobby (host: s3, friends: s12); in-game screen only picks the hero
let TK=0,tkOn=false,tkDT=0; // TK = kill target (0 = normal rounds)
let brPts=[],gmode='classic',BR=false,brN=20,brZ=null,brDeadT=0,brPlace=0,brT0=0,brMesh=null,brMesh2=null,brPlaced=false,brHs=0,FFA=false,ffaDT=0,ffaShop=0,spawnProt=0,ffaLbT=0,FFK=50,FFR=75; // Battle Royale state
let lobbyTeam=0,hostRdy=false,gearKept=false,liveShop=false; let lobOn=false,lobRdy=false,lobHero=0,lobP=[],lobG=null,lobMs=[],lobSig='',lobBub={}; // gearKept: stayed alive last round -> keep weapons // hostRdy: host is ready in the buy phase
function renderLobbyTeam(){['lt','lt2'].forEach(id=>{const el=$(id);el.innerHTML='';
 [['🔵 BLUE · SWAT',0],['🔴 RED · REBELS',1]].forEach(([t,k])=>{const b=document.createElement('button');b.textContent=t;b.className=lobbyTeam==k?'on':'';b.onclick=()=>{lobbyTeam=k;renderLobbyTeam()};el.appendChild(b)})})}
renderLobbyTeam();

// ---- helpers for second-floor maps ----
// wall tuple = [x,z,w,d,h,y0]  (y0 = bottom height; default 0)
const FH=4; // second floor height
// WW: wall with windows. ax='x'|'z', wins = center offsets of the windows (3m wide, 1.3m tall)
function WW(cx,cz,len,ax,y0,wins,t=.5,h=3.5,ww=3){
 const o=[];let cur=-len/2;
 const mk=(s0,e0,yy,hh)=>{if(e0-s0>.01)o.push(ax=='x'?[cx+(s0+e0)/2,cz,e0-s0,t,hh,yy]:[cx,cz+(s0+e0)/2,t,e0-s0,hh,yy])};
 [...wins].sort((p,q)=>p-q).forEach(w=>{mk(cur,w-ww/2,y0,h);mk(w-ww/2,w+ww/2,y0,.9);mk(w-ww/2,w+ww/2,y0+2.2,h-2.2);cur=w+ww/2});
 mk(cur,len/2,y0,h);return o}
// GW: ground wall (4m) with doorways (gaps = [[start,end],...] in local coords)
function GW(cx,cz,len,ax,gaps,t=.5,h=FH){
 const o=[];let cur=-len/2;
 [...gaps].sort((p,q)=>p[0]-q[0]).forEach(g=>{if(g[0]-cur>.01)o.push(ax=='x'?[cx+(cur+g[0])/2,cz,g[0]-cur,t,h,0]:[cx,cz+(cur+g[0])/2,t,g[0]-cur,h,0]);cur=g[1]});
 if(len/2-cur>.01)o.push(ax=='x'?[cx+(cur+len/2)/2,cz,len/2-cur,t,h,0]:[cx,cz+(cur+len/2)/2,t,len/2-cur,h,0]);return o}
// RL: railing (1.1m) on the second floor
const RL=(x,z,w,d)=>[x,z,w,d,1.1,FH];
const SLAB=(x,z,w,d)=>({k:'s',x,z,w,d,top:FH});
const RAMP=(x,z,w,d,dir)=>({k:'r',x,z,w,d,dir,h:FH});
const mirX=a=>a.map(([x,z,w,d,h,y])=>[-x,z,w,d,h,y]);
const MAPS=[
 {n:'Dust',sky:0xe6c88a,fl:0xc9a96a,wc:0x8a6d3b,ow:0x6b5530,w:[[-8,-6,4,4,3],[8,5,5,3,3],[0,0,3,3,2],[-15,12,6,2,4],[15,-12,2,6,4],[-20,-18,4,4,3],[20,18,4,4,3],[0,-15,8,2,3],[0,15,8,2,3]]},
 {n:'Warehouse',sky:0x303844,fl:0x555a60,wc:0x9a5a2a,ow:0x444a52,w:(()=>{const a=[[0,-8,10,1.5,4],[0,8,10,1.5,4]];for(const x of[-20,-10,10,20])for(const z of[-14,0,14])a.push([x,z,3,6,3]);return a})()},
 {n:'Maze',sky:0x78a0c8,fl:0x4c6b4c,wc:0x6e7b88,ow:0x3d4650,w:[[-10,-10,20,1.5,4],[10,10,20,1.5,4],[-15,0,1.5,16,4],[15,0,1.5,16,4],[0,0,1.5,10,4],[-5,18,16,1.5,4],[5,-18,16,1.5,4],[-22,-8,6,1.5,4],[22,8,6,1.5,4]]},
 // 4) VILLA: big house in the middle, two floors, windows on all sides, ramp on the side
 {n:'Villa 🏠',sky:0x9cc4e8,fl:0x5e8a4e,wc:0xb08a5a,ow:0x4a5560,fc:0x8a8a90,
  w:[...GW(0,-8,20,'x',[[-2,2]]),...GW(0,8,20,'x',[[-2,2]]),...GW(-10,0,16,'z',[[-6.5,-3.5],[3.5,6.5]]),...GW(10,0,16,'z',[[-6.5,-3.5],[3.5,6.5]]),
   [-4,0,.5,6,FH,0],[4,0,.5,6,FH,0],
   ...WW(0,-8,20,'x',FH,[-6,6]),...WW(0,8,20,'x',FH,[-6,6]),
   ...WW(-10,-5,6,'z',FH,[0]),...WW(-10,5,6,'z',FH,[0]),...WW(10,-5,6,'z',FH,[0]),...WW(10,5,6,'z',FH,[0]),
   [-5,-3,3,.5,1.2,FH],[5,3,3,.5,1.2,FH],[0,0,.5,4,1.2,FH],
   [-18,-12,3,3,2.5,0],[18,12,3,3,2.5,0],[-18,12,3,3,2.5,0],[18,-12,3,3,2.5,0],[0,-18,6,1.5,3,0],[0,18,6,1.5,3,0],[-8,-20,3,3,2,0],[8,20,3,3,2,0]],
  f:[SLAB(0,0,20,16),RAMP(-15,0,10,4,'+x'),RAMP(15,0,10,4,'-x')],
  st:[[-20,0,-8,0],[20,0,8,0]]},
 // 5) TOWER YARD: two tall decks + a bridge in the middle (second floor), ramps from north/south
 {n:'Tower Yard 🏗',sky:0xd8a878,fl:0x9a7f5a,wc:0x7a6a58,ow:0x4a4038,fc:0x6a6e72,
  w:[RL(-22.2,0,.3,12),RL(22.2,0,.3,12),RL(-21,-6.2,2,.3),RL(-13,-6.2,6,.3),RL(21,-6.2,2,.3),RL(13,-6.2,6,.3),RL(-21,6.2,2,.3),RL(-13,6.2,6,.3),RL(21,6.2,2,.3),RL(13,6.2,6,.3),
   RL(-10.2,-4,.3,4),RL(-10.2,4,.3,4),RL(10.2,-4,.3,4),RL(10.2,4,.3,4),RL(0,-2.2,20,.3),RL(0,2.2,20,.3),
   [-16,0,3,.5,1.2,FH],[16,0,3,.5,1.2,FH],[-19,3,.5,3,1.2,FH],[19,-3,.5,3,1.2,FH],
   [0,-14,8,2,3,0],[0,14,8,2,3,0],[-5,-8,3,3,2.5,0],[5,8,3,3,2.5,0],[-26,-14,3,6,3,0],[26,14,3,6,3,0],[-26,14,3,6,3,0],[26,-14,3,6,3,0],
   [-6,0,2,2,2.5,0],[6,0,2,2,2.5,0]],
  f:[SLAB(-16,0,12,12),SLAB(16,0,12,12),SLAB(0,0,20,4),
     RAMP(-18,-11,4,10,'+z'),RAMP(-18,11,4,10,'-z'),RAMP(18,-11,4,10,'+z'),RAMP(18,11,4,10,'-z')],
  st:[[-18,-16,-18,-5],[-18,16,-18,5],[18,-16,18,-5],[18,16,18,5]]},
 // 6) FORTRESS: each team's base has a second-floor sniper deck, with windows overlooking the field below
 {n:'Fortress 🏰',sky:0x6f8fb0,fl:0x6a7a5a,wc:0x8a8478,ow:0x3a3f46,fc:0x77777c,
  w:[...WW(0,21,28,'x',FH,[-9,-3,3,9]),[-19,21,2,.5,3.5,FH],[19,21,2,.5,3.5,FH],[-20,25,.5,8,3.5,FH],[20,25,.5,8,3.5,FH],[0,29.5,40,.5,3.5,FH],
   ...WW(0,-21,28,'x',FH,[-9,-3,3,9]),[-19,-21,2,.5,3.5,FH],[19,-21,2,.5,3.5,FH],[-20,-25,.5,8,3.5,FH],[20,-25,.5,8,3.5,FH],[0,-29.5,40,.5,3.5,FH],
   [-8,24,2,2,1.2,FH],[8,24,2,2,1.2,FH],[-8,-24,2,2,1.2,FH],[8,-24,2,2,1.2,FH],
   [-10,0,4,4,3,0],[10,0,4,4,3,0],[0,-6,8,1.5,3,0],[0,6,8,1.5,3,0],[-22,-8,3,6,3,0],[22,8,3,6,3,0],[-22,8,3,6,3,0],[22,-8,3,6,3,0]],
  f:[SLAB(0,25,40,8),SLAB(0,-25,40,8),RAMP(-16,16,4,10,'+z'),RAMP(16,16,4,10,'+z'),RAMP(-16,-16,4,10,'-z'),RAMP(16,-16,4,10,'-z')],
  sp:[[[-26,26,19,28,0],[-18,18,22.5,28,FH]],[[-26,26,-28,-19,0],[-18,18,-28,-22.5,FH]]],
  ns:[[-9,22.4,0],[-3,22.4,0],[3,22.4,0],[9,22.4,0],[-9,-22.4,1],[-3,-22.4,1],[3,-22.4,1],[9,-22.4,1]],
  st:[[-16,11,-16,23],[16,11,16,23],[-16,-11,-16,-23],[16,-11,16,-23]]},
 // 7) OUTPOST: four sniper towers in the corners (2 per base), windows facing the middle
 {n:'Outpost 🗼',sky:0xb8a0c8,fl:0x7a8a6a,wc:0x8a7a6a,ow:0x403a4a,fc:0x6e6a72,
  w:[...[[-22,22,-1],[22,22,1],[-22,-22,-1],[22,-22,1]].flatMap(([cx,cz,sx])=>{const sz=cz>0?-1:1;return[
     ...WW(cx,cz+sz*5,10,'x',FH,[-2.5,2.5]),[cx+sx*5,cz,.5,10,3.5,FH],[cx,cz-sz*5,10,.5,3.5,FH],
     [cx-sx*5,cz-3.5,.5,3,3.5,FH],[cx-sx*5,cz+3.5,.5,3,3.5,FH]]}),
   [0,-10,10,1.5,3,0],[0,10,10,1.5,3,0],[-10,0,1.5,8,3,0],[10,0,1.5,8,3,0],[0,0,4,4,2.5,0],[-16,-4,3,3,2,0],[16,4,3,3,2,0],[-16,4,3,3,2,0],[16,-4,3,3,2,0]],
  f:[SLAB(-22,22,10,10),SLAB(22,22,10,10),SLAB(-22,-22,10,10),SLAB(22,-22,10,10),
     RAMP(-12,22,10,4,'-x'),RAMP(12,22,10,4,'+x'),RAMP(-12,-22,10,4,'-x'),RAMP(12,-22,10,4,'+x')],
  sp:[[[-26,26,19,28,0],[-25.5,-19,18.5,25.5,FH],[19,25.5,18.5,25.5,FH]],[[-26,26,-28,-19,0],[-25.5,-19,-25.5,-18.5,FH],[19,25.5,-25.5,-18.5,FH]]],
  ns:[[-19.5,18.4,0],[19.5,18.4,0],[-19.5,-18.4,1],[19.5,-18.4,1]],
  st:[[-7,22,-19,22],[7,22,19,22],[-7,-22,-19,-22],[7,-22,19,-22]]}
];

// Bot difficulty. spd=speed, acc=accuracy, dmg=damage/shot, rate=fire interval, react=reaction time when spotting an enemy,
// vis=view range (m), hear=hearing range (m), mem=how long they remember the last-known position (s),
// sense=1 -> acts like it "knows" where the enemy is (super hard). sk = skills (hard/super):
// share=team callouts, jmin/jrng=bunny-hop, str=strafe change, sn=sniper chance, gl/sm=grenade/smoke pcs,
// ucd=utility cooldown, err=grenade aim error (m), snCd/snD=sniper cooldown/damage
const DF={
 normal:{n:'Normal',spd:2.6,acc:.32,dmg:6,rate:1.2,react:.8,vis:38,hear:10,mem:6,pk:0,al:.3,se:28},
 hard:{n:'Hard',spd:3.9,acc:.55,dmg:8,rate:.85,react:.4,vis:60,hear:26,mem:14,pk:1.3,al:.55,se:16,
  sk:{share:1,jmin:2,jrng:3,str:1.6,sn:.15,gl:1,sm:1,ucd:9,err:3,snCd:2.6,snD:55,sl:.8,slv:2.2}},
 super:{n:'Super Hard',spd:5.2,acc:.88,dmg:11,rate:.42,react:.1,vis:90,hear:60,mem:30,sense:1,pk:2,al:.8,se:7,
  sk:{share:1,jmin:.25,jrng:.6,str:.9,sn:.3,gl:2,sm:2,ucd:4,err:1.2,snCd:1.3,snD:90,sl:2,slv:2.7}},
 pro:{n:'🏆 Pro Player',pro:1,spd:5.6,acc:.93,dmg:12,rate:.36,react:.09,vis:110,hear:55,mem:40,pk:2.6,al:0,se:6,
  sk:{share:1,jmin:.2,jrng:.5,str:.7,sn:.25,gl:3,sm:3,ucd:3,err:.7,snCd:1.1,snD:90,sl:2.2,slv:2.8}}, // NO cheats: normal 100 hp, needs line of sight, hears footsteps/gunshots, knows the map, ambushes, backs up teammates
 extreme:{n:'💀 Extreme',ex:1,spd:6.4,acc:.97,dmg:15,rate:.3,react:.04,vis:200,hear:200,mem:60,sense:1,pk:3.4,al:1,se:1.2, // cheat-1 bot: KRISS-fast, 200 shield, ESP (sees through walls), shoots through walls, hunts the players
  sk:{share:1,jmin:.2,jrng:.5,str:.8,sn:0,gl:3,sm:3,ucd:2.5,err:.6,snCd:.9,snD:100,sl:2.4,slv:3}}};
// Bot parkour: if a crate / ledge / roof is in front of the bot and low enough for its difficulty (D.pk metres), it jumps up on it like a player.
// normal bots never do this, extreme bots can chain jumps up crates and ledges onto building roofs.
function botParkour(b,dx,dz,D,dt){
 if(!D.pk||(!dx&&!dz)||b.vy>.5)return;
 b.pkt=(b.pkt||0)-dt;if(b.pkt>0)return;b.pkt=.12;
 const y=b.y||0;if(y>gh(b.x,b.z,y,false)+.1)return;
 const l=Math.hypot(dx,dz)||1,ax=b.x+dx/l*.95,az=b.z+dz/l*.95;let top=-1;
 for(const s of solids){if(Math.abs(ax-s.x)>s.w/2+.35||Math.abs(az-s.z)>s.d/2+.35)continue;if(s.top<=y+.55||s.top>y+D.pk||s.y0>y+1.2)continue;if(s.top>top)top=s.top}
 if(top>0)b.vy=Math.min(11,Math.sqrt(28*(top-y+.45)))}
const HPM=()=>DF[diff].ex?200:100; // max hp of a bot (extreme bots have the cheat-1 shield = 200)
const WS=[
{id:'usp',n:'USP-S',t:0,p:0,d:25,r:.2,s:.005,mag:12,res:72,rt:1.8,kk:.012},
{id:'glock',n:'Glock-18',t:1,p:0,d:22,r:.15,s:.01,mag:20,res:120,rt:1.8,kk:.01},
{id:'mp5',n:'MP5',p:1200,d:20,r:.075,s:.04,mag:30,res:120,rt:2.1,kk:.008},
{id:'nova',n:'Nova Shotgun',p:1800,d:14,r:.9,s:.12,k:8,hm:1.5,mag:8,res:32,rt:3,kk:.05},
{id:'scout',n:'Scout',p:2000,d:75,r:1.1,s:0,mag:10,res:30,rt:2.5,kk:.05,sn:1},
{id:'vector',n:'KRISS Vector',ads:1,p:2000,d:22,r:.055,s:.035,mag:40,res:200,rt:2.1,kk:.008},
{id:'ak',n:'AK-47',t:1,p:2700,d:36,r:.1,s:.02,mag:30,res:90,rt:2.5,kk:.02},
{id:'m4',n:'M4A1',t:0,p:3100,d:32,r:.09,s:.015,mag:30,res:90,rt:2.3,kk:.014},
{id:'awp',n:'AWP',p:4750,d:100,r:1.5,s:0,mag:5,res:20,rt:3.5,kk:.07,sn:1},
{id:'knife',n:'Knife',p:0,d:50,r:.55,s:0,mag:0,res:0,rt:0,kk:.015,hm:1,knife:1}].map(w=>({k:1,hm:3,...w}));
const WD=Object.fromEntries(WS.map(w=>[w.id,w]));
// gun parts: [w,h,d,x,y,z,color,rotX]; mz=muzzle z; rh/lh=hand z
const GP={
 usp:{p:[[.06,.07,.3,0,0,-.15,0x3a3a40],[.05,.12,.07,0,-.09,-.04,0x1a1a1a,.2],[.03,.03,.04,0,.045,-.29,0x111111]],mz:-.33,rh:-.05,lh:-.08},
 glock:{p:[[.06,.07,.28,0,0,-.14,0x222222],[.05,.12,.07,0,-.09,-.04,0x1a1a1a,.2]],mz:-.3,rh:-.05,lh:-.08},
 mp5:{p:[[.07,.1,.4,0,0,-.2,0x1c1c1c],[.03,.03,.25,0,.01,-.52,0x111111],[.04,.2,.06,0,-.14,-.2,0x222222],[.06,.07,.22,0,-.01,.1,0x1c1c1c],[.06,.1,.18,0,-.07,-.38,0x2a2a2a]],mz:-.66,rh:-.03,lh:-.4},
 nova:{p:[[.07,.1,.45,0,0,-.2,0x2a2a2a],[.035,.035,.8,0,.03,-.62,0x111111],[.06,.06,.3,0,-.05,-.5,0x5a3a1a],[.06,.1,.3,0,-.02,.18,0x5a3a1a]],mz:-1.03,rh:-.03,lh:-.5},
 ak:{p:[[.07,.1,.5,0,0,-.2,0x2a2a2a],[.03,.03,.45,0,.02,-.65,0x111111],[.07,.06,.32,0,-.01,-.48,0x7a4a20],[.06,.2,.08,0,-.15,-.15,0x222222,.3],[.06,.1,.3,0,-.04,.2,0x7a4a20]],mz:-.9,rh:-.03,lh:-.45},
 m4:{p:[[.07,.11,.5,0,0,-.2,0x1c1c1c],[.03,.03,.4,0,.02,-.65,0x111111],[.065,.07,.3,0,0,-.5,0x222222],[.05,.2,.07,0,-.15,-.12,0x1a1a1a],[.06,.1,.3,0,-.01,.2,0x1c1c1c],[.04,.04,.15,0,.08,-.2,0x111111]],mz:-.86,rh:-.03,lh:-.45},
 awp:{p:[[.07,.11,.6,0,0,-.25,0x2c4a2c],[.03,.03,.7,0,.02,-.95,0x111111],[.05,.05,.3,0,.095,-.3,0x111111],[.06,.12,.35,0,-.01,.22,0x2c4a2c]],mz:-1.3,rh:-.03,lh:-.55},
 scout:{p:[[.06,.1,.55,0,0,-.22,0x3a3a2a],[.03,.03,.6,0,.02,-.85,0x111111],[.05,.05,.3,0,.095,-.28,0x111111],[.06,.11,.3,0,-.01,.2,0x3a3a2a]],mz:-1.15,rh:-.03,lh:-.5},
 knife:{p:[[.02,.05,.3,0,0,-.22,0xd0d4d8],[.04,.045,.13,0,-.01,-.03,0x222222]],mz:-.4,rh:-.04,lh:.06}};
// ---------- Battle Royale map: 500 x 500 with 5 buildings (1 mega 50x100x10 floors + 4 towers), rocks, trees, roads, loot and ziplines ----------
const BRR=600,BLD=[],RDS=[0,-150,150,-300,300,-450,450]; // BIG map: 1200 x 1200 m, roads every 150 m
function makeBR(){
 const R=BRR,w=[],FL=[],PK=[],ZIP=[];let sd=7741;const rnd=()=>(sd=(sd*1664525+1013904223)>>>0)/4294967296,ri=(a,b)=>a+rnd()*(b-a);
 const ROAD=0x4a4d52,COL=[0x9a8a72,0x8a7a64,0xa09078,0x7d8a8f,0x8f7a6a],used=[];BLD.length=0;
 w.push([0,0,2*R,8,.06,0,ROAD],[0,0,8,2*R,.06,0,ROAD]);
 RDS.slice(1).forEach(o=>w.push([0,o,2*R,6,.06,0,ROAD],[o,0,6,2*R,.06,0,ROAD]));
 const ok=(x,z,r)=>Math.abs(x)<R-8&&Math.abs(z)<R-8&&Math.abs(x)>7+r*.3&&Math.abs(z)>7+r*.3&&!used.some(u=>Math.hypot(u[0]-x,u[1]-z)<u[2]+r);
 // building: W x D metres, N floors + rooftop. Every doorway is open. Straight stairs inside (corridor) and outside (east wall).
 const building=(cx,cz,W,D,N,rooms,idx)=>{const hx=W/2,hz=D/2,cw=W>45?8:6,L=8*N,E=5*N,H=4;
  BLD.push({cx,cz,hx,hz,N,cw,L,E});for(let z=-hz+10;z<=hz-10;z+=20)used.push([cx,cz+z,hx+12]);
  const add=(a,y0,c)=>a.forEach(q=>w.push([q[0]+cx,q[1]+cz,q[2],q[3],H,y0,c]));
  const gN=[[-hx*.52,-hx*.36],[hx*.36,hx*.52]],gW=[[-D*.3,-D*.26],[D*.26,D*.3]],gC=[-3*D/8,-D/8,D/8,3*D/8].map(c=>[c-1.5,c+1.5]);
  for(let n=0;n<N;n++){const y0=n*H,c=COL[(n+idx)%5],ez=-E+10*n; // ez = where the outside stairs reach floor n
   add(GW(0,-hz,W,'x',gN),y0,c);add(GW(0,hz,W,'x',gN),y0,c);add(GW(-hx,0,D,'z',gW),y0,c);
   add(GW(hx,0,D,'z',n?[[ez+.2,ez+3.2]]:[[ez+.2,ez+3.2],[-3,3]]),y0,c);
   [-1,1].forEach(sg=>{add(GW(sg*cw,0,D,'z',gC),y0,c);if(rooms)[-D/4,0,D/4].forEach(z=>add(GW(sg*(cw+hx)/2,z,hx-cw,'x',[[-1.5,1.5]]),y0,c))})}
  for(let n=1;n<=N;n++){const top=n*H,zs=-L/2+8*(n-1),h0=zs+2,h1=zs+8; // floor n (n=N is the rooftop) with a hole for the inside stairs
   const sl=(x0,x1,z0,z1)=>{if(x1-x0>.01&&z1-z0>.01)FL.push({k:'s',x:cx+(x0+x1)/2,z:cz+(z0+z1)/2,w:x1-x0,d:z1-z0,top})};
   sl(-hx,-2.5,-hz,hz);sl(2.5,hx,-hz,hz);sl(-2.5,2.5,-hz,h0);sl(-2.5,2.5,h1,hz)}
  for(let k=0;k<N;k++){FL.push({k:'r',x:cx,z:cz-L/2+8*k+4,w:4,d:8,dir:'+z',h:H,b:k*H});FL.push({k:'r',x:cx+hx+2.1,z:cz-E+10*k+5,w:3.5,d:10,dir:'+z',h:H,b:k*H})}
  const P=(x,z,ww,dd)=>w.push([cx+x,cz+z,ww,dd,1.2,N*H,0x6a6e72]);
  P(0,-hz,W,.4);P(0,hz,W,.4);P(-hx,0,.4,D);P(hx,(-hz+E-10)/2,.4,E-10+hz);
  const ps=(n,k)=>{let x,z;if(n==N){x=cx+(rnd()<.5?-1:1)*ri(5,hx-3);z=cz+ri(-hz+4,hz-4)}else{x=cx+(rnd()<.5?-1:1)*ri(3.8,cw-1);z=cz+ri(-hz+6,hz-6)}PK.push({x,y:H*n,z,k})};
  for(let n=0;n<=N;n++){if(n==N){ps(n,'sup');ps(n,'sup');ps(n,'med')}else{ps(n,rnd()<.6?'med':'arm');if(rnd()<.6)ps(n,rnd()<.5?'med':'arm')}}};
 building(0,0,50,100,10,true,0);
 [[-150,-150],[150,-150],[-150,150],[150,150]].forEach(([x,z],i)=>{building(x,z,40,70,6,false,i+1);
  const sx=x<0?-1:1,sz=z<0?-1:1,ax=sx*15,az=sz*30,dx=x-ax,dz=z-az,dy=24-40;ZIP.push({ax,ay:40,az,bx:x,by:24,bz:z,len:Math.sqrt(dx*dx+dz*dz+dy*dy)})});
 { // 45 more buildings (50 in total), grouped in towns all over the map. 1-4 floors, every one has inside + outside stairs
  const RC=[[0,0,25,50],[-150,-150,20,35],[150,-150,20,35],[-150,150,20,35],[150,150,20,35]],TW=[];
  for(const a of[-450,-300,-150,0,150,300,450])for(const b of[-450,-300,-150,0,150,300,450])if(Math.abs(a)+Math.abs(b)>=300)TW.push([a+75*(a>=0?1:-1),b+75*(b>=0?1:-1)]);
  const NS=[1,1,2,2,2,3,3,4];let made=0;
  for(let t=0;t<4000&&made<45;t++){const T0=TW[Math.floor(rnd()*TW.length)],N=NS[Math.floor(rnd()*NS.length)],W=2*Math.round(ri(12,17)),D=2*Math.round(Math.max(15,5*N+4,ri(15,24))),hx=W/2,hz=D/2,
    cx=Math.round(T0[0]+ri(-55,55)),cz=Math.round(T0[1]+ri(-55,55));
   if(Math.abs(cx)+hx+8>R-12||Math.abs(cz)+hz+4>R-12)continue;
   if(RDS.some(r=>Math.abs(cx-r)<hx+10||Math.abs(cz-r)<hz+8))continue; // keep the roads free for cars
   if(RC.some(q=>Math.abs(cx-q[0])<hx+q[2]+10&&Math.abs(cz-q[1])<hz+q[3]+8))continue;
   RC.push([cx,cz,hx,hz]);building(cx,cz,W,D,N,false,made+5);made++}}
 for(let i=0;i<170;i++){const x=ri(-R+10,R-10),z=ri(-R+10,R-10),r=ri(1.4,3.2);if(!ok(x,z,r+2))continue;used.push([x,z,r+2]);w.push([x,z,r*2,r*1.7,ri(1.6,3),0,0x77736c])} // rocks
 for(let i=0;i<110;i++){const x=ri(-R+10,R-10),z=ri(-R+10,R-10),l=ri(4,8),a=rnd()<.5;if(!ok(x,z,l*.6))continue;used.push([x,z,l*.6]);w.push([x,z,a?l:.6,a?.6:l,1.3,0,0x8d8a80])} // low cover walls
 for(let i=0;i<220;i++){const x=ri(-R+8,R-8),z=ri(-R+8,R-8);if(!ok(x,z,2.4))continue;used.push([x,z,2.4]);w.push([x,z,.7,.7,3.2,0,0x5a3d22],[x,z,4,4,2.4,3.2,0x2f6b34])} // trees
 for(let i=0;i<150;i++){const x=ri(-R+15,R-15),z=ri(-R+15,R-15);if(!ok(x,z,2))continue;PK.push({x,y:0,z,k:rnd()<.6?'med':'arm'})} // loot on the ground
 // extra loot: bags (Lv1 low floors/ground, Lv2 mid floors, Lv3 high floors + rooftop), ammo packs, grenades
 {let ls=991;const lr=()=>(ls=(ls*1664525+1013904223)>>>0)/4294967296,lri=(a,b)=>a+lr()*(b-a);
  BLD.forEach(B=>{for(let n=0;n<=B.N;n++){const f=n/B.N,roof=n==B.N,at=()=>roof?[B.cx+(lr()<.5?-1:1)*lri(5,B.hx-3),B.cz+lri(-B.hz+4,B.hz-4)]:[B.cx+(lr()<.5?-1:1)*lri(3.8,B.cw-1),B.cz+lri(-B.hz+6,B.hz-6)],add=k=>{const q=at();PK.push({x:q[0],y:4*n,z:q[1],k})};
   if(roof){add('bag3');add('ammo');add('gren')}
   else{if(lr()<.45)add(f<.34?'bag1':f<.67?(lr()<.6?'bag2':'bag1'):(lr()<.5?'bag3':'bag2'));if(lr()<.55)add('ammo');if(lr()<.3)add('gren')}}});
  for(let i=0;i<150;i++){const x=lri(-R+15,R-15),z=lri(-R+15,R-15);if(!ok(x,z,2))continue;const r=lr();PK.push({x,y:0,z,k:r<.34?'bag1':r<.72?'ammo':'gren'})}}
 { // WEAPONS on the ground: nobody starts with a gun. Own random stream so the old loot/map stay the same.
  let ws=5113;const wr=()=>(ws=(ws*1664525+1013904223)>>>0)/4294967296,wri=(a,b)=>a+wr()*(b-a),pk=a=>a[Math.floor(wr()*a.length)];
  const OUT=['usp','glock','mp5','nova','scout','vector','ak','m4','usp','glock','mp5','nova','awp'],L1=['usp','glock','mp5','nova','scout','mp5','nova'],L2=['mp5','nova','scout','vector','ak','m4','vector'],L3=['ak','m4','vector','awp','awp','scout','ak'];
  BLD.forEach(B=>{for(let n=0;n<=B.N;n++){const f=n/B.N,roof=n==B.N,L=roof?L3:f<.34?L1:f<.67?L2:L3,cnt=roof?3:(n==0?2:(wr()<.6?2:1));
   for(let k=0;k<cnt;k++){const x=roof?B.cx+(wr()<.5?-1:1)*wri(5,B.hx-3):B.cx+(wr()<.5?-1:1)*wri(3.8,B.cw-1),z=B.cz+(roof?wri(-B.hz+4,B.hz-4):wri(-B.hz+6,B.hz-6));PK.push({x,y:4*n,z,k:'w_'+pk(L)})}}});
  for(let i=0,c=0;i<3000&&c<240;i++){const x=wri(-R+15,R-15),z=wri(-R+15,R-15);if(!ok(x,z,2))continue;PK.push({x,y:0,z,k:'w_'+pk(OUT)});c++}}
 const VH=[];{let vs=4242;const vr=()=>(vs=(vs*1664525+1013904223)>>>0)/4294967296; // CARS + MOTORBIKES parked along the roads (same for every player)
  for(let i=0;i<60;i++){const r=RDS[Math.floor(vr()*RDS.length)],along=(vr()*2-1)*(R-25),side=(vr()<.5?-1:1)*(r?5:6),ax=vr()<.5,k=i%5<3?'car':'moto';
   const x=ax?along:r+side,z=ax?r+side:along;if(Math.hypot(x,z)<60)continue;VH.push({x,z,ry:ax?(vr()<.5?Math.PI/2:-Math.PI/2):(vr()<.5?0:Math.PI),k})}}
 { // LANDMARKS: cooling towers, shipping containers, tents, poles (solid; own random stream, so the rest of the map stays the same)
  let ls=8123;const lr=()=>(ls=(ls*1664525+1013904223)>>>0)/4294967296,lri=(a,b)=>a+lr()*(b-a);
  const zipD=(x,z)=>Math.min(...ZIP.map(q=>{const dx=q.bx-q.ax,dz=q.bz-q.az,t=Math.max(0,Math.min(1,((x-q.ax)*dx+(z-q.az)*dz)/(dx*dx+dz*dz)));return Math.hypot(x-q.ax-dx*t,z-q.az-dz*t)}));
  const spot=r=>{for(let t=0;t<300;t++){const x=lri(-R+20,R-20),z=lri(-R+20,R-20);
    if(!ok(x,z,r+2)||RDS.some(o=>Math.abs(x-o)<r+6||Math.abs(z-o)<r+6)||zipD(x,z)<r+5||BLD.some(B=>Math.abs(x-B.cx)<B.hx+r+6&&Math.abs(z-B.cz)<B.hz+r+4)||PK.some(p=>Math.hypot(p.x-x,p.z-z)<r+1)||VH.some(v=>Math.hypot(v.x-x,v.z-z)<r+4))continue;
    used.push([x,z,r+2]);return[x,z]}return null};
  for(let i=0;i<8;i++){const p=spot(11);if(p)w.push([p[0],p[1],16,9,26,0,0x8c8f97],[p[0],p[1],9,16,26,0,0x8c8f98])}
  for(let i=0;i<70;i++){const p=spot(4),a=lr()<.5,c=[0xb8862b,0x8a3b32,0x2f5d7c,0x3f6b4f][i%4];if(p)w.push([p[0],p[1],a?6:2.6,a?2.6:6,2.6,0,c])}
  for(let i=0;i<55;i++){const p=spot(3),a=lr()<.5;if(p)w.push([p[0],p[1],a?4:3,a?3:4,1.9,0,0x6d7564])}
  for(let i=0;i<90;i++){const p=spot(1);if(p)w.push([p[0],p[1],.4,.4,8,0,0x4a3626])}
 }
 return{n:'Battle Royale 🪂',br:1,R,sky:0x9cc8ee,fl:0x6f9a58,wc:0x8a7a64,ow:0x3a3f44,fc:0x8a8a90,f:FL,w,bld:BLD.slice(),pk:PK,zip:ZIP,veh:VH}}
// ---------- BIG classic maps: every classic map is scaled up (heights stay the same) + extra cover walls to flank around ----------
const CK=3.6; // map size multiplier (1 = old size)
MAPS.forEach((M,mi)=>{const K=CK;
 M.R=30*K;
 M.w=M.w.map(([x,z,w,d,h,y,c])=>[x*K,z*K,w*K,d*K,h,y,c]);
 M.f=(M.f||[]).map(f=>({...f,x:f.x*K,z:f.z*K,w:f.w*K,d:f.d*K}));
 M.sp=(M.sp||[[[-26,26,19,28,0]],[[-26,26,-28,-19,0]]]).map(t=>t.map(([a,b,c,d,y])=>[a*K,b*K,c*K,d*K,y]));
 if(M.ns)M.ns=M.ns.map(([x,z,t])=>[x*K,z*K,t]);
 if(M.st)M.st=M.st.map(q=>q.map(v=>v*K));
 // second floor on every map: two mirrored decks, each with a ramp on both sides
 {const Z=57,hits=(x,z,f)=>Math.abs(x-f.x)<18+f.w/2+2&&Math.abs(z-f.z)<5+f.d/2+2;
  const X=[0,24,-24,48,-48,80,-80].find(x=>!M.f.some(f=>hits(x,Z,f)||hits(-x,-Z,f)));
  if(X!==undefined){for(const[x,z]of[[X,Z],[-X,-Z]]){
    M.w=M.w.filter(q=>{const over=(hw)=>Math.abs(q[0]-x)<q[2]/2+hw&&Math.abs(q[1]-z)<q[3]/2+6;return!(over(20)&&!over(8))&&!(over(8)&&(q[5]||0)+q[4]>3.5)});
    M.f.push(SLAB(x,z,16,10),RAMP(x-13,z,10,4,'+x'),RAMP(x+13,z,10,4,'-x'));
    M.w.push([x,z-4.8,16,.4,1.1,FH],[x,z+4.8,16,.4,1.1,FH]);
    (M.st=M.st||[]).push([x-19,z,x-6,z],[x+19,z,x+6,z])}}}
 // extra walls: fixed seed (same for all players), mirrored so both teams get the same cover
 let sd=991+mi*137,n=0;const rnd=()=>(sd=(sd*1664525+1013904223)>>>0)/4294967296;
 const hit=(x,z,w,d,o,m)=>Math.abs(x-o[0])<(w+o[2])/2+m&&Math.abs(z-o[1])<(d+o[3])/2+m;
 const free=(x,z,w,d)=>!M.w.some(q=>hit(x,z,w,d,q,3))&&!M.f.some(f=>hit(x,z,w,d,[f.x,f.z,f.w,f.d],3))&&!(M.st||[]).some(q=>hit(x,z,w,d,[q[0],q[1],0,0],3)||hit(x,z,w,d,[q[2],q[3],0,0],3));
 for(let i=0;i<2000&&n<40;i++){
  const x=(rnd()*2-1)*(M.R-6),z=rnd()*.55*M.R,len=5+rnd()*5,ax=rnd()<.5,w=ax?len:1.2,d=ax?1.2:len,h=rnd()<.3?1.2:3.2;
  if(Math.abs(z)<d/2+2||!free(x,z,w,d)||!free(-x,-z,w,d))continue;
  M.w.push([x,z,w,d,h],[-x,-z,w,d,h]);n++}
});
// underground passages: two tunnels (mirrored), ramp down at each end, covered in the middle
const UL=48,UR=12,UD=3.3,UW=5; // half length, ramp length, depth, width
MAPS.forEach(M=>{const open=x=>[1,-1].flatMap(a=>[1,-1].map(b=>[a*x,b*(UL-UR/2)]));
 const T=[60,44,76,92,28,14].find(x=>!open(x).some(([px,pz])=>(M.f||[]).some(f=>f.k=='r'&&Math.abs(px-f.x)<(UW+f.w)/2+1&&Math.abs(pz-f.z)<(UR+f.d)/2+1)))||60;
 M.tn=[T,-T];
 M.w=M.w.filter(q=>q[5]>=1||!open(T).some(([px,pz])=>Math.abs(px-q[0])<(UW+q[2])/2+2&&Math.abs(pz-q[1])<(UR+q[3])/2+2));
});
MAPS.push(makeBR());
// Heroes (streetwear-tactical squad). jc=jacket pc=pants bc=boots it=inner top sk=skin hr=hair hs=hair style ac=accessory ar=sci-fi armor
// 9 heroes styled after the photo. Blue team = 4, Red team = 5.
// jt jacket type (field|zip|bomber|crop|hoodie) · jc jacket · pc pants · bc boots · it inner top · hc hood color · sk skin · hr hair · hs hair style
// fm female build · sg eyewear (sun|gls) · sc scarf/gaiter · tn turtleneck · bn beanie · ch chains · gl gloves · gf fingerless · kp knee pads · ts thigh strap · hl leg holster · bt tactical belt · sb stubble · ey eye color · lip lip color
const HERO=[
 [{n:'Nova',d:'Wavy dark hair - olive field jacket - black cargo pants',jt:'field',jc:0x707b59,pc:0x1b1b1d,bc:0x16161a,it:0x9d9d9f,sk:0xe7c5ae,hr:0x2b1c17,hs:'wavy',fm:1,ch:1,ey:0x3b2a1f,lip:0xa8545a},
  {n:'Ice',d:'Blue spiky hair - navy bomber - gray hoodie - gray cargo pants',jt:'bomber',jc:0x2c4468,pc:0x3b3d43,bc:0xd8d2c4,it:0xaaacaf,hc:0xaaacaf,sk:0xf1d0ba,hr:0x4f86cf,hs:'spiky',fm:1,ts:1,ey:0x5a86b8,lip:0xb0636a},
  {n:'Maya',d:'Blonde bangs - cream jacket - olive scarf - olive cargo pants',jt:'field',jc:0xcbc0b0,pc:0x5f6549,bc:0xdad3c5,it:0xb4b4b6,sk:0xf3d8c8,hr:0xe5d7b4,hs:'lob',fm:1,sc:0x666b55,ch:1,ey:0x7a97b0,lip:0xc27a78},
  {n:'Dusk',d:'Black beanie - sunglasses - olive hooded jacket - black gaiter',jt:'field',jc:0x58603f,pc:0x2d3125,bc:0x24241f,it:0x1c1c1e,sk:0x5f4232,hr:0x151515,hs:'beanie',bn:0x141414,sg:'sun',sc:0x19191b,ey:0x2a1b12}],
 [{n:'Onyx',d:'Curly hair - sunglasses - black jacket - cream boots',jt:'zip',jc:0x17181b,pc:0x1b1c20,bc:0xd8d2c5,it:0x202023,sk:0xd9ab8b,hr:0x1a110d,hs:'curly',sg:'sun',ey:0x3a2a20},
  {n:'Ghost',d:'Short curly hair - black hoodie - black neck gaiter',jt:'hoodie',jc:0x1b1c20,pc:0x17181b,bc:0x131314,it:0x202024,sk:0xe5bea2,hr:0x1b120e,hs:'crop',sc:0x16171a,ey:0x3a2a20},
  {n:'Frost',d:'White hair - glasses - mustard jacket - chains - gray cargo pants',jt:'field',jc:0xa98a3f,pc:0x666a72,bc:0xb79a5f,it:0x202022,sk:0xe3b998,hr:0xeceae3,hs:'spiky2',sg:'gls',sc:0x4e4d56,ch:1,gl:1,kp:1,sb:0xbab6aa,ey:0x7a8aa0},
  {n:'Snow',d:'Platinum bob - black cropped jacket - turtleneck - knee pads',jt:'crop',jc:0x18191c,pc:0x1b1c1f,bc:0x1d1d20,it:0x141416,tn:0x131315,sk:0xf5ddcc,hr:0xece6d3,hs:'bob',fm:1,gl:1,gf:1,kp:1,bt:1,ey:0x7da2c4,lip:0xb85f66},
  {n:'Volt',d:'Short brown hair - sunglasses - olive jacket - scarf - leg holster',jt:'field',jc:0x56603f,pc:0x474f33,bc:0x2c2c2e,it:0x232325,sk:0xd8a47f,hr:0x5a3b28,hs:'quiff',sg:'sun',sc:0x3c422e,hl:1,gl:1,ey:0x4a3526}]];
HERO[0].forEach((h,i)=>{const[c,p,d]=[[0x5d6346,0x454a36,'Olive camo'],[0x6b7076,0x4a4f55,'Winter gray camo'],[0x8d7a58,0x6a5c42,'Desert tan camo'],[0x33373a,0x272a2d,'Night ops']][i%4];
 Object.assign(h,{op:1,d:d+' · helmet, goggles, plate carrier',jt:'field',jc:c,pc:p,it:p,hc:p,bc:0x3b3226,hs:'none',sg:null,sc:null,tn:null,ch:0,ts:0,hl:1,gl:1,kp:1,bt:1})});
HERO[1].forEach((h,i)=>{const[a,d]=[[0xa81f28,'Crimson'],[0xc2352b,'Scarlet'],[0x8c1620,'Dark red'],[0xb52a3a,'Ruby'],[0xa33a20,'Rust red']][i%5];
 Object.assign(h,{op:2,ac:a,d:d+' and white combat armor',jt:'field',jc:0x25272c,pc:0x25272c,it:0x1b1c20,hc:0x1b1c20,bc:0x2a2b30,hs:'none',sg:null,sc:null,tn:null,ch:0,ts:0,hl:0,gl:1,kp:0,bt:1})});
let map=0,diff='normal',tm=[2,2],fill=true,wm='all'; // wm = weapon mode: all | sn (sniper only) | kn (knife only)
// tm = team sizes [Blue,Red]; fill = bots fill empty slots
const modeStr=()=>tm[0]+'v'+tm[1];
const MAXR=10,HK='csf_history';let round=1,score=[0,0],rend=false;
let scoped=false,lastHit={},dead={},klog=[],kfeed=[],kfS='',ST={},dmgBy={},panel=false,logOpen=false,editing=false,LK='csf_layout',LAY={},layBak='';
try{LAY=JSON.parse(localStorage.getItem(LK))||{}}catch(e){}
const CT={fb:90,sw:54,rl:56,sp:58,kn:52,jp:64,pa:84,md:52,gl:52,sm:52,cr:54,sd:52,sh:52,tp:46,jb:120,bgb:52},CC=Object.keys(CT);
{const h=document.getElementById('hud')||document.body;if(!document.getElementById('bgb')){const b=document.createElement('div');b.id='bgb';b.className='cc h';b.innerHTML='🎒<b class="bd" id="bgc">0</b>';h.appendChild(b)}if(!document.getElementById('bgp')){const p=document.createElement('div');p.id='bgp';p.className='h';h.appendChild(p)}} // bag button + bag panel (created here so an old index.html still works)
const EX=['hp','bl','sc','kf','hb','st','mm','wbag']; // HUD items that can also be moved (anchored by their center)
const ALLE=CC.concat(EX);
const defC=id=>{const W=innerWidth,H=innerHeight,s=CT[id],R={fb:[30,35],sp:[36,156],rl:[120,130],jp:[148,46],cr:[231,13],sd:[232,82],sw:[38,229],kn:[108,206],gl:[200,156],sm:[188,219],md:[262,150],bgb:[260,214],tp:[319,17]};
 if(id=='jb')return[100/W,1-100/H];if(id=='sh')return[.5,70/H];if(id=='pa')return[.5,.34];const[r,b]=R[id];return[1-(r+s/2)/W,1-(b+s/2)/H]};
const place=id=>{const e=$(id);
 if(EX.includes(id)){const q=LAY[id];if(q){e.style.left=q[0]*innerWidth+'px';e.style.top=q[1]*innerHeight+'px';e.style.right='auto';e.style.bottom='auto';e.style.transform='translate(-50%,-50%)'}else['left','top','right','bottom','transform'].forEach(p=>e.style[p]='');return}
 const s=CT[id],c=LAY[id]||defC(id);e.style.left=(c[0]*innerWidth-s/2)+'px';e.style.top=(c[1]*innerHeight-s/2)+'px';e.style.right='auto';e.style.bottom='auto'};
const placeAll=()=>ALLE.forEach(place);
const jc=()=>{const c=LAY.jb||defC('jb');return[c[0]*innerWidth,c[1]*innerHeight]};
const setKnob=()=>{const m=Math.hypot(joy.x,joy.y),k=m>1?1/m:1;$('jk').style.transform='translate('+joy.x*k*35+'px,'+joy.y*k*35+'px)'};
let dragId=null;
if(!document.getElementById('wbag')){const w=document.createElement('div');w.id='wbag';w.className='ex h';(document.getElementById('hud')||document.body).appendChild(w)} // works even if an old index.html is still cached
ALLE.forEach(id=>{const e=$(id);
 e.addEventListener('pointerdown',ev=>{if(!editing)return;dragId=id;e.setPointerCapture&&e.setPointerCapture(ev.pointerId);ev.preventDefault()});
 e.addEventListener('pointermove',ev=>{if(!editing||dragId!=id)return;LAY[id]=[Math.max(.04,Math.min(.96,ev.clientX/innerWidth)),Math.max(.06,Math.min(.94,ev.clientY/innerHeight))];place(id)});
 e.addEventListener('pointerup',()=>{if(dragId==id)dragId=null})});
const logText=a=>{let last=0;const o=[];a.forEach(x=>{const m=x.match(/^R(\d+) /);if(m){if(+m[1]!=last){o.push('— Round '+m[1]+' —');last=+m[1]}o.push(x.slice(m[0].length))}else o.push(x)});return o.join('\n')};
const selfK=()=>isHost?'H':'P'+(peer&&peer.id),sv=k=>ST[k]||{k:0,a:0,d:0},ASSIST=20;
const bump=(k,f)=>{(ST[k]||(ST[k]={k:0,a:0,d:0}))[f]++};
function reg(v,from,w,d){lastHit[v]={a:from,w};const m=dmgBy[v]||(dmgBy[v]={});m[from]=(m[from]||0)+d}
function roster(){const R=[{key:selfK(),team:myTeam}];for(const id in rp)R.push({key:id=='h'?'H':'P'+id,team:rp[id].team});bots.forEach((b,i)=>R.push({key:'B'+i,team:b.team}));return R}
const rank=(a,b)=>b.k-a.k||b.a-a.a||a.d-b.d;
const sbRows=()=>roster().map(e=>({key:e.key,team:e.team,n:nm(e.key),...sv(e.key)}));
function mvpOf(w){const R=sbRows().filter(r=>w==0||w==1?r.team==w:1).sort(rank);return R[0]&&(R[0].k||R[0].a)?R[0]:null}
function renderSB(el,mk){el.textContent='';el.className='sb';const R=sbRows(),me=selfK();
 [0,1].forEach(t=>{const c=document.createElement('div');c.className='tm';
  const h=document.createElement('div');h.className='th';h.textContent=(t?'🔴 RED':'🔵 BLUE')+' · '+score[t];c.appendChild(h);
  const add=(a,cls)=>{const r=document.createElement('div');r.className='row '+cls;a.forEach(v=>{const x=document.createElement('span');x.textContent=v;r.appendChild(x)});c.appendChild(r)};
  add(['Player','K','A','D'],'hd');
  R.filter(r=>r.team==t).sort(rank).forEach(r=>add([(r.key==mk?'⭐ ':'')+r.n.replace(/^(🔵|🔴)/,''),r.k,r.a,r.d],(r.key==me?'me ':'')+(r.key==mk?'mvp':'')));
  el.appendChild(c)})}
const histDetail=x=>{const o=[];if(x.mvp)o.push('⭐ MVP: '+x.mvp);if(x.sb&&x.sb.length)[0,1].forEach(t=>{o.push((t?'🔴 RED':'🔵 BLUE')+'  (K/A/D)');x.sb.filter(r=>r.t==t).forEach(r=>o.push('  '+r.n+'  '+r.k+'/'+r.a+'/'+r.d))});if(x.kl&&x.kl.length){o.push('');o.push(logText(x.kl))}return o.join('\n')||'No details'};
function refreshLog(){$('sc9').textContent='🔵 '+score[0]+' - '+score[1]+' 🔴 · Round '+round+'/'+MAXR;renderSB($('sb9'))}
function releaseTouch(){fire=false;jid=null;lid=null;fid=null;joy={x:0,y:0};setKnob()}
// History is a non-blocking overlay: game keeps running, joystick/buttons keep working while it's open
function toggleLog(){if(editing||panel)return;if(logOpen)return closeLog();logOpen=true;$('s9').classList.remove('h');refreshLog()}
function closeLog(){logOpen=false;$('s9').classList.add('h')}
$('hb').addEventListener('pointerdown',e=>{e.preventDefault();toggleLog()});
function openSet(){if(editing)return;closeLog();panel=true;$('bsur').classList.toggle('h',!running||BR);$('bext').classList.toggle('h',!running);if(running)releaseTouch();$('s10').classList.remove('h');document.exitPointerLock&&document.exitPointerLock()}
function closeP(){panel=false;closeLog();$('s10').classList.add('h');$('s13').classList.add('h');$('s16').classList.add('h')}
const ctlShow=()=>{CC.forEach(k=>{if(k!='sp'&&k!='sh'&&k!='pa'&&k!='md')$(k).classList.toggle('h',!(touch||editing))});if(!running)$('sp').classList.toggle('h',!editing);$('sh').classList.toggle('h',!(running||editing)||(BR&&!FFA&&!editing))};
const EXS={hp:'❤ 100 · USP-S 12/72',bl:'You: 🔵  |  🔵 2 vs 🔴 2',sc:'🔵 0 - 0 🔴 · Round 1/10',kf:'🔵You [AK-47] ➜ 🔴Bot1'};let sampled=[];
function startEdit(){editing=true;panel=false;layBak=JSON.stringify(LAY);closeP();panel=false;if(running)releaseTouch();
 if(!running){show('none');$('hud').classList.remove('h')}
 $('hud').classList.add('ed');$('eb').classList.remove('h');CC.forEach(k=>$(k).classList.remove('h'));
 sampled=[];for(const k in EXS)if(!$(k).textContent){$(k).textContent=EXS[k];sampled.push(k)}
 placeAll();bagHud()}
function endEdit(){editing=false;bagHud();dragId=null;
 sampled.forEach(k=>{$(k).textContent=k=='kf'?kfS:''});sampled=[];if(running)updSc();$('hud').classList.remove('ed');$('eb').classList.add('h');ctlShow();placeAll();
 if(!running){$('hud').classList.add('h');show('s1')}}
function saveEdit(){try{localStorage.setItem(LK,JSON.stringify(LAY))}catch(e){}endEdit()}
function cancelEdit(){try{LAY=JSON.parse(layBak)||{}}catch(e){LAY={}}endEdit()}
function resetLay(){LAY={};try{localStorage.removeItem(LK)}catch(e){}placeAll()}
async function goLandscape(){ // fullscreen + lock orientation (Android Chrome). iOS can't lock: ask to rotate manually.
 try{const el=document.documentElement;if(!document.fullscreenElement&&el.requestFullscreen)await el.requestFullscreen({navigationUI:'hide'})}catch(e){}
 try{await screen.orientation.lock('landscape');toast('🔄 Landscape ON')}
 catch(e){toast(innerWidth>innerHeight?'🔄 Already landscape':'🔄 Turn on auto-rotate and rotate your phone sideways')}}
{const eb=$('eb');let dg=null;  // drag the edit bar (Save / Reset / Cancel) out of the way
 eb.addEventListener('pointerdown',ev=>{if(ev.target.closest('button'))return;const r=eb.getBoundingClientRect();dg=[ev.clientX-r.left,ev.clientY-r.top];eb.style.transform='none';eb.style.left=r.left+'px';eb.style.top=r.top+'px';eb.setPointerCapture&&eb.setPointerCapture(ev.pointerId);ev.preventDefault()});
 eb.addEventListener('pointermove',ev=>{if(!dg)return;eb.style.left=Math.max(0,Math.min(innerWidth-eb.offsetWidth,ev.clientX-dg[0]))+'px';eb.style.top=Math.max(0,Math.min(innerHeight-eb.offsetHeight,ev.clientY-dg[1]))+'px'});
 const up=()=>{dg=null};eb.addEventListener('pointerup',up);eb.addEventListener('pointercancel',up)}
function jump(){if(cheat3&&ug>0){if(ugRel)ugOut();return}if(me.dn||me.vh||me.ps)return;if(me.pl||me.zp||me.cl||inAir()){chute();return}if(running&&!buy&&!panel&&!editing&&me.hp>0){if(me.sl){me.am={dx:me.sl.dx,dz:me.sl.dz,v:slideV(me.sl.t)};me.sl=null;me.slc=.5}if(me.pr){me.pr=0;return}if((me.y||0)<=gh(me.x,me.z,me.y||0)+.05)me.vy=5.2}}
const zs=()=>scoped?(wp().ads?.55:.3):1;
const toggleScope=()=>{if((wp().sn||wp().ads)&&me.hp>0&&rl<=0&&!buy)scoped=!scoped};
function nm(k){const c=k[0],i=k.slice(1),self=isHost?'H':'P'+(peer&&peer.id);let t,n;
 if(c=='B'){t=bots[i]&&bots[i].team;n='Bot'+(+i+1)}
 else if(c=='H'){t=isHost?myTeam:rp.h&&rp.h.team;n=NM.H||'Host'}
 else{t=k==self?myTeam:rp[i]&&rp[i].team;n=NM[k]||'P'+i.slice(-3)}
 return(t?'🔴':'🔵')+(k==self?'You':n)}
function renderKF(){const x=kfeed.filter(e=>now-e.t<7).slice(-5).map(e=>e.s).join('\n');if(x!=kfS){kfS=x;$('kf').textContent=x}}
function addKill(k,v,w,r,as){if(v==selfK())myKiller={k,w,t:now};if(k&&k==selfK()&&v!=k)addPts(PT_KILL);if((as||[]).includes(selfK()))addPts(PT_ASSIST);if(k)bump(k,'k');bump(v,'d');(as||[]).forEach(a=>bump(a,'a'));const x='R'+r+' '+(k?nm(k)+(w?' ['+w+']':'')+' ➜ ':'☠ ')+nm(v);if(TK&&k&&teamOf(k)!=null&&teamOf(k)!=teamOf(v)){score[teamOf(k)]++;updSc()}klog.push(x);if(klog.length>200)klog.shift();kfeed.push({t:now,s:x});if(kfeed.length>20)kfeed.shift();renderKF();if(logOpen)refreshLog()}
function emitKill(k,v,w,as){addKill(k,v,w,round,as);conns.forEach(c=>c.open&&c.send({t:'kill',k,v,w,r:round,as}))}
function trackKills(){
 const f=(key,hp)=>{if(hp>0){delete dead[key];return}if(dead[key])return;dead[key]=1;const l=lastHit[key];if(l&&l.a){const dm=dmgBy[key]||{},as=Object.keys(dm).filter(x=>x!=l.a&&dm[x]>=ASSIST);delete lastHit[key];delete dmgBy[key];emitKill(l.a,key,l.w,as)}else if(BR&&!l)emitKill(null,key,'Zone')};
 f('H',me.hp);for(const id in rp)f('P'+id,rp[id].hp);bots.forEach((b,i)=>f('B'+i,b.hp));
}
const getHist=()=>{try{return JSON.parse(localStorage.getItem(HK))||[]}catch(e){return[]}};
function saveHist(w){try{const h=getHist();h.unshift({d:Date.now(),map:MAPS[map].n,mode:modeStr(),diff,team:myTeam,w,sc:score.slice(),host:isHost,kl:klog.slice(-120),sb:sbRows().map(r=>({n:r.n,t:r.team,k:r.k,a:r.a,d:r.d})),mvp:(()=>{const m=mvpOf(w);return m?m.n+' '+m.k+'/'+m.a+'/'+m.d:''})()});localStorage.setItem(HK,JSON.stringify(h.slice(0,30)))}catch(e){}}
function showHist(){const h=getHist(),L=$('hl');L.innerHTML=h.length?'':'No history yet';
 h.forEach(x=>{const r=x.w==2?'🤝 Draw':x.w==x.team?'🏆 Win':'💀 Loss',d=document.createElement('div');
  d.textContent=r+' · '+x.sc[x.team]+'-'+x.sc[1-x.team]+' · '+x.map+' · '+(typeof x.mode=='string'?x.mode:x.mode+'v'+x.mode)+(x.host?' · '+DF[x.diff].n:'')+' · '+new Date(x.d).toLocaleString()+' ▾';
  const k=document.createElement('div');k.style.cssText='display:none;font-size:12px;opacity:.85;white-space:pre-wrap;padding:4px 0 0 8px';
  k.textContent=histDetail(x);d.style.cursor='pointer';d.onclick=()=>k.style.display=k.style.display=='none'?'block':'none';d.appendChild(k);L.appendChild(d)});show('s8')}
const updSc=()=>{if(BR){$('sc').textContent='🪂 Battle Royale · 💀 '+sv(selfK()).k+' kills';return}$('sc').textContent='🔵 '+score[0]+' - '+score[1]+' 🔴 · '+(TK?'first to '+TK:'Round '+round+'/'+MAXR);if(logOpen)refreshLog()};
const roundMsg=(w,fin)=>{if(w>=0&&w==myTeam)addPts(PT_ROUND);$('rm').textContent=(w<0?'⏱ Time is up · next round ':w==myTeam?'✅ Round won ':'❌ Round lost ')+round+(fin?' (last)':'');updSc()};
function newRound(){
 svCancel();round++;rend=false;$('rm').textContent='';fire=false;lastHit={};dead={};dmgBy={};scoped=false;clearFx();rec=[];myKiller=null;endDeath();
 bots.forEach(b=>{const s=spawnPos(b.team);b.x=s[0];b.z=s[1];b.y=s[2]||0;b.hp=100;b.cd=1+Math.random();botKit(b)});
 for(const id in rp)rp[id].hp=100;
 loseGearIfDead();me.hp=100;conns.forEach(c=>c.open&&c.send({t:'nr',r:round}));updSc();toShop(myTeam);
}
function btns(el,items,cur,cb){$(el).innerHTML='';items.forEach(([k,t])=>{const b=document.createElement('button');b.textContent=t;b.className=cur()==k?'on':'';b.onclick=()=>{cb(k);[...$(el).children].forEach(c=>c.className='');b.className='on'};$(el).appendChild(b)})}
const wmBtns=()=>btns('wmd',[['all','🔫 All weapons'],['sn','🔭 Sniper only'],['kn','🔪 Knife only']],()=>wm,k=>wm=k);wmBtns();
btns('maps',MAPS.map((m,i)=>[i,m.n]).filter(([i])=>!MAPS[i].br),()=>map,k=>map=k);
const updSum=()=>{const e=$('msum');if(e)e.textContent=modeStr()+(fill?' · bots fill empty slots':' · no extra bots (only 1 bot if there is no opponent)')};
btns('mb',[1,2,3,4,5].map(n=>[n,'🔵 '+n]),()=>tm[0],k=>{tm[0]=k;updSum()});
btns('mr',[1,2,3,4,5].map(n=>[n,'🔴 '+n]),()=>tm[1],k=>{tm[1]=k;updSum()});
btns('mf',[[1,'🤖 Add bots'],[0,'🚫 No bots']],()=>fill?1:0,k=>{fill=!!k;updSum()});updSum();
const dfsBtns=()=>btns('dfs',Object.entries(DF).map(([k,v])=>[k,v.n]),()=>diff,k=>diff=k);dfsBtns();
// ---- game mode + Battle Royale menu ----
const BRI=MAPS.findIndex(m=>m.br),brClamp=v=>{v=Math.round(+v);return isNaN(v)?brN:gmode=='ffa'?Math.max(2,Math.min(20,v)):Math.max(1,Math.min(99,v))};
const brUi=()=>{const b=gmode=='br'||gmode=='ffa';$('brt').textContent=gmode=='ffa'?'Total players, you + friends + bots (2 - 20)':'How many enemies? (1 - 99) · up to 100 players total';['brt','brn','brq'].forEach(id=>$(id).classList.toggle('h',!b));['ltl','ltc','o22f'].forEach(id=>$(id).classList.toggle('h',b));$('o22t').textContent=gmode=='br'?'🪂 BATTLE ROYALE':gmode=='ffa'?'🔫 FREE FOR ALL':'⚔ CLASSIC';['mapt','maps'].forEach(id=>$(id).classList.toggle('h',b));['wmt','wmd','gtbox'].forEach(id=>$(id).classList.toggle('h',gmode!='classic'));if(gmode!='classic'&&wm!='all'){wm='all';wmBtns()}['bst','bsq'].forEach(id=>$(id).classList.toggle('h',gmode!='br'));['bdt','bdf'].forEach(id=>$(id).classList.toggle('h',gmode=='br'))};
btns('gtr',[[0,'Rounds'],[1,'Kill race']],()=>+tkOn,k=>{tkOn=!!k;$('tkn').classList.toggle('h',!k)});
function pickMode(k){gmode=k;brN=brClamp(brN);$('brn').value=brN;brUi();show('s22')}
btns('gm',[['classic','⚔ Classic'],['br','🪂 Battle Royale'],['ffa','🔫 Free For All']],()=>gmode,k=>{gmode=k;brN=brClamp(brN);$('brn').value=brN;brUi();show('s22')});
btns('bdf',Object.entries(DF).map(([k,v])=>[k,v.n]),()=>diff,k=>diff=k);
btns('brq',[10,25,50].map(n=>[n,n+' enemies']),()=>brN,k=>{brN=brClamp(k);$('brn').value=brN});
let brSq=1;btns('bsq',[[1,'👤 Solo'],[2,'👥 Duo'],[4,'🛡 Squad (4)'],[5,'🛡 Squad (5)']],()=>brSq,k=>{brSq=+k});
$('brn').value=brN;
$('brn').addEventListener('input',()=>{const v=parseInt($('brn').value);if(!isNaN(v))brN=brClamp(v)});
$('brn').addEventListener('change',()=>{brN=brClamp($('brn').value);$('brn').value=brN});
brUi();

// ---------- 3D ----------
const scene=new T.Scene(),cam=new T.PerspectiveCamera(75,1,.1,100),ren=new T.WebGLRenderer({antialias:true});
ren.setPixelRatio(Math.min(devicePixelRatio,2));document.body.prepend(ren.domElement);
cam.rotation.order='YXZ';scene.add(cam);
// ---------- REALISTIC GRAPHICS (COD-style): filmic tone mapping, soft sun shadows, PBR materials, textures, gradient sky, vignette ----------
ren.toneMapping=T.ACESFilmicToneMapping;ren.toneMappingExposure=1.2;   // <- raise/lower this number if the picture is too dark/bright
ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;
{const v=document.createElement('div');v.id='vg';ren.domElement.after(v)}
scene.add(new T.HemisphereLight(0xdfeaff,0x6a5a48,.55));
const SUNOFF=new T.Vector3(30,55,20),dl=new T.DirectionalLight(0xfff1d6,1.5);dl.position.copy(SUNOFF);scene.add(dl,dl.target);
{const SM=matchMedia('(pointer:coarse)').matches?1024:2048,c=dl.shadow.camera;dl.castShadow=true;dl.shadow.mapSize.set(SM,SM);c.left=-34;c.right=34;c.top=34;c.bottom=-34;c.near=5;c.far=140;dl.shadow.bias=-.0006;dl.shadow.normalBias=.04}
// graphics settings (saved on the phone)
let GFX={q:1,b:120,sh:1,hr:1};try{Object.assign(GFX,JSON.parse(localStorage.getItem('csf_gfx'))||{})}catch(e){}
function gfxApply(){ren.setPixelRatio(Math.min(devicePixelRatio,GFX.hr?2:1));dl.castShadow=!!GFX.sh;ren.toneMappingExposure=GFX.b/100;
 const on=(id,n)=>document.querySelectorAll('#'+id+' button').forEach((e,i)=>e.classList.toggle('on',i==n));on('gq',GFX.q);on('tsh',GFX.sh);on('thr',GFX.hr);const v=document.getElementById('vbri');if(v)v.value=GFX.b}
const gfxSave=()=>{try{localStorage.setItem('csf_gfx',JSON.stringify(GFX))}catch(e){}gfxApply()};
function setQ(q){GFX.q=q;if(q<2)GFX.sh=GFX.hr=q;gfxSave()}
function setG(k,v){GFX[k]=v;GFX.q=2;gfxSave()}
function setBri(v){GFX.b=+v;gfxSave()}
function setTab(t){for(const k of'gsc')document.getElementById('tg_'+k).classList.toggle('h',k!=t);document.querySelectorAll('.stabs button').forEach(e=>e.classList.toggle('on',e.dataset.t==t))}
gfxApply();
// procedural concrete / ground textures (no image files needed)
function mkTex(kind){const S=256,cv=document.createElement('canvas');cv.width=cv.height=S;const x=cv.getContext('2d');
 x.fillStyle='#e4e4e4';x.fillRect(0,0,S,S);let sd=kind*7919+13;const r=()=>(sd=(sd*1664525+1013904223)>>>0)/4294967296;
 for(let i=0;i<4200;i++){const g=140+r()*115|0;x.fillStyle='rgba('+g+','+g+','+g+','+(.06+r()*.2)+')';const w=1+r()*(kind?2.6:2);x.fillRect(r()*S,r()*S,w,w*(.6+r()))}
 for(let i=0;i<30;i++){const gx=r()*S,gy=r()*S,rad=14+r()*44,dark=r()<.55;for(const ox of[-S,0,S])for(const oy of[-S,0,S]){const gr=x.createRadialGradient(gx+ox,gy+oy,0,gx+ox,gy+oy,rad);gr.addColorStop(0,dark?'rgba(70,70,70,.2)':'rgba(255,255,255,.16)');gr.addColorStop(1,'rgba(128,128,128,0)');x.fillStyle=gr;x.fillRect(gx+ox-rad,gy+oy-rad,rad*2,rad*2)}}
 if(kind){x.strokeStyle='rgba(30,30,30,.32)';x.lineWidth=2;x.beginPath();x.moveTo(0,1);x.lineTo(S,1);x.moveTo(0,S/2);x.lineTo(S,S/2);x.moveTo(1,0);x.lineTo(1,S);x.moveTo(S/2,0);x.lineTo(S/2,S);x.stroke();
  x.lineWidth=1;for(let i=0;i<9;i++){let px=r()*S,py=r()*S;x.beginPath();x.moveTo(px,py);for(let j=0;j<5;j++){px+=(r()-.5)*18;py+=(r()-.2)*14;x.lineTo(px,py)}x.strokeStyle='rgba(20,20,20,.22)';x.stroke()}}
 const t=new T.CanvasTexture(cv);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,ren.capabilities.getMaxAnisotropy());return t}
const TEX_W=mkTex(1),TEX_G=mkTex(0);
const stdMat=(c,t)=>new T.MeshStandardMaterial({color:c,map:t,bumpMap:t,bumpScale:.8,roughness:.94,metalness:0});
// box whose texture keeps the same size on every wall (1 tile = 3 m)
function bgeo(w,h,d){const g=new T.BoxGeometry(w,h,d),uv=g.attributes.uv,k=1/3,D=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
 for(let f=0;f<6;f++)for(let i=0;i<4;i++){const j=f*4+i;uv.setXY(j,uv.getX(j)*D[f][0]*k,uv.getY(j)*D[f][1]*k)}uv.needsUpdate=true;return g}
// gradient sky dome + sun glow (follows the camera)
const sky=new T.Group();scene.add(sky);
{const g=new T.SphereGeometry(80,24,14);g.setAttribute('color',new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3));sky.userData.g=g;
 const m=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,fog:false,depthWrite:false}));m.frustumCulled=false;m.renderOrder=-10;sky.add(m);
 const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),gr=x.createRadialGradient(64,64,0,64,64,64);
 gr.addColorStop(0,'rgba(255,250,225,1)');gr.addColorStop(.1,'rgba(255,240,190,.9)');gr.addColorStop(.3,'rgba(255,215,140,.28)');gr.addColorStop(1,'rgba(255,200,120,0)');x.fillStyle=gr;x.fillRect(0,0,128,128);
 const sp=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),blending:T.AdditiveBlending,depthWrite:false,fog:false,transparent:true}));sp.scale.set(50,50,1);sp.position.copy(SUNOFF).normalize().multiplyScalar(70);sky.add(sp)}
function setSky(hex){const g=sky.userData.g,p=g.attributes.position,c=g.attributes.color,h=new T.Color(hex),z=h.clone().multiply(new T.Color(.55,.7,1.05)),k=new T.Color();
 for(let i=0;i<p.count;i++){const t=p.getY(i)/80;if(t<=0)k.copy(h);else k.copy(h).lerp(z,Math.pow(t,.55));c.setXYZ(i,k.r,k.g,k.b)}c.needsUpdate=true;sky.userData.hex=hex}
const MC={},mat=c=>MC[c]||(MC[c]=new T.MeshStandardMaterial({color:c,roughness:.78,metalness:.06}));
const gun=new T.Group();gun.position.set(.25,-.22,-.5);cam.add(gun);
const mzL=new T.PointLight(0xffa24a,0,7);cam.add(mzL);   // muzzle-flash light (always in the scene so shaders never recompile)
// reflection map for the metal parts of the gun
const GENV=(()=>{const mk=f=>{const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');f(x);return c},
 side=b=>mk(x=>{const g=x.createLinearGradient(0,0,0,32);g.addColorStop(0,'#c4d4ea');g.addColorStop(.48,'#8d9298');g.addColorStop(.52,'#4a443b');g.addColorStop(1,'#26221d');x.fillStyle=g;x.fillRect(0,0,32,32);if(b){x.fillStyle='rgba(255,255,255,.9)';x.fillRect(5,4,22,7)}}),
 up=mk(x=>{x.fillStyle='#e8f0ff';x.fillRect(0,0,32,32)}),dn=mk(x=>{x.fillStyle='#2e2820';x.fillRect(0,0,32,32)});
 const t=new T.CubeTexture([side(1),side(0),up,dn,side(1),side(0)]);t.needsUpdate=true;return t})();
const GMC={};
function gm(c,m,r,e){const k=c+'|'+m+'|'+r+'|'+e;return GMC[k]||(GMC[k]=new T.MeshStandardMaterial({color:c,metalness:m,roughness:r,envMap:GENV,envMapIntensity:e==null?.9:e}))}
const WMT={};let WGR=null;
function woodMat(c){if(WMT[c])return WMT[c];if(!WGR){const cv=document.createElement('canvas');cv.width=256;cv.height=64;const x=cv.getContext('2d');x.fillStyle='#e6dccf';x.fillRect(0,0,256,64);
 for(let i=0;i<80;i++){const y=Math.random()*64,a=.07+Math.random()*.25;x.strokeStyle='rgba(70,35,12,'+a+')';x.lineWidth=.5+Math.random()*1.7;x.beginPath();x.moveTo(0,y);for(let X=0;X<=256;X+=32)x.lineTo(X,y+Math.sin(X*.045+i)*2.6);x.stroke()}
 WGR=new T.CanvasTexture(cv);WGR.wrapS=WGR.wrapT=T.RepeatWrapping}
 return WMT[c]=new T.MeshStandardMaterial({color:c,map:WGR,metalness:0,roughness:.42,envMap:GENV,envMapIntensity:.5})}
function gunMat(c){const r=c>>16&255,g=c>>8&255,b=c&255;
 if(c==0xd0d4d8)return gm(c,.95,.18,1.1);
 if(c==0x7a4a20||c==0x5a3a1a)return woodMat(c);
 if(r<90&&g<90&&b<90)return gm(c,.82,.34,1);
 return gm(c,.3,.5,.6)}
const FLT=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.translate(64,64);
 const g=x.createRadialGradient(0,0,0,0,0,62);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.2,'rgba(255,225,140,.95)');g.addColorStop(.55,'rgba(255,140,40,.45)');g.addColorStop(1,'rgba(255,90,0,0)');x.fillStyle=g;x.fillRect(-64,-64,128,128);
 x.globalCompositeOperation='lighter';for(let i=0;i<6;i++){x.save();x.rotate(i*Math.PI/3+.3);const l=x.createLinearGradient(0,0,60,0);l.addColorStop(0,'rgba(255,230,160,.9)');l.addColorStop(1,'rgba(255,160,60,0)');x.fillStyle=l;x.beginPath();x.moveTo(0,-4);x.lineTo(60,0);x.lineTo(0,4);x.fill();x.restore()}
 return new T.CanvasTexture(c)})();
const FLM=new T.MeshBasicMaterial({map:FLT,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,fog:false});
// first-person weapon motion: walk bob, breathing, look sway, reload dip
const gv={px:0,pz:0,bt:0,yw:0,pt:0,sx:0,sy:0,k:0};
function vmMove(dt){
 const dx=me.x-gv.px,dz=me.z-gv.pz;gv.px=me.x;gv.pz=me.z;let sp=Math.hypot(dx,dz)/Math.max(dt,.001);if(!isFinite(sp)||sp>14)sp=0;
 gv.k+=(Math.min(1,sp/5)-gv.k)*Math.min(1,8*dt);if(gv.k>.04)gv.bt+=dt*(7+gv.k*3);
 let dy=yaw-gv.yw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));const dp=pitch-gv.pt;gv.yw=yaw;gv.pt=pitch;const q=Math.min(1,9*dt);
 gv.sx+=(Math.max(-.05,Math.min(.05,-dy/Math.max(dt,.001)*.012))-gv.sx)*q;gv.sy+=(Math.max(-.035,Math.min(.035,dp/Math.max(dt,.001)*.01))-gv.sy)*q;
 let off=0;if(rl>0){const W=wp();off=Math.sin(Math.max(0,Math.min(1,1-rl/(W.rt||1)))*Math.PI)}
 gun.position.x=.25+Math.sin(gv.bt)*.014*gv.k+gv.sx;
 gun.position.y=-.22-Math.abs(Math.cos(gv.bt))*.016*gv.k+Math.sin(now*1.7)*.0025+gv.sy-off*.14;
 gun.rotation.z=-gv.sx*1.8+off*.45;gun.rotation.y=gv.sx*1.4-off*.35}
function rs(){ren.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();placeAll()}rs();onresize=rs;
let mg,bg,solids=[],walls=[],floors=[];
// ---------- realistic textures for classic maps (painted once, then reused) ----------
const RTX={},GKIND=['sand','concrete','grass','grass','dirt','grass','grass'];
function rTex(kind,base){const key=kind+(base||'');if(RTX[key])return RTX[key];
 const S=512,cv=document.createElement('canvas');cv.width=cv.height=S;const x=cv.getContext('2d');
 let sd=kind.length*7919+(base||7)%9973;const r=()=>(sd=(sd*1664525+1013904223)>>>0)/4294967296;
 const sh=(c,f)=>'rgb('+[16,8,0].map(b=>Math.min(255,(c>>b&255)*f)|0).join()+')';
 const box=(c,a,b,w,h)=>{x.fillStyle=c;x.fillRect(a,b,w,h)},speck=(c,n,lo,hi,sz)=>{for(let i=0;i<n;i++){const w=1+r()*sz;box(sh(c,lo+r()*(hi-lo)),r()*S,r()*S,w,w)}};
 if(kind=='brick'){box('#cfccc6',0,0,S,S);for(let row=0;row<12;row++)for(let c=-1;c<6;c++){const a=c*102+(row%2)*51,b=row*S/12;box(sh(0xffffff,.66+r()*.26),a+3,b+3,96,36);box('rgba(0,0,0,.22)',a+3,b+34,96,5)}speck(0x999999,3500,.5,1.6,2)}
 else if(kind=='wood'){for(let p=0;p<8;p++){box(sh(0xffffff,.7+r()*.25),p*64,0,64,S);box('rgba(0,0,0,.45)',p*64,0,3,S);for(let i=0;i<22;i++)box('rgba(60,35,10,'+(.08+r()*.18)+')',p*64+4+r()*56,r()*S,1+r()*2,30+r()*150);box('#333',p*64+30,12,5,5);box('#333',p*64+30,268,5,5)}}
 else{const soil=kind=='grass'||kind=='dirt'||kind=='sand';box(sh(base,1),0,0,S,S);
  for(let i=0;i<60;i++){const a=r()*(S-160)+80,b=r()*(S-160)+80,q=20+r()*60,g=x.createRadialGradient(a,b,0,a,b,q);g.addColorStop(0,r()<.5?'rgba(0,0,0,.2)':kind=='grass'?'rgba(140,110,60,.35)':'rgba(255,240,210,.18)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(a-q,b-q,2*q,2*q)}
  speck(base,9000,.65,1.35,2.5);
  if(kind=='grass')for(let i=0;i<2600;i++){const a=r()*S,b=r()*S;x.strokeStyle=sh(base,.6+r()*.9);x.beginPath();x.moveTo(a,b);x.lineTo(a+r()*6-3,b-4-r()*7);x.stroke()}
  if(soil)for(let i=0;i<170;i++){const a=r()*S,b=r()*S,w=2+r()*4;box('rgba(0,0,0,.35)',a+1,b+2,w,w*.7);box(sh(0xb0a590,.6+r()*.5),a,b,w,w*.7)}
  else{for(let a=0;a<S;a+=256){box('rgba(0,0,0,.35)',a,0,3,S);box('rgba(0,0,0,.35)',0,a,S,3)}}}
 const t=new T.CanvasTexture(cv);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,ren.capabilities.getMaxAnisotropy());return RTX[key]=t}
// small stones / grass tufts on the ground (decoration only: no collision, bullets pass)
function groundBits(M,R,kind){const grass=kind=='grass',N=grass?1600:500,geo=grass?new T.ConeGeometry(.09,.32,3):new T.DodecahedronGeometry(.11,0);
 const m=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color:grass?new T.Color(M.fl).multiplyScalar(1.15):0x8d8373,roughness:1}),N),o=new T.Object3D();
 let sd=555;const r=()=>(sd=(sd*1664525+1013904223)>>>0)/4294967296;
 for(let i=0;i<N;i++){o.position.set((r()*2-1)*(R-1.5),grass?.13:.04,(r()*2-1)*(R-1.5));if(M.tn&&Math.abs(o.position.z)<UL&&M.tn.some(t=>Math.abs(o.position.x-t)<UW/2+.3))o.position.y=-9;o.rotation.set(0,r()*6.28,0);o.scale.setScalar(.5+r());o.updateMatrix();m.setMatrixAt(i,o.matrix)}
 m.receiveShadow=true;m.raycast=()=>{};mg.add(m)}
// ---------- REALISTIC MAP DRESSING (visual only: no collision, bullets and line of sight ignore it) ----------
// theme per map, in MAPS order: Dust, Warehouse, Maze, Villa, Tower Yard, Fortress, Outpost, Battle Royale
const THEMES={
 desert:{sky:0xd9c7a4,fl:0xb59a6c,hill:'#a08560',far:'#b7a486',leaf:[0x5f6b35,0x77703a],wall:['plaster','brick'],hemi:[0xffefd8,0x7a6040],sun:0xffe2b0},
 industrial:{sky:0xaab6c0,fl:0x6c6e70,hill:'#59636a',far:'#8a969f',leaf:[0x2f4a34,0x3d5a3c],wall:['siding','concrete'],hemi:[0xdfe8f2,0x50504e],sun:0xfff0da},
 autumn:{sky:0xc3d3e0,fl:0x6f7a3e,hill:'#7a5a34',far:'#8e95a0',leaf:[0xb8651f,0xa23c1c,0xc9962a,0x4d6b30],wall:['brick','plaster'],hemi:[0xe6efff,0x6a5030],sun:0xffd9a0},
 snow:{sky:0xb9d2ea,fl:0xdfe7ef,hill:'#8d9db0',far:'#aebdd0',leaf:[0x2e4a42,0x3c5a4e],wall:['concrete','siding'],hemi:[0xeaf4ff,0x8894a8],sun:0xfff4e6,snow:1}};
const MTH=['desert','industrial','autumn','autumn','industrial','snow','snow','snow'];
MAPS.forEach((M,i)=>{const t=THEMES[MTH[i]||'autumn'];M.sky=t.sky;M.fl=t.fl});

function wTex(kind){const key='w_'+kind;if(RTX[key])return RTX[key];
 const S=512,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');let sd=kind.length*131+5;const r=()=>(sd=(sd*1664525+1013904223)>>>0)/4294967296;
 const box=(f,a,b,w,h)=>{x.fillStyle=f;x.fillRect(a,b,w,h)};box('#e2e0da',0,0,S,S);
 if(kind=='siding'){for(let i=0;i<S;i+=32){box('rgba(255,255,255,.55)',i+4,0,8,S);box('rgba(0,0,0,.28)',i+20,0,7,S)}box('rgba(0,0,0,.3)',0,254,S,4)}
 if(kind=='concrete'){for(let a=0;a<S;a+=256){box('rgba(0,0,0,.3)',a,0,3,S);box('rgba(0,0,0,.3)',0,a,S,3)}for(let a=30;a<S;a+=256)for(let b=30;b<S;b+=256){box('rgba(0,0,0,.35)',a,b,7,7);box('rgba(0,0,0,.35)',a+190,b+190,7,7)}}
 for(let i=0;i<7000;i++){const g=r()<.5?0:255;box('rgba('+g+','+g+','+g+','+r()*.13+')',r()*S,r()*S,1+r()*3,1+r()*3)}
 for(let i=0;i<34;i++){const a=r()*S,l=40+r()*220,g=x.createLinearGradient(0,0,0,l);g.addColorStop(0,'rgba(70,55,40,'+(.08+r()*.16)+')');g.addColorStop(1,'rgba(70,55,40,0)');x.save();x.translate(a,r()*S*.6);x.fillStyle=g;x.fillRect(0,0,2+r()*9,l);x.restore()} // water stains
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,ren.capabilities.getMaxAnisotropy());return RTX[key]=t}

// painted horizon (mountains + town silhouette) that lives inside the sky, so it costs one draw call
const PANO={};let panoMesh=null;
function panoTex(name){if(PANO[name])return PANO[name];const th=THEMES[name],W=2048,H=384,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
 let sd=name.length*977+3;const r=()=>(sd=(sd*1664525+1013904223)>>>0)/4294967296;
 const range=(col,base,amp,k,cap)=>{const p=[],ph=r()*6;for(let i=0;i<=128;i++){const a=i/128*6.2832;p.push(base-amp*(.55+.3*Math.sin(a*k+ph)+.15*Math.sin(a*(k*3+1)+ph*2))-(i%128?r()*12:0))}p[128]=p[0];
  const path=()=>{x.beginPath();x.moveTo(0,H);p.forEach((y,i)=>x.lineTo(i*W/128,y));x.lineTo(W,H);x.closePath()};path();x.fillStyle=col;x.fill();
  if(cap){x.save();path();x.clip();x.fillStyle='#f4f8fd';x.beginPath();x.moveTo(0,0);for(let i=0;i<=128;i++)x.lineTo(i*W/128,base-amp*.62+(i%2?14:-6));x.lineTo(W,0);x.closePath();x.fill();x.restore()}};
 range(th.far,290,190,3,th.snow||name=='autumn');range(th.hill,330,100,5,false);
 if(name=='industrial'||th.snow){for(const cx of[380,520,1500]){x.fillStyle='#8f9299';x.beginPath();x.moveTo(cx-55,330);x.quadraticCurveTo(cx-22,230,cx-36,150);x.lineTo(cx+36,150);x.quadraticCurveTo(cx+22,230,cx+55,330);x.fill();x.fillStyle='rgba(255,255,255,.35)';for(let i=0;i<9;i++){x.beginPath();x.arc(cx+i*9+r()*14,140-i*11,18+i*3,0,6.3);x.fill()}}}
 for(let i=0;i<90;i++){const a=r()*W,w=14+r()*40,h=14+r()*(name=='industrial'?70:36);x.fillStyle=['#6d6a68','#7c6b5e','#5f6a74'][i%3];x.fillRect(a,338-h,w,h+20);
  if(th.snow){x.fillStyle='#eef3f9';x.fillRect(a-2,336-h,w+4,5)}x.fillStyle='rgba(20,30,45,.5)';for(let y=344-h;y<330;y+=10)for(let q=4;q<w-5;q+=9)x.fillRect(a+q,y,4,5)}
 for(let i=0;i<420;i++){const a=r()*W,h=16+r()*30;x.fillStyle='#'+th.leaf[i%th.leaf.length].toString(16).padStart(6,'0');x.beginPath();x.moveTo(a,348-h);x.lineTo(a+h*.3,350);x.lineTo(a-h*.3,350);x.fill()}
 x.fillStyle=th.hill;x.fillRect(0,346,W,H-346);
 const t=new T.CanvasTexture(c);return PANO[name]=t}
function setPano(name){if(!panoMesh){panoMesh=new T.Mesh(new T.CylinderGeometry(74,74,34,64,1,true),new T.MeshBasicMaterial({side:T.BackSide,fog:false,depthWrite:false,alphaTest:.5}));panoMesh.renderOrder=-9;panoMesh.frustumCulled=false;panoMesh.position.y=13;sky.add(panoMesh)}
 panoMesh.material.map=panoTex(name);panoMesh.material.needsUpdate=true}

// many copies of one shape in one draw call. list items: [x,y,z, sx,sy,sz, rotY, color]
function inst(geo,list,o){if(!list.length)return;const m=new T.InstancedMesh(geo,new T.MeshStandardMaterial(Object.assign({color:0xffffff,roughness:.9,metalness:0},o)),list.length),d=new T.Object3D(),c=new T.Color();
 list.forEach((q,i)=>{d.position.set(q[0],q[1],q[2]);d.scale.set(q[3],q[4],q[5]);d.rotation.set(0,q[6]||0,0);d.updateMatrix();m.setMatrixAt(i,d.matrix);m.setColorAt(i,c.setHex(q[7]))});
 m.frustumCulled=false;m.receiveShadow=true;m.raycast=()=>{};mg.add(m);return m}

function dressMap(M,i){
 const name=MTH[i]||'autumn',th=THEMES[name],R=M.R||30;
 scene.children.forEach(o=>{if(o.isHemisphereLight){o.color.setHex(th.hemi[0]);o.groundColor.setHex(th.hemi[1])}});dl.color.setHex(th.sun);
 setPano(name);
 if(M.br){const f=mg.children[0];if(f){const t=rTex('dirt',0x9b8468).clone(),c=t.image,x=c.getContext&&c.getContext('2d');
   if(x){const k=document.createElement('canvas');k.width=k.height=512;const y=k.getContext('2d');y.drawImage(c,0,0);let q=77;const rr=()=>(q=(q*1664525+1013904223)>>>0)/4294967296;
    for(let n=0;n<170;n++){const a=rr()*512,b=rr()*512,s=18+rr()*52;for(const ox of[-512,0,512])for(const oy of[-512,0,512]){const g=y.createRadialGradient(a+ox,b+oy,0,a+ox,b+oy,s);g.addColorStop(0,'rgba(238,244,251,.95)');g.addColorStop(.6,'rgba(232,239,248,.7)');g.addColorStop(1,'rgba(232,239,248,0)');y.fillStyle=g;y.fillRect(a+ox-s,b+oy-s,2*s,2*s)}}
    const u=new T.CanvasTexture(k);u.wrapS=u.wrapT=T.RepeatWrapping;u.repeat.set(R/12,R/12);f.material=stdMat(0xffffff,u)}}}
 let sd=4321+i*97;const r=()=>(sd=(sd*1664525+1013904223)>>>0)/4294967296,pick=a=>a[Math.floor(r()*a.length)];
 const trunk=[],leaf=[],cap=[],glass=[],frame=[],roof=[],rock=[],tent=[],bar=[];
 const pine=(x,z,h)=>{const col=pick(th.leaf),a=r()*6;trunk.push([x,h*.2,z,h*.05,h*.4,h*.05,a,0x4d3421]);
  [[.42,.25],[.62,.2],[.82,.14]].forEach(([y,w],k)=>{leaf.push([x,h*y,z,h*w,h*.36,h*w,a+k,col]);if(th.snow)cap.push([x,h*(y+.115),z,h*w*.45,h*.13,h*w*.45,a+k,0xf2f6fb])})};
 // windows on a vertical face, plus a roof edge
 const windows=(x,z,w,d,y0,h)=>{const ax=w>d,len=ax?w:d,n=Math.floor((len-1)/3.2);if(n<1||h<3)return;
  for(let f=0;f+3<=h+.6;f+=3.2)for(let k=0;k<n;k++){const u=(k-(n-1)/2)*3.2;for(const s of[-1,1]){const px=ax?x+u:x+s*(w/2+.02),pz=ax?z+s*(d/2+.02):z+u,ry=ax?(s>0?0:Math.PI):s*Math.PI/2,y=y0+f+1.8;
    frame.push([px,y,pz,1.5,1.35,1,ry,0x3b3f45]);glass.push([ax?px:px+s*.01,y,ax?pz+s*.01:pz,1.3,1.15,1,ry,r()<.12?0xffd27a:0x52718c])}}};
 const nB=4;
 const cooling=(x,z)=>{const add=(geo,y,o)=>{const m=new T.Mesh(geo,new T.MeshStandardMaterial(Object.assign({roughness:.92,metalness:0},o)));m.position.set(x,y,z);m.raycast=()=>{};m.receiveShadow=true;mg.add(m)};
  add(new T.LatheGeometry([[8,0],[6.6,8],[5.6,17],[5.9,22],[6.6,26]].map(p=>new T.Vector2(p[0],p[1])),28),0,{color:0xb9bbc0,map:wTex('concrete'),side:T.DoubleSide});
  for(const[y,rad]of[[24.5,6.4],[22.5,6.05]])add(new T.CylinderGeometry(rad+.08,rad,.7,28,1,true),y,{color:0xa4483a,side:T.DoubleSide})};
 walls.forEach((m,k)=>{const s=solids[k];if(!s||k>=nB+M.w.length)return;const{x,z,w,d,y0}=s,h=s.top-y0,cc=M.w[k-nB]&&M.w[k-nB][6];
  if(M.br){
   if(cc===0x8c8f98){m.visible=false;return}
   if(cc===0x8c8f97){m.visible=false;cooling(x,z);return}
   if(cc===0x6d7564){m.visible=false;tent.push([x,1.15,z,w*.74,2.3,d*.74,Math.PI/4,0x6d7564]);if(th.snow)cap.push([x,1.95,z,w*.27,.75,d*.27,Math.PI/4,0xf2f6fb]);return}
   if(cc===0x4a3626){bar.push([x,h-.4,z,1.8,.14,.14,0,0x4a3626],[x,h-1,z,1.3,.12,.12,0,0x4a3626]);return}
   if([0xb8862b,0x8a3b32,0x2f5d7c,0x3f6b4f].includes(cc)){m.material=stdMat(cc,wTex('siding'));if(th.snow)bar.push([x,s.top+.05,z,w,.1,d,0,0xf0f4fa]);return}
   if(cc===0x2f6b34){m.visible=false;pine(x,z,8+r()*4);return}
   if(cc===0x5a3d22){m.visible=false;return}
   if(cc===0x77736c){m.visible=false;rock.push([x,h*.4,z,w*.6,h*.7,d*.6,r()*6,0x7b7872]);if(th.snow)cap.push([x,h*.93,z,w*.35,h*.2,d*.35,0,0xf2f6fb]);return}
   if(h>=3&&Math.max(w,d)>=5)windows(x,z,w,d,y0,h)}
  else{const crate=Math.max(w,d)<Math.min(w,d)*2.6&&h>1.5;
   if(!crate){const kind=th.wall[(k<nB?0:k)%th.wall.length],base=k<nB?M.ow:(cc||M.wc);
    m.material=stdMat(base,kind=='brick'?rTex('brick'):wTex(kind))}
   if(k<nB)windows(x,z,w,d,0,6)}
  if(h>=1&&Math.max(w,d)>=2&&!(M.br&&h<1.3)){roof.push([x,s.top+.04,z,w+.18,.1,d+.18,0,th.snow?0xf0f4fa:0x55504a])}});
 // forest and houses outside the boundary walls (nobody can walk there)
 const edge=(off,fn,step)=>{for(let u=-R-off;u<=R+off;u+=step){const j=()=>(r()-.5)*step*.6;fn(u+j(),-R-off+j(),0);fn(u+j(),R+off+j(),Math.PI);fn(-R-off+j(),u+j(),Math.PI/2);fn(R+off+j(),u+j(),-Math.PI/2)}};
 edge(6,(x,z)=>pine(x,z,10+r()*6),M.br?18:7);
 edge(M.br?18:15,(x,z,a)=>{if(r()<(M.br?.8:.45)){pine(x,z,13+r()*7);return}
  const w=6+r()*5,h=7+r()*6,col=pick([0x9a8a74,0x8d5b45,0x7f8b93,0xb3a58c]),ry=a,side=a==0||a==Math.PI;
  roof.push([x,h/2,z,side?w:5,h,side?5:w,0,col]);roof.push([x,h+.2,z,(side?w:5)+.6,.4,(side?5:w)+.6,0,th.snow?0xf0f4fa:0x4a3a30]);windows(x,z,side?w:5,side?5:w,0,h)},M.br?20:10);
 const cube=new T.BoxGeometry(1,1,1),cone=new T.ConeGeometry(1,1,8);
 inst(new T.CylinderGeometry(.7,1,1,6),trunk);inst(cone,leaf,{flatShading:true});inst(cone,cap);
 inst(cube,roof);inst(cube,bar);inst(new T.ConeGeometry(1,1,4),tent,{flatShading:true});inst(new T.DodecahedronGeometry(1,0),rock,{flatShading:true});
 inst(new T.PlaneGeometry(1,1),frame);inst(new T.PlaneGeometry(1,1),glass,{roughness:.15,metalness:.55,envMap:GENV})}

function mkChute(){
 const g=new T.Group(),N=14,S=7,D=2.4,pos={top:[],under:[],rib:[]},lines=[];
 const P=(u,v,t)=>{const a=(u-.5)*2;return[a*S/2,4.9-1.5*a*a+Math.sin(v*Math.PI)*.45+t,(v-.5)*D*(1-.25*a*a)]};
 const quad=(k,a,b,c,d)=>pos[k].push(...a,...b,...c,...a,...c,...d);
 for(let i=0;i<N;i++)for(let j=0;j<6;j++){const u0=i/N,u1=(i+1)/N,um=(u0+u1)/2,v0=j/6,v1=(j+1)/6,puff=v=>.14*Math.sin(v*Math.PI)+.05;
  for(const[a,b]of[[u0,um],[um,u1]]){const ta=v=>a==um?puff(v):0,tb=v=>b==um?puff(v):0;quad('top',P(a,v0,.2+ta(v0)),P(b,v0,.2+tb(v0)),P(b,v1,.2+tb(v1)),P(a,v1,.2+ta(v1)))}
  quad('under',P(u0,v0,0),P(u1,v0,0),P(u1,v1,0),P(u0,v1,0));
  if(!j){quad('rib',P(u0,0,0),P(um,0,0),P(um,0,.38),P(u0,0,.2));quad('rib',P(um,0,0),P(u1,0,0),P(u1,0,.2),P(um,0,.38))}}
 for(let i=0;i<=N;i++)for(const v of[0,.5,1]){const u=i/N;lines.push(...P(u,v,0),u<.5?-.22:u>.5?.22:0,1.5,0)}
 const geo=a=>{const b=new T.BufferGeometry();b.setAttribute('position',new T.Float32BufferAttribute(a,3));b.computeVertexNormals();return b};
 for(const[k,c]of[['top',0x3d5574],['under',0x1b222e],['rib',0xc7d2df]]){const m=new T.Mesh(geo(pos[k]),new T.MeshLambertMaterial({color:c,side:T.DoubleSide,emissive:c,emissiveIntensity:.15}));m.raycast=()=>{};g.add(m)}
 const l=new T.LineSegments(geo(lines),new T.LineBasicMaterial({color:0x15181d}));l.raycast=()=>{};g.add(l);return g}
function loadMap(i){
 [mg,bg].forEach(g=>g&&scene.remove(g));mg=new T.Group();bg=new T.Group();scene.add(mg,bg);solids=[];walls=[];floors=[];
 const M=MAPS[i],R=M.R||30,WMC={},wmat=c=>WMC[c]||(WMC[c]=stdMat(c,TEX_W));scene.background=new T.Color(M.sky);setSky(M.sky);scene.fog=new T.Fog(M.sky,M.R?45:20,M.R?150:75);cam.far=M.R?190:100;cam.updateProjectionMatrix();
 const real=!M.br,gk=GKIND[i]||'dirt',gt=(real?rTex(gk,M.fl):TEX_G).clone();gt.needsUpdate=true;gt.repeat.set(real?R/3:R/2,real?R/3:R/2);let gg=new T.PlaneGeometry(2*R,2*R);if(M.tn){const sq=(P,x0,y0,x1,y1)=>{P.moveTo(x0,y0);P.lineTo(x1,y0);P.lineTo(x1,y1);P.lineTo(x0,y1);return P},sh=sq(new T.Shape(),-R,-R,R,R);M.tn.forEach(t=>sh.holes.push(sq(new T.Path(),t-UW/2,-UL,t+UW/2,UL)));gg=new T.ShapeGeometry(sh);gt.repeat.set(1/6,1/6)}const fl=new T.Mesh(gg,stdMat(real?0xffffff:M.fl,gt));if(real)groundBits(M,R,gk);fl.rotation.x=-Math.PI/2;fl.receiveShadow=true;mg.add(fl);
 [[0,-R,2*R+2,2,6],[0,R,2*R+2,2,6],[-R,0,2,2*R+2,6],[R,0,2,2*R+2,6],...M.w].forEach(([x,z,w,d,h,y0,cc],k)=>{
  y0=y0||0;const crate=Math.max(w,d)<Math.min(w,d)*2.6&&h>1.5,m=new T.Mesh(bgeo(w,h,d),real?stdMat(k<4?M.ow:(cc||M.wc),rTex(crate?'wood':'brick')):wmat(k<4?M.ow:(cc||M.wc)));
  m.position.set(x,y0+h/2,z);m.castShadow=m.receiveShadow=true;mg.add(m);walls.push(m);solids.push({x,z,w,d,y0,top:y0+h})});
 (M.f||[]).forEach(f=>{ // second-floor slab / ramp
  const mt=stdMat(M.fc||0x777777,TEX_W);let m;
  if(f.k=='s'){m=new T.Mesh(bgeo(f.w,.4,f.d),mt);m.position.set(f.x,f.top-.2,f.z)}
  else{const dr=f.dir,hz=dr[1]=='x',L=hz?f.w:f.d,sl=Math.atan2(f.h,L),len=Math.hypot(L,f.h);
   m=new T.Mesh(bgeo(hz?len:f.w,.3,hz?f.d:len),mt);m.position.set(f.x,(f.b||0)+f.h/2-.15,f.z);
   if(hz)m.rotation.z=dr[0]=='+'?sl:-sl;else m.rotation.x=dr[0]=='+'?-sl:sl}
  m.castShadow=m.receiveShadow=true;mg.add(m);walls.push(m);floors.push(f)});
 if(M.tn){const box=(x,y,z,w,h,d,mt,solid)=>{const m=new T.Mesh(bgeo(w,h,d),mt);m.position.set(x,y,z);m.receiveShadow=true;mg.add(m);walls.push(m);if(solid)solids.push({x,z,w,d,y0:y-h/2,top:y+h/2})},
   br=stdMat(0x9a9186,rTex('brick')),fm=stdMat(0xffffff,rTex('dirt',0x8a6f4c)),top=stdMat(0xffffff,rTex(GKIND[i]||'dirt',M.fl)),mid=2*(UL-UR);
  M.tn.forEach(t=>{box(t,-.16,0,UW,.3,mid,top);box(t,-UD-.15,0,UW,.3,mid,fm);
   for(const e of[1,-1]){const r=new T.Mesh(bgeo(UW,.3,Math.hypot(UR,UD)),fm);r.position.set(t,-UD/2-.15,e*(UL-UR/2));r.rotation.x=e*Math.atan2(UD,UR);mg.add(r);walls.push(r)}
   for(const a of[1,-1]){const x=t+a*(UW/2+.25);box(x,-(UD+.3)/2-.01,0,.5,UD-.3,mid,br,1);for(const e of[1,-1])box(x,(1-UD)/2,e*(UL-UR/2),.5,UD+1,UR,br,1)}})}
 (M.zip||[]).forEach(z=>{mg.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(z.ax,z.ay+.8,z.az),new T.Vector3(z.bx,z.by+.8,z.bz)]),new T.LineBasicMaterial({color:0xffee55})));
  [[z.ax,z.ay,z.az],[z.bx,z.by,z.bz]].forEach(p=>{const m=new T.Mesh(new T.BoxGeometry(.4,1.4,.4),wmat(0x444444));m.position.set(p[0],p[1]+.7,p[2]);mg.add(m)})});
 buildWG();
 dressMap(M,i);
}
// wall grid (40 m cells) so bullets / line of sight only test walls near them (big BR map = thousands of walls)
let WG=null;const WGC=40,WGK=(i,j)=>(i+200)*1000+(j+200);
function buildWG(){WG=new Map();const b=new T.Box3();for(const m of walls){m.updateMatrixWorld(true);b.setFromObject(m);
 for(let i=Math.floor(b.min.x/WGC);i<=Math.floor(b.max.x/WGC);i++)for(let j=Math.floor(b.min.z/WGC);j<=Math.floor(b.max.z/WGC);j++){const k=WGK(i,j);let a=WG.get(k);if(!a)WG.set(k,a=[]);a.push(m)}}}
function WN(ax,az,bx,bz){if(!WG||walls.length<1500)return walls;const i0=Math.floor((Math.min(ax,bx)-1)/WGC),i1=Math.floor((Math.max(ax,bx)+1)/WGC),j0=Math.floor((Math.min(az,bz)-1)/WGC),j1=Math.floor((Math.max(az,bz)+1)/WGC);
 if((i1-i0+1)*(j1-j0+1)>49)return walls;if(i0==i1&&j0==j1)return WG.get(WGK(i0,j0))||[];const o=new Set();
 for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const a=WG.get(WGK(i,j));if(a)for(const m of a)o.add(m)}return[...o]}
// gh: floor height (ground/slab/ramp) at x,z for an entity at y. nr=true -> not a ramp (bots)
function inHole(x,z,m){const M=MAPS[map];return !BR&&!!M&&!!M.tn&&Math.abs(z)>UL-UR-m&&Math.abs(z)<UL+m&&M.tn.some(t=>Math.abs(x-t)<UW/2+m)}
function gh(x,z,y,nr){let h=0;const M=!BR&&MAPS[map];if(M&&M.tn&&Math.abs(z)<UL&&M.tn.some(t=>Math.abs(x-t)<UW/2))h=Math.abs(z)>UL-UR?-UD*(UL-Math.abs(z))/UR:((y||0)<-.6?-UD:0);for(const f of floors){if(nr&&f.k=='r')continue;if(Math.abs(x-f.x)>f.w/2||Math.abs(z-f.z)>f.d/2)continue;
  let t=f.top;if(f.k=='r'){const d=f.dir[1]=='x'?(f.dir[0]=='+'?(x-(f.x-f.w/2))/f.w:((f.x+f.w/2)-x)/f.w):(f.dir[0]=='+'?(z-(f.z-f.d/2))/f.d:((f.z+f.d/2)-z)/f.d);t=(f.b||0)+f.h*Math.max(0,Math.min(1,d))}
  if(t<=y+.65&&t>h)h=t}return h}
function col(p,r){const py=p.y||0;for(const s of solids){if(py>=s.top-.5||py+1.8<=s.y0)continue;const cx=Math.max(s.x-s.w/2,Math.min(p.x,s.x+s.w/2)),cz=Math.max(s.z-s.d/2,Math.min(p.z,s.z+s.d/2));
 const dx=p.x-cx,dz=p.z-cz,d=Math.hypot(dx,dz);if(d<r){if(d<1e-4)p.x+=r;else{p.x+=dx/d*(r-d);p.z+=dz/d*(r-d)}}}}
const rc=new T.Raycaster();
function los(a,b){const d=new T.Vector3().subVectors(b,a),L=d.length();rc.set(a,d.normalize());rc.far=L;return rc.intersectObjects(WN(a.x,a.z,b.x,b.z)).length==0}

// ---------- game state ----------
// team 0 = 🔵 (host), team 1 = 🔴
let inv={prim:null,armor:false,money:5000},cur=0,buy=false,buyT=0,ph=0,pickTeam=0,pickHero=0,confirmed=false,heroT=0,myHero=0,pv=null,am={},rl=0,flt=0,isHost=true,running=false,peer=null,hostConn=null,conns=[],rp={},rm={},bots=[],me={x:0,z:25,hp:100},myTeam=0,yaw=0,pitch=0,fire=false,fcd=0,flash=0,now=0;
const dmgMe=d=>{if(me.hp>0&&now>=spawnProt){if(cheat&&shield>0){const a=Math.min(shield,d);shield-=a;d-=a}if(d>0)me.hp-=d*(inv.armor===2?.35:inv.armor?.5:1);flash=.5;sfx('hurt')}};
// Round 2+: spawn is random inside the team's base (ground or second floor), and a spot is picked that is
// not visible from the enemy base. zone = [x0,x1,z0,z1,y]. A map can define M.sp = [team0 zones, team1 zones]
function spawnZones(t){const M=MAPS[map];if(M&&M.sp)return M.sp[t];return[t?[-26,26,-28,-19,0]:[-26,26,19,28,0]]}
function spawnOK(x,z,y){
 for(const s of solids)if(y+1.8>s.y0&&y<s.top-.3&&Math.abs(x-s.x)<s.w/2+.8&&Math.abs(z-s.z)<s.d/2+.8)return false;
 if(y<1){for(const f of floors)if(f.k=='r'&&Math.abs(x-f.x)<f.w/2+.8&&Math.abs(z-f.z)<f.d/2+.8)return false}
 else if(gh(x,z,y)<y-.05)return false;
 return true}
function spawnPos(t){
 if(BR)return brPlaced?[me.x,me.z,0]:brSpawn(30);
 const fb=[(Math.random()-.5)*20,t?-25*CK:25*CK,0];if((round<2&&!TK)||!MAPS[map])return fb;
 const Z=spawnZones(t),EZ=spawnZones(1-t),samp=[],rz=z=>[z[0]+Math.random()*(z[1]-z[0]),z[2]+Math.random()*(z[3]-z[2])];
 for(let i=0;i<6;i++){const z=EZ[i%EZ.length],p=rz(z);samp.push(new T.Vector3(p[0],1.4+z[4],p[1]))}
 let best=null,bs=1e9;
 for(let k=0;k<24;k++){const z=Z[Math.floor(Math.random()*Z.length)],p=rz(z),y=z[4];if(!spawnOK(p[0],p[1],y))continue;
  const a=new T.Vector3(p[0],1.5+y,p[1]);let v=0;for(const q of samp)if(los(a,q))v++;
  if(v<bs){bs=v;best=[p[0],p[1],y]}if(v==0)break}
 return best||fb}
// Realistic-proportion humanoid: smooth limbs, face, hair, jacket, cargo pants, boots. Legs swing + knees bend when walking.
const dk=(c,f)=>((((c>>16)&255)*f)<<16)|((((c>>8)&255)*f)<<8)|((c&255)*f);
// ===================== realistic character kit =====================
// fabric / leather / hair textures are painted once on a canvas and shared; every hero is built once as a few merged meshes and then reused by all bots.
const kCl=(c,f)=>{const q=v=>Math.max(0,Math.min(255,Math.round(v*f)));return q(c>>16&255)<<16|q(c>>8&255)<<8|q(c&255)};
const kLum=c=>(c>>16&255)*.3+(c>>8&255)*.59+(c&255)*.11;
const KT={},KM={},KH={},KP={camo:[.92,.5],nylon:[.6,.55],knit:[.97,1],twill:[.9,.7],leather:[.5,.65],rubber:[.82,.45],hair:[.5,.45],skin:[.62,.1]};
function kTex(kind){
 if(KT[kind])return KT[kind];
 const S=128,cv=document.createElement('canvas');cv.width=cv.height=S;const x=cv.getContext('2d');
 let sd=7;for(let i=0;i<kind.length;i++)sd=(sd*31+kind.charCodeAt(i))%2147483646;sd+=1;
 const r=()=>(sd=sd*16807%2147483647)/2147483647;
 const ln=(a,b,c,d,col,w)=>{x.strokeStyle=col;x.lineWidth=w;x.beginPath();x.moveTo(a,b);x.lineTo(c,d);x.stroke()};
 const wr=f=>{for(const ox of[-S,0,S])for(const oy of[-S,0,S])f(ox,oy)};
 x.fillStyle='#efefef';x.fillRect(0,0,S,S);
 const noise=(n,a)=>{for(let i=0;i<n;i++){x.fillStyle='rgba(0,0,0,'+(r()*a)+')';x.fillRect(r()*S|0,r()*S|0,1+(r()*2|0),1)}};
 const folds=(n,w,a)=>{for(let i=0;i<n;i++){const px=r()*S,py=r()*S,l=18+r()*50,an=r()*3.14,cx=px+Math.cos(an)*l,cy=py+Math.sin(an)*l,bx=(px+cx)/2+(r()-.5)*24,by=(py+cy)/2+(r()-.5)*24;
  wr((ox,oy)=>{x.strokeStyle='rgba(0,0,0,'+a+')';x.lineWidth=w;x.beginPath();x.moveTo(px+ox,py+oy);x.quadraticCurveTo(bx+ox,by+oy,cx+ox,cy+oy);x.stroke();
   x.strokeStyle='rgba(255,255,255,'+a*1.4+')';x.lineWidth=w*.7;x.beginPath();x.moveTo(px+ox+2,py+oy+2);x.quadraticCurveTo(bx+ox+2,by+oy+2,cx+ox+2,cy+oy+2);x.stroke()})}};
 if(kind=='nylon'){for(let i=0;i<S;i+=8){const a='rgba(0,0,0,'+(i%32?.06:.13)+')';ln(i,0,i,S,a,1);ln(0,i,S,i,a,1)}noise(500,.07);folds(10,3,.09)}
 else if(kind=='knit'){for(let i=0;i<S;i+=6){ln(i+1,0,i+1,S,'rgba(0,0,0,.17)',2);ln(i+4,0,i+4,S,'rgba(255,255,255,.55)',2)}for(let j=0;j<S;j+=5)for(let i=0;i<S;i+=6)ln(i+2,j,i+3,j+3,'rgba(0,0,0,.05)',1);noise(400,.06);folds(4,3,.05)}
 else if(kind=='twill'){for(let i=-S;i<S;i+=4)ln(i,0,i+S,S,'rgba(0,0,0,.09)',1);noise(700,.08);folds(14,3,.1)}
 else if(kind=='leather'){noise(1500,.1);folds(6,2,.08);for(let i=0;i<14;i++){const a=r()*S,b=r()*S;ln(a,b,a+r()*16-8,b+r()*16-8,'rgba(255,255,255,.18)',1)}}
 else if(kind=='rubber'){noise(1200,.14);for(let i=0;i<S;i+=16)ln(0,i,S,i,'rgba(0,0,0,.06)',2)}
 else if(kind=='hair'){for(let i=0;i<170;i++){const a=r()*S,b=r()*S,l=20+r()*60,dx=r()*6-3,c=r()<.5?'rgba(0,0,0,'+(.1+r()*.22)+')':'rgba(255,255,255,'+(.25+r()*.4)+')',w=.8+r()*1.6;
  for(const oy of[-S,0,S])ln(a,b+oy,a+dx,b+oy+l,c,w)}}
 else if(kind=='camo'){for(let i=0;i<70;i++){x.fillStyle=['rgba(0,0,0,.34)','rgba(70,45,20,.28)','rgba(255,255,255,.55)','rgba(20,40,10,.3)'][i%4];const a=r()*S,b=r()*S,w=6+r()*15,h=4+r()*9,an=r()*3.14;wr((ox,oy)=>{x.beginPath();x.ellipse(a+ox,b+oy,w,h,an,0,6.2832);x.fill()})}noise(900,.09);folds(9,3,.08)}
 else noise(900,.05);
 const t=new T.CanvasTexture(cv);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(8,ren.capabilities.getMaxAnisotropy());return KT[kind]=t}
function kMat(kind,c){const k=kind+'|'+c;if(KM[k])return KM[k];const t=kTex(kind),p=KP[kind],m=new T.MeshStandardMaterial({color:c,map:t,bumpMap:t,bumpScale:p[1],roughness:p[0],metalness:0});m.userData.proj=1;return KM[k]=m}
// painted face (skin shading, eyes, brows, nose, lips) wrapped on the head
function kFace(H){
 const S=256,cv=document.createElement('canvas');cv.width=cv.height=S;const x=cv.getContext('2d'),sk=H.sk,F=!!H.fm,hr=H.hr,lm=kLum(hr);
 const hx=c=>'#'+('000000'+(c>>>0).toString(16)).slice(-6),rg=(c,a)=>'rgba('+(c>>16&255)+','+(c>>8&255)+','+(c&255)+','+a+')';
 let sd=(sk%9973)+11;const r=()=>(sd=sd*16807%2147483647)/2147483647;
 const rad=(cx,cy,rx,ry,col,a0)=>{x.save();x.translate(cx,cy);x.scale(1,ry/rx);const g=x.createRadialGradient(0,0,0,0,0,rx);g.addColorStop(0,rg(col,a0));g.addColorStop(1,rg(col,0));x.fillStyle=g;x.beginPath();x.arc(0,0,rx,0,6.2832);x.fill();x.restore()};
 const sh=kCl(sk,.6);
 x.fillStyle=hx(sk);x.fillRect(0,0,S,S);
 let g=x.createLinearGradient(0,0,S,0);g.addColorStop(0,rg(sh,.6));g.addColorStop(.22,rg(sh,0));g.addColorStop(.78,rg(sh,0));g.addColorStop(1,rg(sh,.6));x.fillStyle=g;x.fillRect(0,0,S,S);
 g=x.createLinearGradient(0,0,0,S);g.addColorStop(.55,rg(sh,0));g.addColorStop(.95,rg(sh,.4));g.addColorStop(1,rg(sh,.55));x.fillStyle=g;x.fillRect(0,0,S,S);
 rad(128,86,50,38,0xffffff,.1);rad(128,150,22,34,0xffffff,.07);
 rad(88,150,26,20,F?0xd86a70:0xc87868,F?.2:.1);rad(168,150,26,20,F?0xd86a70:0xc87868,F?.2:.1);
 const EY=108,ink=lm>150?0x3a2c24:0x15100e,ey=H.ey||0x4a3526;
 [-1,1].forEach(s=>{const cx=128+s*48;
  rad(cx,EY,30,16,kCl(sk,.45),.26);
  x.save();x.beginPath();x.moveTo(cx-17,EY+1);x.quadraticCurveTo(cx,EY-12,cx+17,EY+1);x.quadraticCurveTo(cx,EY+8,cx-17,EY+1);x.closePath();x.fillStyle='#ece6df';x.fill();x.clip();
  x.fillStyle=hx(kCl(ey,.55));x.beginPath();x.arc(cx,EY-.5,7.4,0,6.2832);x.fill();
  const ig=x.createRadialGradient(cx,EY-.5,1,cx,EY-.5,6.8);ig.addColorStop(0,hx(kCl(ey,1.35)));ig.addColorStop(1,hx(ey));x.fillStyle=ig;x.beginPath();x.arc(cx,EY-.5,6.4,0,6.2832);x.fill();
  x.fillStyle='#050505';x.beginPath();x.arc(cx,EY-.5,2.8,0,6.2832);x.fill();
  x.fillStyle='rgba(255,255,255,.85)';x.beginPath();x.arc(cx-2.2,EY-2.6,1.5,0,6.2832);x.fill();
  const lg=x.createLinearGradient(0,EY-9,0,EY-1);lg.addColorStop(0,'rgba(0,0,0,.35)');lg.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=lg;x.fillRect(cx-20,EY-12,40,12);
  x.restore();
  x.strokeStyle=hx(ink);x.lineWidth=F?3:2.4;x.beginPath();x.moveTo(cx-18,EY+1.5);x.quadraticCurveTo(cx,EY-12.5,cx+18,EY+1.5);x.stroke();
  if(F){x.lineWidth=2;x.beginPath();x.moveTo(cx+s*17,EY+1);x.lineTo(cx+s*22,EY-3);x.stroke()}
  x.strokeStyle=rg(kCl(sk,.5),.5);x.lineWidth=1.2;x.beginPath();x.moveTo(cx-15,EY+3);x.quadraticCurveTo(cx,EY+9,cx+15,EY+3);x.stroke();
  x.strokeStyle=rg(kCl(sk,.4),.5);x.lineWidth=1.5;x.beginPath();x.moveTo(cx-17,EY-3);x.quadraticCurveTo(cx,EY-16,cx+17,EY-3);x.stroke();
  const bw=H.bw!=null?H.bw:(lm>205?0x9b917c:lm>150?0x6e5d44:H.hs=='spiky'?0x25344d:kCl(hr,.95)),ta=F?77:80,th=F?3.4:6;
  x.fillStyle=rg(bw,.92);x.beginPath();x.moveTo(cx-s*20,86);x.quadraticCurveTo(cx,ta,cx+s*23,87);x.lineTo(cx+s*23,87+th*.7);x.quadraticCurveTo(cx,ta+th*1.4,cx-s*20,86+th);x.closePath();x.fill()});
 // nose
 g=x.createLinearGradient(111,0,145,0);g.addColorStop(0,rg(sh,0));g.addColorStop(.15,rg(sh,.22));g.addColorStop(.35,rg(sh,0));g.addColorStop(.65,rg(sh,0));g.addColorStop(.85,rg(sh,.22));g.addColorStop(1,rg(sh,0));x.fillStyle=g;x.fillRect(111,EY,34,40);
 rad(128,143,9,9,0xffffff,.22);rad(128,153,14,6,kCl(sk,.45),.24);
 x.fillStyle='rgba(40,20,20,.55)';[-7,7].forEach(d=>{x.beginPath();x.ellipse(128+d,150,3.2,2,0,0,6.2832);x.fill()});
 // mouth
 const MY=181,lip=H.lip!=null?H.lip:kCl(((sk>>16&255)*.75+170*.25)<<16|((sk>>8&255)*.62+90*.38)<<8|((sk&255)*.62+85*.38),1);
 x.fillStyle=hx(kCl(lip,.85));x.beginPath();x.moveTo(100,MY);x.quadraticCurveTo(114,MY-9,128,MY-4);x.quadraticCurveTo(142,MY-9,156,MY);x.quadraticCurveTo(128,MY+2,100,MY);x.fill();
 x.fillStyle=hx(kCl(lip,1.1));x.beginPath();x.moveTo(102,MY+.5);x.quadraticCurveTo(128,MY+15,154,MY+.5);x.quadraticCurveTo(128,MY+1,102,MY+.5);x.fill();
 x.fillStyle='rgba(255,255,255,.22)';x.beginPath();x.ellipse(128,MY+7,9,2.2,0,0,6.2832);x.fill();
 x.strokeStyle='rgba(50,20,20,.8)';x.lineWidth=1.8;x.beginPath();x.moveTo(100,MY);x.quadraticCurveTo(128,MY+3,156,MY);x.stroke();
 rad(128,MY+28,26,12,kCl(sk,.5),.12);
 if(H.sb!=null){for(let i=0;i<520;i++){const a=r()*6.2832,rr=Math.sqrt(r()),px=128+Math.cos(a)*rr*44,py=MY+12+Math.sin(a)*rr*34;if(Math.abs(py-MY)<7&&Math.abs(px-128)<30)continue;x.fillStyle=rg(H.sb,.28);x.fillRect(px,py,1.4,1.4)}}
 const t=new T.CanvasTexture(cv);t.anisotropy=Math.min(8,ren.capabilities.getMaxAnisotropy());
 return new T.MeshStandardMaterial({map:t,roughness:.58,metalness:0,emissive:sk,emissiveIntensity:.05})}
// head: egg shape with a tapered jaw; the face texture is projected from the front, everything behind is plain skin
const KHG=(()=>{const g=new T.SphereGeometry(1,22,16),p=g.attributes.position,u=g.attributes.uv;
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=y<0?1-.3*Math.pow(-y,1.35):1+.02*y;
  p.setXYZ(i,x*f,y,z*f);u.setXY(i,z<0?(x<0?.012:.988):.5+.5*x,.5+.5*y)}
 p.needsUpdate=true;return g})();
// builds all parts of one hero (positions in model space) and merges them per slot + material
let kLast=null;const KAr={};
function kBuild(H,ng){
 const V=new T.Vector3(),NV=new T.Vector3(),Q=new T.Quaternion(),E=new T.Euler(),M=new T.Matrix4(),SC=new T.Vector3(),NM=new T.Matrix3(),UP=new T.Vector3(0,1,0);
 const OR={g:[0,0,0],hl:[-.13,.9,0],hr:[.13,.9,0],kl:[-.13,.45,0],kr:[.13,.45,0]},BK={};
 let slot='g',hd=0;
 const add=(geo,mt,x,y,z,o)=>{o=o||{};
  if(o.q)Q.copy(o.q);else{E.set(o.rx||0,o.ry||0,o.rz||0);Q.setFromEuler(E)}
  V.set(x,y,z);SC.set(o.sx||1,o.sy||1,o.sz||1);M.compose(V,Q,SC);NM.getNormalMatrix(M);
  const key=slot+'|'+hd+'|'+mt.uuid,b=BK[key]||(BK[key]={slot,hd,mt,pos:[],nor:[],uv:[],idx:[],n:0}),P=geo.attributes.position,N=geo.attributes.normal,U=geo.attributes.uv,og=OR[slot],pj=mt.userData&&mt.userData.proj;
  for(let i=0;i<P.count;i++){
   V.set(P.getX(i),P.getY(i),P.getZ(i)).applyMatrix4(M);NV.set(N.getX(i),N.getY(i),N.getZ(i)).applyMatrix3(NM).normalize();
   if(pj){const ax=Math.abs(NV.x),ay=Math.abs(NV.y),az=Math.abs(NV.z);if(ay>=ax&&ay>=az)b.uv.push(V.x*5,V.z*5);else if(ax>=az)b.uv.push(V.z*5,V.y*5);else b.uv.push(V.x*5,V.y*5)}
   else b.uv.push(U.getX(i),U.getY(i));
   b.pos.push(V.x-og[0],V.y-og[1],V.z-og[2]);b.nor.push(NV.x,NV.y,NV.z)}
  for(let i=0;i<geo.index.count;i++)b.idx.push(geo.index.getX(i)+b.n);
  b.n+=P.count};
 const box=(w,h,d,x,y,z,mt,o)=>add(new T.BoxGeometry(w,h,d),mt,x,y,z,o);
 const cyl=(rt,rb,h,x,y,z,mt,o)=>{o=o||{};add(new T.CylinderGeometry(rt,rb,h,o.sg||12,1,!!o.open,o.t0||0,o.tl||6.2832),mt,x,y,z,o)};
 const sph=(r,x,y,z,mt,o)=>add(new T.SphereGeometry(r,(o&&o.sw)||12,(o&&o.sh)||9),mt,x,y,z,o);
 const tor=(R,r,x,y,z,mt,o)=>add(new T.TorusGeometry(R,r,6,(o&&o.sg)||16),mt,x,y,z,o);
 const limb=(p,q,r1,r2,mt)=>{const d=new T.Vector3(q[0]-p[0],q[1]-p[1],q[2]-p[2]),L=d.length();d.normalize();add(new T.CylinderGeometry(r2,r1,L,10),mt,(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2,{q:new T.Quaternion().setFromUnitVectors(UP,d)})};
 const lp=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t];
 const F=!!H.fm,XS=F?1.02:1.12,ZS=.72,SX=F?.25:.27,jt=H.jt||'field';
 // materials
 const jn=H.op==1?'camo':jt=='hoodie'?'twill':'nylon',jm=kMat(jn,H.jc),jm2=kMat(jn,kCl(H.jc,.88)),jd=kMat('knit',kCl(H.jc,.78)),pm=kMat(H.op==1?'camo':'twill',H.pc),pd=kMat('nylon',kCl(H.pc,.78)),
  bm=kMat('leather',H.bc),soleC=kLum(H.bc)>150?kCl(H.bc,.62):0x2c2c2f,so=kMat('rubber',soleC),lace=kMat('twill',kCl(H.bc,.8)),
  skm=kMat('skin',H.sk),im=kMat('knit',H.it),blk=kMat('rubber',0x17171a),mtl=gm(0xd2d2d6,1,.28,1),pad=kMat('rubber',0x26262b),
  gbk=gm(0x1c1c1f,.7,.4,.7),gb2=gm(0x111113,.6,.5,.5),hc=kMat(jn,H.hc||H.jc),glv=kMat('leather',0x151517);
 // ---------- legs ----------
 [-1,1].forEach(s=>{const hs=s<0?'hl':'hr',ks=s<0?'kl':'kr',X=s*.13;
  slot=hs;hd=0;
  cyl(.108,.088,.46,X,.675,0,pm,{sz:.94});
  box(.05,.15,.125,X+s*.098,.66,.02,pm);box(.056,.04,.13,X+s*.098,.735,.02,pd);sph(.011,X+s*.126,.735,.02,mtl);   // cargo pocket
  if(H.ts)cyl(.1,.1,.035,X,.58,0,blk,{sz:.96});
  if(H.hl&&s>0){box(.03,.19,.075,X+s*.112,.58,.03,blk);box(.04,.03,.09,X+s*.11,.49,.03,blk)}
  slot=ks;
  sph(.09,X,.45,0,pm,{sz:.95});
  cyl(.088,.082,.26,X,.325,0,pm,{sz:.95});tor(.08,.021,X,.205,0,pm,{rx:1.5708});
  if(H.kp)sph(.075,X,.43,.075,pad,{sy:1.1,sz:.5});
  cyl(.076,.082,.14,X,.17,.005,bm);tor(.073,.017,X,.245,.003,bm,{rx:1.5708});          // boot shaft + padded collar
  box(.145,.085,.17,X,.1,.085,bm);sph(.072,X,.075,.165,bm,{sy:.62,sz:1.05});          // vamp + rounded toe
  box(.16,.042,.34,X,.024,.07,so);box(.15,.05,.06,X,.03,-.085,so);                    // sole + heel
  [.2,.17,.14].forEach(y=>box(.11,.012,.012,X,y,.087,lace))});
 // ---------- hips, belt, holster ----------
 slot='g';hd=0;
 cyl(.2,.195,.2,0,.93,0,pm,{sz:.64,sg:14});
 cyl(H.bt?.208:.205,H.bt?.208:.205,H.bt?.06:.04,0,1,0,blk,{sz:.665,sg:14});box(.05,.032,.012,0,1,.139,mtl);
 if(H.bt){box(.07,.1,.055,-.215,.93,.04,blk);box(.06,.1,.05,.215,.92,-.03,blk)}
 box(.065,.17,.115,.235,.86,.01,gbk);box(.04,.05,.14,.235,.97,.01,gb2);box(.035,.2,.05,-.235,.84,-.02,gb2);box(.04,.09,.045,-.235,.97,-.02,kMat('leather',0x6b4a2a));   // holstered pistol + sheathed knife
 // ---------- jacket ----------
 const jh=jt=='crop'?.5:.64,jy=jt=='crop'?1.32:1.25;
 const tsf=(x,y)=>{const rr=.2+.015*Math.max(0,Math.min(1,(y-(jy-jh/2))/jh)),a=rr*XS,b=rr*ZS,t=Math.asin(Math.max(-.97,Math.min(.97,x/a)));return[b*Math.cos(t),Math.atan2(Math.sin(t)/a,Math.cos(t)/b)]};
 const pk=(x,y,w,h,d,mt)=>{const q=tsf(x,y);box(w,h,d,x,y,q[0]+d/2-.004,mt,{ry:q[1]})};
 cyl(.215,.2,jh,0,jy,0,jm,{sx:XS,sz:ZS,sg:18});
 if(jt!='field')cyl(.204,.208,.08,0,jy-jh/2+.035,0,jd,{sx:XS,sz:ZS*1.02,sg:18});else cyl(.2,.212,.1,0,jy-jh/2+.04,0,jm2,{sx:XS,sz:ZS,sg:18});
 const ia=jt=='hoodie'?.45:.62;
 cyl(.221,.207,jh-.04,0,jy,0,im,{sx:XS,sz:ZS,open:1,t0:-ia,tl:2*ia,sg:10});                // inner top showing at the front
 cyl(.224,.21,jh-.04,0,jy,0,jd,{sx:XS,sz:ZS,open:1,t0:-ia-.08,tl:.1,sg:2});cyl(.224,.21,jh-.04,0,jy,0,jd,{sx:XS,sz:ZS,open:1,t0:ia-.02,tl:.1,sg:2});
 [-1,1].forEach(s=>{
  if(jt=='field'){pk(s*.15,1.08,.11,.13,.045,jm2);pk(s*.15,1.15,.115,.04,.052,jd);sph(.01,s*.15,1.15,.2,mtl);pk(s*.13,1.38,.08,.085,.035,jm2);pk(s*.13,1.425,.085,.03,.042,jd);box(.1,.015,.06,s*.2,1.57,0,jd,{rz:-s*.25})}
  else if(jt=='zip'){pk(s*.14,1.32,.07,.012,.014,mtl);pk(s*.15,1.1,.09,.012,.014,mtl)}
  else if(jt=='bomber'){pk(s*.14,1.36,.05,.022,.01,kMat('twill',0xdadada))}
  else if(jt=='crop'){pk(s*.14,1.34,.07,.014,.016,mtl)}});
 if(jt=='hoodie'){[-1,0,1].forEach(i=>{const q=tsf(i*.12,1.06);box(.12,.12,.045,i*.12,1.06,q[0]+.018,jm2,{ry:q[1]})});[-1,1].forEach(s=>cyl(.005,.005,.17,s*.03,1.47,.158,kMat('twill',0xe8e8e8)))}
 // neck, collar / hood
 slot='g';hd=0;
 cyl(.05,.056,.12,0,1.6,0,skm);
 if(H.tn!=null)cyl(.058,.066,.1,0,1.585,0,kMat('knit',H.tn));
 if(jt=='bomber')tor(.07,.03,0,1.592,0,jd,{rx:1.5708});
 tor(.1,.034,0,1.572,0,hc,{rx:1.5708,sz:.85});sph(.11,0,1.56,-.1,hc,{sx:1.15,sy:.55,sz:.75});            // hood resting on the shoulders
 if(H.sc!=null){const scm=kMat('knit',H.sc);if(H.fm&&H.hs=='lob'){tor(.086,.04,0,1.555,.01,scm,{rx:1.5708,sz:.9});tor(.08,.036,0,1.6,0,scm,{rx:1.5708,sz:.9})}else{cyl(.07,.082,.1,0,1.585,0,scm,{sz:.95});tor(.07,.017,0,1.635,0,scm,{rx:1.5708})}}
 if(H.ch){add(new T.TorusGeometry(.075,.0045,5,14,Math.PI),mtl,0,1.545,.168,{rz:Math.PI,rx:-.25});add(new T.TorusGeometry(.1,.0045,5,14,Math.PI),mtl,0,1.56,.162,{rz:Math.PI,rx:-.25});box(.02,.03,.008,0,1.445,.165,mtl)}
 // shoulders + arms holding a rifle
 const cuffM=jt=='field'?jd:jd,hand=H.gl?glv:skm;
 [-1,1].forEach(s=>{sph(.085,s*SX,1.5,0,jm,{sy:.95})});
 const arm=(a,b,c,hp)=>{limb(a,b,.074,.064,jm);sph(.066,b[0],b[1],b[2],jm);limb(b,c,.064,.052,jm);const w=lp(b,c,.82);limb(w,c,.057,.056,cuffM);sph(.052,hp[0],hp[1],hp[2],hand,{sy:.85,sz:1.25})};
 if(ng)kLast={jm,cuff:cuffM,hand,SX};else{
 arm([SX,1.48,0],[.3,1.2,.12],[.1,1.17,.3],[.1,1.17,.3]);
 arm([-SX,1.48,0],[-.08,1.2,.22],[.1,1.2,.52],[.1,1.2,.52]);
 box(.06,.095,.3,.1,1.24,.39,gbk);box(.056,.064,.26,.1,1.248,.66,gb2);[.59,.66,.73].forEach(z=>box(.064,.02,.025,.1,1.248,z,gbk));
  cyl(.014,.014,.1,.1,1.255,.83,gb2,{rx:1.5708});cyl(.028,.028,.17,.1,1.255,.96,gbk,{rx:1.5708});          // barrel + suppressor
  box(.045,.06,.14,.1,1.235,.18,gb2);box(.05,.125,.05,.1,1.215,.1,gbk);                                  // stock
  box(.038,.09,.066,.1,1.155,.45,gb2,{rx:-.18});box(.036,.07,.064,.1,1.09,.468,gb2,{rx:-.38});            // curved magazine
  box(.034,.09,.045,.1,1.165,.31,gbk,{rx:.3});box(.045,.02,.2,.1,1.297,.42,gb2);                          // grip + rail
  box(.052,.05,.07,.1,1.333,.41,gbk);box(.036,.03,.006,.1,1.338,.448,gm(0xff6a30,.4,.15,1.4))}           // red-dot sight   // rifle (menu/lobby soldiers get real articulated arms + gun instead)
 // ---------- head ----------
 hd=1;
 add(KHG,kFace(H),0,1.72,0,{sx:.115,sy:.136,sz:.117});
 [-1,1].forEach(s=>sph(.02,s*.116,1.72,-.005,skm,{sx:.5,sy:1.25,sz:.8,sw:8,sh:6}));
 sph(.012,0,1.703,.114,skm,{sx:.8,sy:1.15,sz:1,sw:8,sh:6});[-1,1].forEach(s=>sph(.007,s*.011,1.694,.111,skm,{sw:6,sh:5}));
 if(H.sg=='sun'){const lens=gm(0x0a0a0c,.85,.12,1.3),fr=gm(0x151517,.3,.5,.5);
  [-1,1].forEach(s=>{box(.05,.034,.01,s*.037,1.742,.119,lens,{ry:-s*.12});box(.007,.009,.124,s*.095,1.745,.06,fr,{ry:-s*.39})});
  box(.02,.008,.01,0,1.75,.123,fr);box(.12,.007,.01,0,1.762,.12,fr)}
 else if(H.sg=='gls'){const lens=new T.MeshStandardMaterial({color:0xcfe0ff,transparent:true,opacity:.25,roughness:.05,metalness:.2}),fr=gm(0xc8c8cc,.9,.3,.8);
  [-1,1].forEach(s=>{box(.058,.036,.004,s*.037,1.742,.12,lens,{ry:-s*.12});box(.06,.003,.006,s*.037,1.76,.121,fr,{ry:-s*.12});box(.06,.003,.006,s*.037,1.724,.121,fr,{ry:-s*.12});box(.003,.036,.006,s*.066,1.742,.117,fr);box(.003,.036,.006,s*.008,1.742,.122,fr);box(.005,.005,.124,s*.095,1.745,.06,fr,{ry:-s*.39})});
  box(.02,.004,.006,0,1.752,.123,fr)}
 // ---------- hair ----------
 const hmM=kMat('hair',H.hr),hs=H.hs,C0=[0,1.724,-.004];
 const cap=(tl,rx,k)=>add(new T.SphereGeometry(1,18,10,0,6.2832,0,tl),hmM,C0[0],C0[1],C0[2],{sx:.124*(k||1),sy:.144*(k||1),sz:.126*(k||1),rx:rx});
 const spots=(n,y0)=>{const a=[];for(let k=0;k<n;k++){const yy=y0+(1-y0)*(k+.5)/n,rd=Math.sqrt(1-yy*yy),an=k*2.39996;a.push([rd*Math.cos(an),yy,rd*Math.sin(an)])}return a};
 const hp=(u,k)=>[C0[0]+.124*u[0]*k,C0[1]+.144*u[1]*k,C0[2]+.126*u[2]*k];
 const spike=(u,len,r,k)=>{const p=hp(u,k||.93),d=new T.Vector3(u[0],u[1],u[2]).normalize();add(new T.CylinderGeometry(0,r,len,5),hmM,p[0]+d.x*(len/2-.012),p[1]+d.y*(len/2-.012),p[2]+d.z*(len/2-.012),{q:new T.Quaternion().setFromUnitVectors(UP,d)})};
 const curl=(u,r)=>{const p=hp(u,.95);sph(r,p[0],p[1],p[2],hmM,{sy:.9,sw:6,sh:5})};
 const burns=()=>[-1,1].forEach(s=>box(.008,.05,.04,s*.106,1.74,.04,hmM));const nape=()=>sph(.115,0,1.69,-.045,hmM,{sx:1,sy:.85,sz:.9});
 if(hs=='quiff'){cap(1.33,-.3);sph(.07,0,1.838,.07,hmM,{sx:1.35,sy:.55,sz:1.25,rx:-.5});spots(9,.45).forEach(u=>spike(u,.035,.02,.97));burns();nape()}
 else if(hs=='spiky2'){cap(1.33,-.28);spots(15,.32).forEach(u=>spike(u,.065,.024));nape()}
 else if(hs=='spiky'){cap(1.33,-.3);spots(16,.28).forEach((u,i)=>spike(u,.085+(i%3)*.012,.03));[-2,-1,0,1,2].forEach(i=>spike([i*.26,.5,.82],.08,.026,1));nape()}
 else if(hs=='curly'){cap(1.3,-.25);spots(22,.3).forEach(u=>curl(u,.042));[-1,1].forEach(s=>{curl([s*.97,.2,.1],.04);curl([s*.95,.1,-.3],.04)});nape()}
 else if(hs=='crop'){cap(1.3,-.2);spots(12,.55).forEach(u=>curl(u,.034));burns();nape()}
 else if(hs=='wavy'){cap(1.33,-.3);[-1,1].forEach(s=>{sph(.04,s*.078,1.812,.088,hmM,{sx:1.05,sy:.75,sz:.85,rz:s*.3});[[1.7,.02,.108],[1.62,.01,.114],[1.54,-.005,.12],[1.46,-.01,.124]].forEach((q,i)=>sph(.05,s*q[2],q[0],q[1],hmM,{sx:.5,sy:1.9,sz:1.0,rz:s*(i%2?.12:-.1)}))});sph(.12,0,1.6,-.075,hmM,{sx:1,sy:1.25,sz:.75})}
 else if(hs=='lob'){cap(1.31,-.3);[-3,-2,-1,0,1,2,3].forEach(i=>sph(.03,i*.028,1.806-Math.abs(i)*.0035,.116-Math.abs(i)*.0095,hmM,{sx:.95,sy:1.65,sz:.55,rz:-i*.05}));[-1,1].forEach(s=>[[1.67,.022],[1.58,0],[1.5,-.01]].forEach((q,i)=>sph(.05,s*(.111+i*.004),q[0],q[1],hmM,{sx:.5,sy:1.75,sz:1.0,rz:s*.06})));sph(.118,0,1.6,-.07,hmM,{sx:1,sy:1.05,sz:.72})}
 else if(hs=='bob'){cap(1.3,-.28);[-3,-2,-1,0,1,2,3].forEach(i=>sph(.03,i*.028+.012,1.808-Math.abs(i)*.003,.115-Math.abs(i)*.0095,hmM,{sx:1,sy:1.55,sz:.55,rz:-.45}));[-1,1].forEach(s=>[[1.68,.02],[1.61,0]].forEach((q,i)=>sph(.05,s*(.112+i*.003),q[0],q[1],hmM,{sx:.5,sy:1.55,sz:1.0})));sph(.118,0,1.65,-.07,hmM,{sx:1,sy:.95,sz:.72})}
 else if(hs=='beanie'){const bn=kMat('knit',H.bn||0x141414);add(new T.SphereGeometry(1,16,10,0,6.2832,0,1.25),bn,0,1.726,-.004,{sx:.132,sy:.15,sz:.134,rx:-.2});tor(.127,.02,0,1.772,-.013,bn,{rx:1.5708-.2,sx:1.03,sg:18})}
  // ---------- soldier gear ----------
  if(H.op){
   const A=H.op==2,white=kMat('rubber',0xe4e2dd),red=kMat('leather',H.ac||0xa81f28),vest=kMat('nylon',A?0x202228:kCl(H.pc,.82)),pouch=kMat('twill',A?0x2a2c33:kCl(H.pc,1.08)),amber=gm(0xd98a1c,.9,.1,1.5),mask=kMat('knit',A?0x17181c:kCl(H.pc,.6));
   const dome=(r,y,z,sx,sy,sz,th0,th,mt,o)=>add(new T.SphereGeometry(r,18,12,0,6.2832,th0,th),mt,0,y,z,Object.assign({sx,sy,sz},o||{}));
   slot='g';hd=0;
   // plate carrier
   cyl(.226,.214,.17,0,1.17,0,vest,{sx:XS,sz:ZS*1.06,sg:18});
   box(.31,.3,.075,0,1.315,.142,A?white:vest);box(.29,.32,.07,0,1.32,-.145,A?white:vest);
   [-1,1].forEach(s=>{box(.07,.035,.34,s*.11,1.515,0,A?red:vest,{rz:-s*.14});box(.06,.1,.09,s*.235,1.17,.03,pouch)});
   [-.092,0,.092].forEach(x=>{box(.078,.125,.05,x,1.195,.195,pouch);box(.08,.028,.056,x,1.262,.197,vest);box(.05,.02,.03,x,1.28,.192,gb2)});
   box(.17,.085,.035,0,1.375,.188,A?red:pouch);box(.06,.035,.008,0,1.385,.209,mtl);
   box(.06,.12,.05,-.14,1.4,-.19,gbk);cyl(.006,.006,.3,-.14,1.6,-.2,gb2,{rz:.12});            // radio + antenna
   box(.22,.26,.075,0,1.27,-.215,pouch);box(.16,.09,.03,0,1.2,-.26,vest);                       // assault pack
   [-1,1].forEach(s=>{if(A){dome(1,1.505,0,.115,.085,.12,0,1.75,red,{rz:-s*.45});}
    else{box(.012,.075,.085,s*(SX+.082),1.4,0,pouch,{rz:s*.12})}});
   // pauldrons sit on the shoulders
   if(A)[-1,1].forEach(s=>{sph(.105,s*(SX+.02),1.5,0,red,{sy:.8});box(.1,.02,.13,s*(SX+.035),1.575,0,white,{rz:-s*.35})});
   // legs: armor plates
   if(A)[-1,1].forEach(s=>{const X=s*.13;slot=s<0?'hl':'hr';box(.13,.24,.045,X,.7,.095,white);box(.11,.07,.05,X,.82,.096,red);
    slot=s<0?'kl':'kr';sph(.078,X,.445,.07,red,{sy:1.1,sz:.6});box(.12,.23,.045,X,.29,.085,white);box(.04,.2,.05,X,.29,.088,red)});
   slot='g';hd=1;
   // face cover + neck
   cyl(.066,.08,.13,0,1.6,.004,mask);
   dome(1,1.72,.002,.121,.142,.125,1.7,1.44,mask);
   // helmet
   const shell=A?kMat('leather',0xe4e2dd):kMat('camo',H.jc);
   dome(1,1.758,-.006,.141,.128,.152,0,1.5,shell);
   tor(.139,.011,0,1.768,-.006,A?red:vest,{rx:1.5708,sz:1.07,sg:22});
   [-1,1].forEach(s=>{box(.016,.03,.14,s*.14,1.79,-.005,gb2);sph(.052,s*.126,1.718,-.006,A?red:gbk,{sx:.55,sy:1.15});box(.008,.11,.012,s*.108,1.665,.03,blk,{rz:s*.3})});
   if(A){box(.045,.04,.25,0,1.872,-.01,red,{rx:-.04});
    box(.2,.064,.035,0,1.738,.112,amber);[-1,1].forEach(s=>box(.035,.06,.07,s*.105,1.738,.084,amber,{ry:s*.75}));
    box(.2,.022,.045,0,1.778,.112,red);box(.11,.062,.05,0,1.652,.11,white);box(.05,.026,.056,0,1.644,.114,red);[-1,1].forEach(s=>box(.04,.075,.075,s*.092,1.662,.07,white,{ry:s*.6}))}
   else{tor(.119,.012,0,1.745,-.004,blk,{rx:1.5708,sz:1.04,sg:22});
    [-1,1].forEach(s=>{box(.078,.05,.022,s*.042,1.737,.115,gb2,{ry:s*.2});box(.064,.036,.012,s*.042,1.737,.126,amber,{ry:s*.2})});box(.016,.016,.02,0,1.74,.125,gb2);
    box(.05,.045,.022,0,1.832,.142,gbk);box(.035,.03,.06,0,1.872,.14,gb2,{rx:-.5});[-1,1].forEach(s=>cyl(.018,.022,.075,s*.028,1.9,.135,gbk,{rx:1.15}))}   // night-vision mount
  }
  // ---------- merge ----------
 return Object.keys(BK).map(k=>{const b=BK[k],g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.nor,3));g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));g.setIndex(b.idx);return{geo:g,mt:b.mt,slot:b.slot,hd:b.hd}})}
function soldier(team,hero,ud,ng){
 const t0=team||0,h0=HERO[t0][hero||0]?(hero||0):0,g=new T.Group(),hit=[],kk=t0+'_'+h0+(ng?'n':''),K=KH[kk]||(KH[kk]=kBuild(HERO[t0][h0],ng)),ka=ng?(KAr[kk]||(KAr[kk]=kLast)):null;
 const leg=sx=>{const hip=new T.Group();hip.position.set(sx*.13,.9,0);g.add(hip);const kn=new T.Group();kn.position.set(0,-.45,0);hip.add(kn);return[hip,kn]};
 const L=leg(-1),R=leg(1),par={g,hl:L[0],kl:L[1],hr:R[0],kr:R[1]};
 K.forEach(e=>{const m=new T.Mesh(e.geo,e.mt);m.castShadow=true;m.userData=e.hd?{...ud,h:1}:ud;par[e.slot].add(m);hit.push(m)});
 // floating name + life + armor (real players/bots only, not the hero preview)
 g.userData.hit=hit;g.userData.ka=ka;g.userData.an={x:0,z:0,init:0,ph:0,a:0,s:0,L,R};applyWalk(g.userData.an);
 if(ud&&(ud.i!=null||ud.pid!=null)){const cv=document.createElement('canvas');cv.width=256;cv.height=80;const tx=new T.CanvasTexture(cv),
  sp=new T.Sprite(new T.SpriteMaterial({map:tx,transparent:true,depthWrite:false}));sp.raycast=()=>{};sp.position.y=2.2;sp.scale.set(1.5,.47,1);g.add(sp);g.userData.pl={s:sp,cv,tx,k:''};
  const eg=new T.BoxGeometry(.8,1.95,.5),ef=new T.Mesh(eg,new T.MeshBasicMaterial({color:0xff2020,transparent:true,opacity:.28,depthTest:false,depthWrite:false})),el=new T.LineSegments(new T.EdgesGeometry(eg),new T.LineBasicMaterial({color:0xff4040,depthTest:false}));
  [ef,el].forEach(o=>{o.position.y=.97;o.renderOrder=999;o.raycast=()=>{};o.visible=false;g.add(o)});g.userData.esp=[ef,el]}
 bg.add(g);return g}
const hm=g=>g.userData.hit||g.children;
// backpack on the character's back: grey Lv1, purple Lv2, red Lv3 (so you can see how big a bag somebody has)
function setPack(g,L){L=BR&&!FFA?(L|0):0;if(!g||g.userData.pkL===L)return;g.userData.pkL=L;const old=g.getObjectByName('pk');if(old)g.remove(old);if(L<1)return;
 const m=(ITC['M'+'bag'+L]||(ITC['M'+'bag'+L]=buildItem('bag'+L))).clone(),w=new T.Group();w.name='pk';m.rotation.y=Math.PI;m.scale.setScalar(.8);m.position.set(0,0,0);w.add(m);w.position.set(0,1.22+L*.015,-.2-L*.03);
 g.add(w)}
// cheat ESP: enemies glow red through walls (names/health bars too)
function espSet(g,en){const E=g.userData.esp,P=g.userData.pl,on=(cheat||cheat2||cheat3)&&en;if(E)E.forEach(o=>o.visible=on);if(P){P.s.material.depthTest=!on;P.s.renderOrder=on?1000:0}}
// walking: speed is estimated from position changes (smoothed) -> stride phase + amplitude
function applyWalk(P){const sw=Math.sin(P.ph),cw=Math.cos(P.ph),A=P.a;
 const q=Math.max(0,1-A*3);
 P.L[0].rotation.x=-sw*A-.17*q;P.R[0].rotation.x=sw*A+.13*q;P.L[1].rotation.x=Math.max(0,cw)*A*1.3+.14*q;P.R[1].rotation.x=Math.max(0,-cw)*A*1.3+.04*q}
function walkAnim(g,x,z,dt){const P=g.userData.an;if(!P)return;
 if(!P.init){P.init=1;P.x=x;P.z=z;return}
 const d=Math.hypot(x-P.x,z-P.z);P.x=x;P.z=z;const sp=Math.min(12,d/Math.max(dt,.001));
 P.s+=(sp-P.s)*Math.min(1,dt*6);P.ph+=P.s*dt*2.3;P.a+=(Math.min(.8,P.s*.13)-P.a)*Math.min(1,dt*10);applyWalk(P)}
// enemy = RED life bar, teammates = green (by health). Armor = blue.
function plate(g,name,hp,ar,team){const P=g.userData.pl;if(!P)return;
 const en=FFA||team!=myTeam?1:0,h=Math.max(0,Math.round(hp)),a=Math.max(0,Math.round(ar||0)),k=name+'|'+h+'|'+a+'|'+en,sy=g.scale.y||1;
 P.s.position.y=2.2/sy;P.s.scale.set(1.5,.47/sy,1);
 if(P.k===k)return;P.k=k;
 const c=P.cv.getContext('2d');c.clearRect(0,0,256,80);c.textAlign='center';c.textBaseline='middle';
 c.font='bold 26px system-ui,sans-serif';c.lineWidth=5;c.strokeStyle='#000';c.fillStyle=en?'#ff7b7b':'#7dff8a';c.strokeText(name,128,14);c.fillText(name,128,14);
 const bar=(y,v,col,ic)=>{c.fillStyle='rgba(0,0,0,.65)';c.fillRect(8,y,240,20);c.fillStyle=col;c.fillRect(10,y+2,236*Math.max(0,Math.min(1,v/100)),16);
  c.font='bold 16px system-ui,sans-serif';c.lineWidth=3;c.strokeStyle='#000';c.fillStyle='#fff';const t=ic+' '+v;c.strokeText(t,128,y+10);c.fillText(t,128,y+10)};
 bar(32,h,en?'#e62323':'#3ddc52','❤');bar(56,a,'#3aa0ff','\u{1F6E1}');
 P.tx.needsUpdate=true}
const pname=id=>id=='h'?(NM.H||'Host'):(NM['P'+id]||'P'+String(id).slice(-3));
const myAr=()=>Math.min(100,cheat&&shield>0?shield:inv.armor?100:0);
function botKit(b){ // loadout + role + tactic per round
 const SK=DF[diff].sk;if(DF[diff].ex){b.hp=200;b.ar=1;b.gun=BR&&!FFA?0:1}b.y=b.y||0;b.vy=0;b.jt=1+Math.random()*2;b.st=0;b.sd=1;b.rt=0;b.ucd=2+Math.random()*3;
 b.role=wm=='sn'?'sn':wm=='kn'?'rf':(SK&&Math.random()<SK.sn?'sn':'rf');b.gl=SK&&b.role=='rf'&&wm=='all'?SK.gl:0;b.sm=SK&&wm=='all'?SK.sm:0;
 b.last=null;b.path=[];b.pt=0;b.gx=1e9;b.gz=1e9;b.pg=null;b.pgt=0;b.rc=0;b.ws=false;b.vt=Math.random()*.12;b.vis=null;
 b.sns=Math.random();b.via=null;b.fl=0;b.hold=8;b.tac=['rush','flank','lurk'][(b.i||0)%3];
 b.nest=null;b.cl=0;b.dn=0;b.stx=0;b.sl=null;b.sc=1+Math.random()*3;b.hw=10;
 const MM=MAPS[map];if(b.role=='sn'&&MM&&MM.ns){const L=MM.ns.filter(n=>n[2]==b.team);const rk=bots.filter(o=>o!==b&&o.team==b.team&&o.i<b.i&&o.role=='sn').length;if(L.length&&rk<L.length){const n=L[rk];b.nest=n;b.x=n[0];b.z=n[1];b.y=FH;b.gl=0;b.sm=0}}
 return b}
const mkBot=(i,x,z,team,hero,y)=>botKit({i,team,hero,m:soldier(team,hero,{i}),x,z,y:y||0,ry:0,hp:100,cd:1+Math.random()});
function updRemotes(){
 for(const id in rp){const p=rp[id];if(!rm[id])rm[id]=soldier(p.team,p.hero,{pid:id});rm[id].position.set(p.x,p.y||0,p.z);rm[id].rotation.y=p.ry+Math.PI;rm[id].scale.set(1,p.cr?.4:1,p.cr?1.5:1);rm[id].visible=p.hp>0&&!(p.gh&&(FFA||p.team!=myTeam))&&!vDrv(id);plate(rm[id],pname(id),p.hp,p.ar,p.team);setPack(rm[id],p.bg||0)}
 for(const id in rm)if(!rp[id]){bg.remove(rm[id]);delete rm[id]}
}
const alive=t=>(myTeam==t&&me.hp>0?1:0)+Object.values(rp).filter(p=>p.team==t&&p.hp>0).length+bots.filter(b=>b.team==t&&b.hp>0).length;

function startGame(mi,df,md,w2,tk){TK=tk||0;tkDT=0;me.vh=null;me.ps=null;V=[];BR=false;FFA=false;brZ=null;wm=w2||'all';
 map=mi;round=1;score=[0,0];rend=false;$('rm').textContent='';updSc();lastHit={};dead={};dmgBy={};ST={};klog=[];kfeed=[];kfS='';scoped=false;$('kf').textContent='';
 tm=md;diff=df;loadMap(mi);clearFx();rec=[];myKiller=null;dth=null;$('kc').classList.add('h');bots=[];rm={};pv=null;me={x:0,z:25,hp:100};yaw=0;pitch=0;myTeam=0;myHero=0;closeLog();
 if(isHost){for(const id in rp){rp[id].hp=100;rp[id].ok=false}}else rp={};
 ['s1','s2','s3','s4','s5','s11','s12','s14','s15','s21','s22','s23'].forEach(s=>$(s).classList.add('h'));mnHide();$('hud').classList.remove('h');
 CC.forEach(k=>$(k).classList.toggle('h',!touch));$('sh').classList.remove('h');setKnob();$('dd').textContent='';
 ph=1;buy=true;pickTeam=lobbyTeam;pickHero=Math.min(prefHero|0,HERO[pickTeam].length-1);confirmed=false;heroT=25;running=true;autoPick();
}
function hostStart(){NM.H=myName;sendNames();
 if(gmode=='br'||gmode=='ffa'){startBR();conns.forEach(c=>c.send({t:'start',br:1,ffa:gmode=='ffa'?1:0,diff,brN,wm}));return}
 const tk=tkOn?Math.max(5,Math.min(500,Math.round(+$('tkn').value)||100)):0;startGame(map,diff,tm.slice(),wm,tk);conns.forEach(c=>c.send({t:'start',map,diff,tm,wm,tk}))}
function openHero(){$('s7').classList.remove('h');$('cf').disabled=false;$('cf').textContent=BR&&!FFA?'▶ PLAY':'✔ Confirm';$('wt2').textContent=isHost&&heroT<999?'⏱ '+heroT+'s':'';renderHero()}
function showPv(){pv&&bg.remove(pv);pv=soldier(pickTeam,pickHero,{});pv.position.set(0,0,90)}
function renderHero(){
 const hr=$('hr');hr.innerHTML='';$('ht').textContent='CHOOSE YOUR HERO · '+(pickTeam?'🔴 RED':'🔵 BLUE');
 const mk=(el,t,on,f)=>{const b=document.createElement('button');b.textContent=t;b.className=on?'on':'';b.disabled=confirmed;b.onclick=f;el.appendChild(b)};
 HERO[pickTeam].forEach((h,k)=>mk(hr,h.n,pickHero==k,()=>{pickHero=k;renderHero()}));
 $('hn').textContent=HERO[pickTeam][pickHero].d;showPv();
}
function confirmPick(){
 confirmed=true;myTeam=pickTeam;myHero=pickHero;$('cf').disabled=true;$('wt2').textContent='Waiting for others...';renderHero();
 if(isHost)checkPicks();else if(hostConn&&hostConn.open)hostConn.send({t:'pick',team:pickTeam,hero:pickHero});
}
// the hero comes from Profile > Characters (chosen once), so there is no hero screen before each match
function autoPick(){confirmed=true;myTeam=pickTeam;myHero=pickHero;if(isHost)checkPicks();else if(hostConn&&hostConn.open)hostConn.send({t:'pick',team:pickTeam,hero:pickHero})}
function checkPicks(){if(ph==1&&confirmed&&conns.every(c=>rp[c.peer]&&rp[c.peer].ok))finalizeTeams()}
function finalizeTeams(){
 if(ph!=1)return;if(BR)return brFinalize();if(!confirmed){myTeam=pickTeam;myHero=pickHero}
 const cnt=[0,0],mv=t=>{if(cnt[t]>=tm[t])t=1-t;cnt[t]++;return t};
 myTeam=mv(myTeam);for(const c of conns)rp[c.peer].team=mv(rp[c.peer].team);
 const nb=[0,0];for(let t=0;t<2;t++){const want=fill?tm[t]-cnt[t]:(cnt[t]?0:1); // no fill: only 1 bot if the team has no humans
  for(let k=0;k<want;k++){const s=spawnPos(t);nb[t]++;bots.push(mkBot(bots.length,s[0],s[1],t,Math.floor(Math.random()*HERO[t].length),s[2]))}}
 conns.forEach(c=>c.send({t:'shop',team:rp[c.peer].team}));toShop(myTeam);
}
function toShop(team){
 myTeam=team;const sp=spawnPos(team);me.x=sp[0];me.z=sp[1];me.y=sp[2]||0;me.vy=0;me.pr=0;me.sl=null;me.am=null;me.slc=0;yaw=team?Math.PI:0;
 $('s7').classList.add('h');pv&&bg.remove(pv);pv=null;
 if(isHost){hostRdy=false;for(const id in rp)rp[id].rdy=false}
 // Round 2+: if the weapon is already picked, no need for the shop - just wait for the others and play
 if(round>1&&gearKept&&(wm=='kn'||inv.prim))skipShop();else openShop();
 if(cheat)cheatApply();ug=0;ugT=0;
}
function skipShop(){
 if(liveShop){liveShop=false;panel=false}
 am={};cur=wm=='kn'?2:1;rl=0;buy=true;ph=2;buyT=buyTime();setGun();$('s6').classList.add('h');
 $('rm').textContent='✅ Weapon ready · starting in '+buyTime()+'s';
 if(isHost){hostRdy=true;checkGo()}else if(hostConn&&hostConn.open)hostConn.send({t:'rdy'});
}
// host starts the round as soon as everybody is ready (the 15s timer still starts it if someone is slow)
function checkGo(){if(isHost&&ph==2&&buy&&round==1&&hostRdy&&conns.every(c=>rp[c.peer]&&rp[c.peer].rdy))endBuy()}
function endGame(w){if(!running)return;running=false;document.exitPointerLock&&document.exitPointerLock();closeP();if(editing)endEdit();$('hud').classList.add('h');scoped=false;cam.fov=75;cam.updateProjectionMatrix();
 const ms=w==-1?'🔌 Host disconnected':w==2?'🤝 DRAW':w==myTeam?'🏆 YOU BEAT THE ENEMY!':'💀 YOU WERE DEFEATED';
 $('ov').innerHTML=ms+'<br><small>'+score[myTeam]+' - '+score[1-myTeam]+'</small>';
 {const m=mvpOf(w==2||w==-1?-1:w);renderSB($('sb4'),m&&m.key);$('mv4').textContent=m?'⭐ MVP: '+m.n+' · '+m.k+' kills · '+m.a+' assists · '+m.d+' deaths':''}
 if(w!=-1){saveHist(w);addPts(PT_MATCH+(w==myTeam?PT_WIN:0))}if(sesPts>0)$('ov').innerHTML+='<br><small>⭐ +'+sesPts+' points (total '+INV.pts+')</small>';sesPts=0;if(TK&&w!=-1)$('mv4').innerHTML=medals(w);show('s4')}

// ---------- network ----------
function hurt(id,d,from,w){reg(id=='h'?'H':'P'+id,from,w,d);if(id=='h')dmgMe(d);else{const c=conns.find(c=>c.peer==id);c&&c.open&&c.send({t:'dmg',d})}}
// ---- surrender / exit (in-game, from Settings) ----
// Surrender = team vote: majority of the team's HUMAN players must agree -> the team loses the current ROUND only (match continues)
let SV={},SVcd=[0,0];
const teamHumans=t=>{const L=[];if(myTeam==t)L.push('h');for(const id in rp)if(rp[id].team==t)L.push(id);return L};
const svName=k=>nm(k=='h'?'H':'P'+k);
function svSend(t,msg){const v=SV[t]?SV[t].voters:[];if(v.includes('h'))svUi(msg);conns.forEach(c=>v.includes(c.peer)&&c.open&&c.send(msg))}
function svState(t){const s=SV[t],n=s.voters.length;return{t:'sv',st:'open',by:svName(s.by),y:Object.keys(s.yes),nn:Object.keys(s.no),n,need:Math.floor(n/2)+1,left:Math.max(0,Math.ceil(15-(now-s.t0)))}}
function svEnd(t,res){const s=SV[t];if(!s)return;const v=s.voters,m={t:'sv',st:'end',res};delete SV[t];
 if(v.includes('h'))svUi(m);conns.forEach(c=>v.includes(c.peer)&&c.open&&c.send(m));
 if(res==1){if(ph==0&&!rend)endRound(1-t)}else if(res==0)SVcd[t]=now+45}
function svCheck(t){const s=SV[t];if(!s)return;const n=s.voters.length,need=Math.floor(n/2)+1,y=Object.keys(s.yes).length,no=Object.keys(s.no).length;
 if(y>=need)svEnd(t,1);else if(no>n-need)svEnd(t,0);else svSend(t,svState(t))}
function svStart(t,by){
 const say=m=>{if(by=='h')toast(m);else{const c=conns.find(c=>c.peer==by);c&&c.open&&c.send({t:'svr',m})}};
 if(!running||ph!=0||rend)return say('🏳 You can only surrender during a round');
 if(SV[t])return say('🏳 A vote is already running');
 if(now<SVcd[t])return say('🏳 Wait '+Math.ceil(SVcd[t]-now)+'s before another vote');
 SV[t]={by,yes:{[by]:1},no:{},voters:teamHumans(t),t0:now};svCheck(t)}
function svVote(t,key,v){const s=SV[t];if(!s||!s.voters.includes(key))return;delete s.yes[key];delete s.no[key];(v?s.yes:s.no)[key]=1;svCheck(t)}
function svTick(){for(const t in SV){const s=SV[t];if(now-s.t0>15)svEnd(+t,0);else{const l=Math.ceil(15-(now-s.t0));if(l!=s.l){s.l=l;svSend(+t,svState(+t))}}}}
function svCancel(){for(const t in SV)svEnd(+t,2)}
function svUi(d){const e=$('sv');
 if(d.st=='end'){e.classList.add('h');if(d.res==1)toast('🏳 Team surrendered the round');else if(d.res==0)toast('🏳 Surrender vote failed');return}
 const k=isHost?'h':(peer&&peer.id),mine=d.y.includes(k)?1:d.nn.includes(k)?0:null;
 $('svt').textContent='🏳 '+d.by+' wants to surrender this round · ✔ '+d.y.length+'  ✖ '+d.nn.length+' / '+d.n+' (need '+d.need+') · '+d.left+'s';
 $('svy').classList.toggle('h',mine!=null);$('svn').classList.toggle('h',mine!=null);e.classList.remove('h')}
function svCast(v){if(isHost)svVote(myTeam,'h',v);else if(hostConn&&hostConn.open)hostConn.send({t:'svote',v})}
function surrender(){if(!running)return;if(!confirm('🏳 Start a team vote to surrender this round?'))return;closeP();
 if(isHost)svStart(myTeam,'h');else if(hostConn&&hostConn.open)hostConn.send({t:'sstart'})}
function exitGame(){if(!running)return;if(!confirm('🚪 Exit the game and go back to the menu?'))return;closeP();
 if(isHost)conns.forEach(c=>c.open&&c.send({t:'end',w:-1,sc:score}));          // friends get "Host disconnected"
 else try{hostConn&&hostConn.close()}catch(e){}
 setTimeout(()=>location.reload(),isHost?250:50)}
function leaveRoom(){
 clearInterval(lobTick);mmStop();
 // Only before the game starts: close all connections and free the room code
 const hc=hostConn;hostConn=null;
 try{hc&&hc.close()}catch(e){}
 conns.forEach(c=>{try{c.close()}catch(e){}});
 conns=[];rp={};NM={};
 try{peer&&peer.destroy()}catch(e){}
 peer=null;
 $('js').textContent='';$('code').textContent='...';$('pc').textContent='0';$('pl').textContent='';
}
const roomCap=()=>gmode=='ffa'?19:gmode=='br'?Math.max(1,brSq-1):tm[0]+tm[1]-1;
function mkRoom(){
 dfsBtns();isHost=true;NM={H:myName};showLobbyNames();show('s3');const code=Math.floor(1000+Math.random()*9000);$('code').textContent='...';
 $('mdl').textContent=gmode=='ffa'?'🔫 Free For All · '+brN+' players total (bots fill empty slots) · '+DF[diff].n+' bots · first to '+FFK+' kills = MVP':gmode=='br'?'🪂 Battle Royale · '+brN+' enemies · 🏆 Pro Player bots (you + friends vs bots)':modeStr();$('l_cl').classList.toggle('h',gmode=='br'||gmode=='ffa');$('l_df').classList.toggle('h',gmode=='br');$('pc').textContent='0 / '+roomCap();lobInit();openPeer(code)}
function openPeer(code){
 curCode=code;
 try{peer=new Peer('csf'+code)}catch(e){$('code').textContent=$('lcode').textContent='No internet';return}
 peer.on('open',()=>{$('code').textContent=$('lcode').textContent=code});
 peer.on('error',e=>{$('code').textContent=$('lcode').textContent='Error: '+e.type+' (you can still Start vs bots)'});
 peer.on('connection',c=>{
  if(running||conns.length>=roomCap()){c.on('open',()=>c.close());return}
  c.on('open',()=>{conns.push(c);rp[c.peer]={x:0,z:25,ry:0,hp:100,team:gmode=='br'||gmode=='ffa'?0:1,hero:0,ok:false};c.send({t:'gm',br:gmode=='br'||gmode=='ffa'?1:0,lob:lobOn?1:0,ffa:gmode=='ffa'?1:0});lobSync();$('pc').textContent=conns.length+' / '+roomCap()});
  c.on('data',d=>{
   if(d.t=='p'&&rp[c.peer])Object.assign(rp[c.peer],{x:d.x,z:d.z,ry:d.ry,hp:d.hp,cr:d.cr,y:d.y||0,ar:d.ar||0,gh:d.gh?1:0,bg:d.bg||0,w:d.w||'',pt:d.pt||0});
   else if(d.t=='sstart'&&rp[c.peer])svStart(rp[c.peer].team,c.peer);
   else if(d.t=='svote'&&rp[c.peer])svVote(rp[c.peer].team,c.peer,d.v);
   else if(d.t=='exp'||d.t=='smk'||d.t=='gr'||d.t=='shot'||d.t=='bsh'||d.t=='lp'||d.t=='wd'||d.t=='bh'||d.t=='vh'||d.t=='vd'||d.t=='vs')fxRecv(d,c);
   else if(d.t=='name'){const n=cleanName(d.n);if(n&&rp[c.peer]){NM['P'+c.peer]=n;showLobbyNames();sendNames();lobSync()}}
   else if(d.t=='lr'&&rp[c.peer]){const q=rp[c.peer];q.lr=!!d.r;q.lh=Math.max(0,Math.min(HERO[0].length-1,d.h|0));q.lw=GP[d.w]&&SKD[d.s]?d.w:'';q.ls=q.lw?d.s:'';lobSync()}
   else if(d.t=='le'&&rp[c.peer]){const e=d.e|0,q=rp[c.peer];if(lobOn&&e>=0&&e<LEM.length&&now-(q.let||0)>.7){q.let=now;lobEmoteAll(c.peer,e)}}
   else if(d.t=='rdy'&&rp[c.peer]){rp[c.peer].rdy=true;checkGo()}
   else if(d.t=='pick'&&rp[c.peer]){Object.assign(rp[c.peer],{team:d.team,hero:d.hero,ok:true});checkPicks()}
   else if(d.t=='hit'&&bots[d.i]&&bots[d.i].hp>0){bots[d.i].hp-=d.d;reg('B'+d.i,'P'+c.peer,d.w,d.d)}
   else if(d.t=='phit'&&(d.id=='h'?me.hp>0:rp[d.id]&&rp[d.id].hp>0))hurt(d.id,d.d,'P'+c.peer,d.w)});
  c.on('close',()=>{conns=conns.filter(x=>x!=c);delete rp[c.peer];delete NM['P'+c.peer];showLobbyNames();sendNames();lobSync();checkGo();$('pc').textContent=conns.length+' / '+roomCap()});
 });
}
function joinRoom(){
 const code=$('ci').value.trim();if(code.length!=4){$('js').textContent='Enter the 4-digit code';return}
 isHost=false;$('js').textContent='Connecting...';peer=new Peer();
 peer.on('error',e=>{$('js').textContent='Error: '+e.type;if(mmQ)mmNext()});
 peer.on('open',()=>{hostConn=peer.connect('csf'+code,{reliable:true});
  hostConn.on('open',()=>{mmQ=null;clearTimeout(mmTo);$('mmst').textContent='';$('js').textContent='';renderLobbyTeam();show('s12');hostConn.send({t:'name',n:myName})});
  hostConn.on('data',d=>{
   if(d.t=='names'&&d.m){NM=d.m;showLobbyNames()}
   else if(d.t=='gm'){$('g_cl').classList.toggle('h',!!d.br);if(d.br&&d.lob)lobGuestOpen(d.ffa)}
   else if(d.t=='lob'&&d.p){lobP=d.p;if(lobOn)lobRender()}
   else if(d.t=='lem'){lobBub[d.k]={e:d.e|0,t:now+3}}
   else if(d.t=='kick'){lobOn=false;lobClear();leaveRoom();$('js').textContent='❌ The host removed you from the lobby';show('s2')}
   else if(d.t=='start'){if(d.br){gmode=d.ffa?'ffa':'br';brN=d.brN;diff=d.diff;wm=d.wm||'all';startBR(true)}else startGame(d.map,d.diff,d.tm||[2,2],d.wm,d.tk)}
   else if(d.t=='brend'){if(d.pl)brPlace=d.pl;brEnd(!!d.win,d.tu)}
   else if(d.t=='ffaend')ffaEnd();
   else if(d.t=='shop'){if(d.sp){me.x=d.sp[0];me.z=d.sp[1];brPlaced=true}if(d.ns){brNoShop();myTeam=d.team|0}else toShop(d.team)}
   else if(d.t=='dmg')dmgMe(d.d);
   else if(d.t=='end'){if(d.sc)score=d.sc;endGame(d.w)}
   else if(d.t=='rw'){score=d.sc;round=d.r;rend=true;roundMsg(d.w,d.fin)}
   else if(d.t=='nr'){round=d.r;rend=false;fire=false;$('rm').textContent='';loseGearIfDead();me.hp=100;updSc();toShop(myTeam)}
   else if(d.t=='go')endBuy();
   else if(d.t=='kill')addKill(d.k,d.v,d.w,d.r,d.as);
   else if(d.t=='sv')svUi(d);
   else if(d.t=='svr')toast(d.m);
   else if(d.t=='exp'||d.t=='smk'||d.t=='gr'||d.t=='shot'||d.t=='bsh'||d.t=='lp'||d.t=='wd'||d.t=='bh'||d.t=='vh'||d.t=='vd'||d.t=='vs')fxRecv(d,null);
   else if(d.t=='s'&&running){
    if(bots.length!=d.b.length){bots.forEach(b=>bg.remove(b.m));bots=d.b.map((s,i)=>{const b=mkBot(i,s[0],s[1],s[4],s[5]);if(BR&&s[8]!=null&&s[8]!=s[4]){bg.remove(b.m);b.mt=s[8];b.m=soldier(s[8],s[5],{i})}return b})}
    if(d.z&&brZ){const z=d.z;Object.assign(brZ,{cx:z[0],cz:z[1],r:z[2],nx:z[3],nz:z[4],nr:z[5],st:z[6],t:z[7],i:z[8]})}
    d.b.forEach((s,i)=>{const b=bots[i];b.x=s[0];b.z=s[1];b.ry=s[2];b.hp=s[3];b.y=s[6]||0;b.sl=s[7]?{}:null;b.vh=s[9]==1?1:0;b.vp=s[9]==2?1:0;b.bag=s[10]||0;setPack(b.m,b.bag)});
    const nr={};for(const id in d.p)if(id!=peer.id){const p=d.p[id];nr[id]={x:p[0],z:p[1],ry:p[2],hp:p[3],team:p[4],hero:p[5],cr:p[6],y:p[7]||0,ar:p[8]||0,gh:p[9]||0,bg:p[10]||0,w:p[11]||'',pt:p[12]||0}}rp=nr;
   }});
  hostConn.on('close',()=>{if(!hostConn)return;if(running)endGame(-1);else{lobOn=false;lobClear();$('js').textContent='Host closed the room';show('s2')}});
 });
}
function net(){
 if(isHost){if(!conns.length||ph==1)return;const p={h:[me.x,me.z,yaw,me.hp,myTeam,myHero,lowP(),+(me.y||0).toFixed(2),myAr(),GHOST()?1:0,me.bag||0,wp().id,+pitch.toFixed(2)]};for(const id in rp)p[id]=[rp[id].x,rp[id].z,rp[id].ry,rp[id].hp,rp[id].team,rp[id].hero,rp[id].cr?1:0,+(rp[id].y||0).toFixed(2),rp[id].ar||0,rp[id].gh?1:0,rp[id].bg||0,rp[id].w||'',rp[id].pt||0];
  const s={t:'s',b:bots.map(b=>[b.x,b.z,b.ry,b.hp,b.team,b.hero,+(b.y||0).toFixed(2),b.sl?1:0,b.mt==null?b.team:b.mt,b.vh?1:b.vp?2:0,b.bag||0]),p,z:BR&&brZ?[+brZ.cx.toFixed(1),+brZ.cz.toFixed(1),+brZ.r.toFixed(1),+brZ.nx.toFixed(1),+brZ.nz.toFixed(1),brZ.nr,brZ.st,+brZ.t.toFixed(1),brZ.i]:0};conns.forEach(c=>c.open&&c.send(s))}
 else if(hostConn&&hostConn.open)hostConn.send({t:'p',x:me.x,z:me.z,ry:yaw,hp:me.hp,cr:lowP(),y:+(me.y||0).toFixed(2),ar:myAr(),gh:GHOST()?1:0,bg:me.bag||0,w:wp().id,pt:+pitch.toFixed(2)});
}

// ---------- bot navigation (grid A*) ----------
const NC=3,NN=72,NO=-108; // grid covers the big classic maps
let NAV=null;
function navBuild(){
 const g=[],free=[];
 for(let i=0;i<NN;i++){g[i]=[];for(let j=0;j<NN;j++){const x=NO+(i+.5)*NC,z=NO+(j+.5)*NC;let bl=false;
  if(inHole(x,z,.5))bl=true;
  for(const s of solids)if(s.y0<1&&s.top>0&&Math.abs(x-s.x)<s.w/2+.75&&Math.abs(z-s.z)<s.d/2+.75){bl=true;break}
  if(!bl)for(const f of floors)if(f.k=='r'&&Math.abs(x-f.x)<f.w/2&&Math.abs(z-f.z)<f.d/2){bl=true;break}
  g[i][j]=bl;if(!bl)free.push([x,z])}}
 NAV={s:solids,g,free}}
function navPath(x0,z0,x1,z1){
 if(!NAV||NAV.s!==solids)navBuild();
 const g=NAV.g,cl=v=>Math.max(0,Math.min(NN-1,Math.floor((v-NO)/NC)));
 const fix=(i,j)=>{if(!g[i][j])return[i,j];for(let r=1;r<6;r++)for(let a=-r;a<=r;a++)for(let c=-r;c<=r;c++){const u=i+a,v=j+c;if(u>=0&&v>=0&&u<NN&&v<NN&&!g[u][v])return[u,v]}return[i,j]};
 const[si,sj]=fix(cl(x0),cl(z0)),[ei,ej]=fix(cl(x1),cl(z1));
 if(si==ei&&sj==ej)return[[x1,z1]];
 const key=(i,j)=>i*NN+j,gs=new Float32Array(NN*NN).fill(1e9),from=new Int16Array(NN*NN).fill(-1),closed=new Uint8Array(NN*NN);
 const open=[[si,sj,0]];gs[key(si,sj)]=0;let found=false;
 while(open.length){
  let bi=0;for(let k=1;k<open.length;k++)if(open[k][2]<open[bi][2])bi=k;
  const[i,j]=open.splice(bi,1)[0],k0=key(i,j);if(closed[k0])continue;closed[k0]=1;
  if(i==ei&&j==ej){found=true;break}
  for(let a=-1;a<=1;a++)for(let c=-1;c<=1;c++){
   if(!a&&!c)continue;const u=i+a,v=j+c;if(u<0||v<0||u>=NN||v>=NN||g[u][v])continue;
   if(a&&c&&(g[i+a][j]||g[i][j+c]))continue; // no corner-cutting
   const k1=key(u,v),n=gs[k0]+(a&&c?1.414:1);
   if(n<gs[k1]){gs[k1]=n;from[k1]=k0;open.push([u,v,n+Math.hypot(ei-u,ej-v)])}}}
 if(!found)return[[x1,z1]];
 const p=[],ks=key(si,sj);let k=key(ei,ej);
 while(k!=ks&&k>=0){p.push([NO+(Math.floor(k/NN)+.5)*NC,NO+(k%NN+.5)*NC]);k=from[k]}
 p.reverse();p.push([x1,z1]);return p}
function goTo(b,gx,gz){ // unit direction toward the goal along the path (avoids walls)
 if(b.pt<=0||Math.hypot(gx-b.gx,gz-b.gz)>3){b.path=navPath(b.x,b.z,gx,gz);b.gx=gx;b.gz=gz;b.pt=.5+Math.random()*.3}
 while(b.path.length>1&&Math.hypot(b.path[0][0]-b.x,b.path[0][1]-b.z)<.9)b.path.shift();
 const w=b.path[0]||[gx,gz],dx=w[0]-b.x,dz=w[1]-b.z,d=Math.hypot(dx,dz)||1;return[dx/d,dz/d]}

// ---------- bots (host) ----------
// Normal: patrols/searches, hears nearby (10m), remembers last-seen, slow reaction, no utility.
// Hard:   longer sight/hearing, team callouts (share info), bunny-hop, sniper role, grenade + smoke.
// Super:  "knows" the enemy position (sense), reacts fast, rush/flank/lurk tactics, grenades even
//         without line-of-sight (thrown at last-known), smoke cover, focus-fire on the weakest, retreat when low hp.
const INT=[null,null],PV={},WAL={};
function ubots(dt){
 const D=DF[diff],SK=D.sk,VR=wm=='sn'?Math.max(D.vis,70):D.vis,SNP={normal:{cd:3,d:70},hard:{cd:2.2,d:85},super:{cd:1.5,d:100},pro:{cd:1.2,d:95},extreme:{cd:.9,d:100}};
 if(!NAV||NAV.s!==solids)navBuild();
 const E=[{id:'h',k:'h',x:me.x,z:me.z,y:me.y||0,hp:me.hp,team:myTeam,cr:lowP(),gh:GHOST()}];
 for(const id in rp)E.push({id,k:id,...rp[id]});
 bots.forEach((b,i)=>E.push({id:'b',k:'b'+i,bi:i,x:b.x,z:b.z,y:b.y||0,hp:b.hp,team:b.team}));
 const al=E.filter(e=>e.hp>0);

 // target movement speed (a moving / sliding player is harder to hit; super hard leads its shots better)
 for(const e of E){let o=PV[e.k];if(!o||now-o.t>.15){const sp=o&&now-o.t<1&&now>o.t?Math.hypot(e.x-o.x,e.z-o.z)/(now-o.t):0;o=PV[e.k]={x:e.x,z:e.z,t:now,s:sp}}e.mvs=o.s}
 // callouts: when someone dies, their team learns where the killer is (trade / refrag)
 for(const e of E){if(WAL[e.k]&&e.hp<=0){const lh=lastHit[e.id=='h'?'H':e.id=='b'?'B'+e.bi:'P'+e.id],kk=lh&&lh.a,
   ke=kk&&E.find(x=>x.k==(kk=='H'?'h':kk[0]=='B'?'b'+kk.slice(1):kk.slice(1)));
  if(ke&&ke.team!=e.team&&ke.hp>0&&!ke.gh)INT[e.team]={x:ke.x,z:ke.z,y:ke.y||0,t:now}}WAL[e.k]=e.hp>0}
 const cnt=t=>al.filter(e=>e.team==t).length;
 for(const b of bots){
  if(b.hp<=0)continue;
  const foes=al.filter(e=>e.team!=b.team&&!e.gh);if(!foes.length)continue;
  b.ucd-=dt;b.rt-=dt;b.st-=dt;b.jt-=dt;b.cd-=dt;b.vt-=dt;b.sns-=dt;b.pgt-=dt;b.pt-=dt;
  // --- vision (throttled to keep it light) ---
  if(b.vt<=0){b.vt=.12;const bp=new T.Vector3(b.x,1.5+(b.y||0),b.z);let best=null,bs=1e9;
   for(const e of foes){const d=Math.hypot(e.x-b.x,e.z-b.z);if(d>VR)continue;const tp=new T.Vector3(e.x,1.4+(e.y||0),e.z);
    if(D.ex||(los(bp,tp)&&!inSmoke(bp,tp))){const sc=d-((D.sense||D.pro)?(100-e.hp)*.12:0);if(sc<bs){bs=sc;best={k:e.k}}}}
   b.vis=best}
  let t=null,bd=1e9;
  if(b.vis){t=foes.find(e=>e.k==b.vis.k)||null;if(t)bd=Math.hypot(t.x-b.x,t.z-b.z);else b.vis=null}
  const see=!!t;
  if(see&&!b.ws)b.rc=D.react*(.7+Math.random()*.6);
  b.ws=see;if(see)b.rc-=dt;
  // --- memorya / dungog / sense ---
  if(see){b.last={x:t.x,z:t.z,y:t.y||0,t:now};if(SK&&SK.share)INT[b.team]={x:t.x,z:t.z,y:t.y||0,t:now}}
  else{
   for(const e of foes){if(D.pro&&((e.mvs||0)<2.5||e.cr))continue;if(Math.hypot(e.x-b.x,e.z-b.z)<D.hear&&Math.random()<dt*1.5){const er=(D.sense||D.pro)?2.5:7;b.last={x:e.x+(Math.random()-.5)*er,z:e.z+(Math.random()-.5)*er,y:e.y||0,t:now};break}}
   if(D.sense&&b.sns<=0){b.sns=1+Math.random()*.6;let n=null,nd=1e9;
    for(const e of foes){const d=Math.hypot(e.x-b.x,e.z-b.z);if(d<nd){nd=d;n=e}}
    if(n){const er=nd<30?1:5;b.last={x:n.x+(Math.random()-.5)*er,z:n.z+(Math.random()-.5)*er,y:n.y||0,t:now}}}
   else if(SK&&SK.share&&INT[b.team]&&now-INT[b.team].t<(D.pro?8:4)&&(!b.last||b.last.t<INT[b.team].t-1))b.last={...INT[b.team]};
  }
  const known=b.last&&now-b.last.t<D.mem,sn=b.role=='sn';
  let rgp=null;
  if((D.sense||D.pro)&&!b.nest){const A=cnt(b.team),Ee=cnt(1-b.team);
   if(A>=Ee+2)b.tac='rush';else if(A==1&&Ee>1)b.tac='flank';
   if(A>1&&A<Ee&&!see&&b.hw>0){const m=al.filter(e=>e.team==b.team&&e.k!='b'+b.i);let cx=0,cz=0;m.forEach(e=>{cx+=e.x;cz+=e.z});if(m.length)rgp=[cx/m.length,cz/m.length]}
   else if(A>=Ee||see)b.hw=10}
  const g0=gh(b.x,b.z,b.y,!(b.cl||b.y>1)),air=b.y>g0+.05,ST=(MAPS[map]&&MAPS[map].st)||[];
  let dx=0,dz=0,sp=D.spd,face=true,dir=null,og=null;
  // --- ramp: hard/super bots go up/down to the second floor ---
  if(ST.length&&!b.nest&&b.rt<=0&&!see&&(SK||b.y>2.5||b.cl||b.dn)){
   const tUp=known&&(b.last.y||0)>2,hi=b.y>2.5,near=(k)=>{let q=0,m=1e9;ST.forEach((s,i)=>{const d=Math.hypot(s[k]-b.x,s[k+1]-b.z);if(d<m){m=d;q=i}});return q};
   if(b.cl){const s=ST[b.stx];dir=[s[2],s[3]];if(b.y>3.4&&Math.hypot(s[2]-b.x,s[3]-b.z)<3)b.cl=0}
   else if(b.dn){const s=ST[b.stx];dir=[s[0],s[1]];if(b.y<.8||Math.hypot(s[0]-b.x,s[1]-b.z)<1.2)b.dn=0}
   else if(hi){if(tUp)dir=[b.last.x,b.last.z];else{b.stx=near(2);const s=ST[b.stx];dir=[s[2],s[3]];if(Math.hypot(s[2]-b.x,s[3]-b.z)<1.5)b.dn=1}}
   else if(tUp&&SK){b.stx=near(0);const s=ST[b.stx];if(Math.hypot(s[0]-b.x,s[1]-b.z)<3.2)b.cl=1;else og=[s[0],s[1]]}
  }
  if(b.rt>0){ // retreat behind the smoke
   [dx,dz]=goTo(b,b.x*.5,b.team?-25*CK:25*CK);if(see){b.ry=Math.atan2(t.x-b.x,t.z-b.z);face=false}
  }else if(see){
   b.ry=Math.atan2(t.x-b.x,t.z-b.z);face=false;
   const fx=Math.sin(b.ry),fz=Math.cos(b.ry),rx=fz,rz=-fx;let mv;
   if(wm=='kn')mv=1;
   else if(sn)mv=bd<28?-.8:(bd>65?.6:0);
   else if(!SK)mv=bd>12?.8:(bd<5?-.6:0);
   else if(b.tac=='lurk')mv=bd>20?.3:(bd<8?-.5:0);
   else mv=bd>14?.8:(bd<6?-.7:.15);
   if(b.st<=0){b.sd=Math.random()<.5?-1:1;b.st=.4+Math.random()*(SK?SK.str:2)}
   const s=SK?b.sd*(sn?.25:.9):Math.sin(now*1.3+b.i*2)*.6;
   dx=fx*mv+rx*s;dz=fz*mv+rz*s;
  }else if(dir){
   const ddx=dir[0]-b.x,ddz=dir[1]-b.z,dd=Math.hypot(ddx,ddz)||1;dx=ddx/dd;dz=ddz/dd;
  }else if(rgp){ // outnumbered: group up with the team and hold for the trade (max ~10s), then push
   if(Math.hypot(rgp[0]-b.x,rgp[1]-b.z)>5)[dx,dz]=goTo(b,rgp[0],rgp[1]);else{dx=0;dz=0;b.hw-=dt}
  }else if(known){
   let gx=b.last.x,gz=b.last.z;if(og){gx=og[0];gz=og[1]}const ld=Math.hypot(gx-b.x,gz-b.z);
   if(SK&&b.tac=='flank'&&!b.via&&now>b.fl&&ld>25){ // flank: go around the side
    b.via={x:Math.max(-24*CK,Math.min(24*CK,b.x+(b.i%2?1:-1)*18*CK)),z:(b.z+gz)/2};b.fl=now+15}
   if(b.via){if(Math.hypot(b.via.x-b.x,b.via.z-b.z)<4)b.via=null;else{gx=b.via.x;gz=b.via.z}}
   if(SK&&b.tac=='lurk'&&b.hold>0&&ld<12){b.hold-=dt} // ambush: hold position briefly
   else{[dx,dz]=goTo(b,gx,gz)}
   if(ld<3)b.last.t=-1e9; // arrived, nobody here -> search
   // utility: grenade at last-known (super), smoke cover while advancing
   if(b.ucd<=0&&SK){
    if((D.sense||D.pro)&&b.gl>0&&now-b.last.t<3&&ld>8&&ld<30){b.gl--;botNade(b,b.last,SK.err);b.ucd=SK.ucd}
    else if(b.sm>0&&ld>18&&ld<45&&Math.random()<dt){b.sm--;botSmoke(b,Math.sin(b.ry),Math.cos(b.ry),4);b.ucd=SK.ucd}}
  }else{ // search/patrol toward the enemy side
   if(!b.pg||Math.hypot(b.pg[0]-b.x,b.pg[1]-b.z)<2.5||b.pgt<=0){
    const sg=b.team?1:-1;let p=null;
    if(!D.pro&&Math.random()<D.al){ // alert: go look where an enemy probably is (normal = rough idea, extreme = exact spot)
     let n=null,nd=1e9;for(const e of foes){const d=Math.hypot(e.x-b.x,e.z-b.z);if(d<nd){nd=d;n=e}}
     if(n){const tx=n.x+(Math.random()-.5)*2*D.se,tz=n.z+(Math.random()-.5)*2*D.se;let bs=1e9;for(const q of NAV.free){const d=Math.hypot(q[0]-tx,q[1]-tz);if(d<bs){bs=d;p=q}}}}
    if(!p)for(let k=0;k<10;k++){p=NAV.free[Math.floor(Math.random()*NAV.free.length)];if(p[1]*sg>-8&&Math.random()<.85)break}
    b.pg=p;b.pgt=D.ex?4:8}
   [dx,dz]=goTo(b,b.pg[0],b.pg[1]);sp*=D.ex?1:.85;
  }
  if(b.nest){dx=0;dz=0}
  // --- slide (hard/super): burst of speed in a locked direction; harder to hit, can shoot while sliding ---
  if(b.sl){b.sl.t+=dt;const k=Math.max(0,1-b.sl.t/SLD);dx=b.sl.dx;dz=b.sl.dz;sp=D.spd*SK.slv*Math.pow(k,1.4);if(b.sl.t>=SLD){b.sl=null;b.sc=D.sense?1.1:3.5;b.jt=0}}
  else{b.sc-=dt;
   if(SK&&!sn&&!b.nest&&!b.cl&&!b.dn&&!air&&b.sc<=0&&(dx||dz)&&(see?(bd>6&&bd<42):(known&&b.last.t>now-3))&&Math.random()<dt*SK.sl){
    const l=Math.hypot(dx,dz)||1;b.sl={t:0,dx:dx/l,dz:dz/l};sfx('slide',b.x,b.z)}}
  if(face&&(dx||dz))b.ry=Math.atan2(dx,dz);
  // --- bunny-hop (hard/super, not sniper) ---
  if(SK&&!sn&&!b.sl&&!b.nest&&!b.cl&&!b.dn&&b.y<=g0+.01&&b.jt<=0&&(see||(known&&bd<60))){b.vy=5.2;b.jt=SK.jmin+Math.random()*SK.jrng}
  if(!b.cl&&!b.dn&&!b.nest&&!b.sl&&!air)botParkour(b,dx,dz,D,dt);
  b.vy-=14*dt;b.y+=b.vy*dt;{const g1=gh(b.x+dx*sp*dt,b.z+dz*sp*dt,b.y,!(b.cl||b.y>1));if(b.y<=g1){b.y=g1;b.vy=0}}
  const spm=sp*(air?1.12:1);b.x+=dx*spm*dt;b.z+=dz*spm*dt;col(b,.5);
  // --- pusil ---
  if(see&&b.rc<=0&&bd<(wm=='kn'?2.8:sn?VR:D.ex?110:D.pro?70:45)&&b.cd<=0){
   let hp,dm,w=null;const SNS=wm=='sn'?SNP[diff]:(SK?{cd:SK.snCd,d:SK.snD}:null);
   if(wm=='kn'){b.cd=.6+Math.random()*.4;hp=Math.min(.95,D.acc+.35);dm=D.dmg*4;w='Knife'}
   else if(sn&&SNS){b.cd=SNS.cd*(.9+Math.random()*.3);hp=D.acc*.8;dm=SNS.d;w='Sniper'}
   else{b.cd=D.rate*(.7+Math.random()*.6);hp=D.ex?D.acc*Math.max(.72,1-bd/150):D.pro?D.acc*Math.max(.55,1-bd/100):D.acc*Math.max(.3,1-bd/50);dm=D.dmg}
   if(air)hp*=.75;if(b.sl)hp*=.85;if(t.cr)hp*=.55;
   hp*=1-Math.min(.3,(t.mvs||0)*.05)*(D.sense?.35:1);if((t.y||0)>gh(t.x,t.z,t.y||0)+.4)hp*=D.sense?.93:.85;
   {const k=wm=='kn'?'knife':sn?'awp':(b.team?'ak':'m4');sfx(k,b.x,b.z);fxSend({t:'bsh',x:b.x,z:b.z,k})}
   if(Math.random()<hp){if(t.id=='b'){bots[t.bi].hp-=dm;reg('B'+t.bi,'B'+b.i,w,dm)}else hurt(t.id,dm,'B'+b.i,w)}}
  // --- utility when the enemy is seen ---
  if(see&&SK&&b.ucd<=0){
   if(b.sm>0&&b.hp<50&&bd<40){b.sm--;botSmoke(b,Math.sin(b.ry),Math.cos(b.ry),3);b.rt=3.5;b.ucd=SK.ucd}
   else if(b.gl>0&&bd>8&&bd<32){b.gl--;botNade(b,t,SK.err);b.ucd=SK.ucd}}
 }
}
function botSmoke(b,sx,cz,d){const x=b.x+sx*d,z=b.z+cz*d;addSmoke(x,1.3,z);fxSend({t:'smk',x,y:1.3,z})}
function botNade(b,t,err){sfx('gl',b.x,b.z);
 const sy=1.5+(b.y||0),dx=t.x+(Math.random()-.5)*err-b.x,dz=t.z+(Math.random()-.5)*err-b.z,h=Math.hypot(dx,dz)||1,vh=18,tt=h/vh,g=10,
  v=new T.Vector3(dx/h*vh,(.9-sy+.5*g*tt*tt)/tt,dz/h*vh),m=new T.Mesh(prjGeo,mat(0x222222));
 m.position.set(b.x,sy,b.z);bg.add(m);prj.push({type:'gl',m,v,g,t:4,own:b});
 fxSend({t:'gr',x:b.x,y:sy,z:b.z,vx:v.x,vy:v.y,vz:v.z,g})}
function botBlast(p,b){ // bot grenade: damages enemies of the bot's team
 const w='Grenade',D=95,from='B'+b.i;
 if(myTeam!=b.team&&me.hp>0){const d=dmgAt(p,me.x,(lowP()?.3:.9)+(me.y||0),me.z,D);if(d>0)hurt('h',d,from,w)}
 for(const id in rp){const q=rp[id];if(q.hp>0&&q.team!=b.team){const d=dmgAt(p,q.x,(q.cr?.3:.9)+(q.y||0),q.z,D);if(d>0)hurt(id,d,from,w)}}
 bots.forEach((o,j)=>{if(o.hp>0&&o.team!=b.team){const d=dmgAt(p,o.x,.9+(o.y||0),o.z,D);if(d>0){o.hp-=d;reg('B'+j,from,w,d)}}})}
function endRound(w){ // w = winning team of this round
 if(rend)return;if(TK)return tkEnd(w<0?2:w);const fin=round>=MAXR;rend=true;if(w>=0)score[w]++;svCancel();
 conns.forEach(c=>c.open&&c.send({t:'rw',w,sc:score,r:round,fin}));roundMsg(w,fin);
 setTimeout(()=>{if(!running)return;
  if(fin){const win=score[0]==score[1]?2:score[0]>score[1]?0:1;conns.forEach(c=>c.open&&c.send({t:'end',w:win,sc:score}));endGame(win)}
  else newRound()},3000);
}
const teamOf=key=>{const e=roster().find(e=>e.key==key);return e?e.team:null};
function tkEnd(w){if(!running)return;rend=true;conns.forEach(c=>c.open&&c.send({t:'end',w,sc:score}));endGame(w)}
function tkTick(dt){if(!TK||!running||ph!=0||buy)return;
 if(me.hp<=0){tkDT+=dt;if(tkDT>3){tkDT=0;const p=spawnPos(myTeam);ffaRespawn();me.x=p[0];me.z=p[1];me.y=p[2]||0;me.top=me.y;yaw=myTeam?Math.PI:0;toast('Respawned · safe for 3s')}}else tkDT=0;
 if(!isHost)return;
 for(const b of bots)if(b.hp<=0){b.rs=(b.rs||0)+dt;if(b.rs>3){b.rs=0;const p=spawnPos(b.team);b.x=p[0];b.z=p[1];b.y=p[2]||0;b.hp=100;b.cd=1;botKit(b)}}
 for(const t of[0,1])if(score[t]>=TK)return tkEnd(t)}
function medals(w){return[myTeam,1-myTeam].map(t=>{const m=mvpOf(t),win=t==w,c=win?'#ffb800,#fff1a8,#c98a00':'#eadfae,#fffbe6,#cfc188';
 return'<div style="margin:6px;color:'+(win?'#ffd23a':'#f3e9bd')+'"><span style="display:inline-block;width:30px;height:30px;border-radius:50%;vertical-align:middle;background:linear-gradient(135deg,'+c+');color:#543;line-height:30px">★</span> '+(t==myTeam?'Team MVP':'Enemy MVP')+(win?' (winner)':'')+': '+(m?esc(m.n)+' · '+m.k+' kills':'none')+'</div>'}).join('')}
function chk(){
 if(BR||TK)return;
 if(ph!=0||rend||!running)return;
 const a=alive(0),b=alive(1);if(a&&b)return;
 endRound(a?0:1);
}


// ================= BATTLE ROYALE =================
// Free-for-all on a 300 x 300 map: you vs 1-50 bots (everybody is an enemy). A red wall closes in; last one standing wins.
const BR_TIME=1980; // 33 min: 6 zone phases x 5 min = 30:00, then 3:00 in the tiny final circle, then TIME UP
const BRZ={r:[600,400,250,150,80,35,10],wait:[240,240,240,240,240,240],shr:[60,60,60,60,60,60],dps:[1,2,4,7,10,14,18]}; // every 5 min: 4:00 wait + 1:00 closing
const brLeft=()=>{const t=Math.max(0,Math.ceil(BR_TIME-(now-brT0)));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
function startBR(guest){
 clearInterval(lobTick);mmStop();lobOn=false;lobClear();BR=true;FFA=gmode=='ffa';if(!FFA)gmode='br';if(!FFA)diff='pro'; // Battle Royale: no difficulty menu, bots are always Pro (extreme-level skill, no cheats)
 if(guest){isHost=false;rp={}}else{isHost=true;for(const id in rp){rp[id].hp=100;rp[id].ok=false;rp[id].rdy=false;rp[id].team=0}}
 rm={};brN=brClamp(brN);brPts=[];spawnProt=0;ffaShop=0;ffaDT=0;
 map=BRI;round=1;score=[0,0];rend=false;$('rm').textContent='';lastHit={};dead={};dmgBy={};ST={};klog=[];kfeed=[];kfS='';scoped=false;$('kf').textContent='';
 tm=[1,brN];fill=true;loadMap(map);clearFx();rec=[];myKiller=null;dth=null;$('kc').classList.add('h');bots=[];pv=null;me={x:0,z:0,hp:100};yaw=0;pitch=0;myTeam=0;myHero=0;closeLog();
 brZ=null;brDeadT=0;brPlace=0;brMesh=null;brMesh2=null;DT.forEach(d=>bg.remove(d.m));DT=[];$('dnm').classList.add('h');brPlaced=false;gearKept=false;inv={prim:null,armor:false,money:5000};am={};
 ['s1','s2','s3','s4','s5','s11','s12','s14','s15','s17','s21','s22','s23'].forEach(x=>$(x).classList.add('h'));mnHide();$('hud').classList.remove('h');
 CC.forEach(k=>$(k).classList.toggle('h',!touch));$('sh').classList.toggle('h',!FFA);setKnob();$('dd').textContent='';
 ph=1;buy=true;pickTeam=0;pickHero=lobHero|0;confirmed=false;heroT=(!guest&&brSq==1&&!conns.length)?9999:45;running=true;autoPick();
}
// random free spot on the map that is at least minD metres away from everybody
function brSpawn(minD){
 let best=null,bd=-1;const R=FFA?FFR:BRR;
 for(let k=0;k<50;k++){const x=(Math.random()*2-1)*(R-12),z=(Math.random()*2-1)*(R-12);if(Math.hypot(x,z)>R-14||!spawnOK(x,z,0))continue;
  let d=1e9;for(const q of brPts)d=Math.min(d,Math.hypot(q[0]-x,q[1]-z));for(const b of bots)d=Math.min(d,Math.hypot(b.x-x,b.z-z));
  if(d>=minD)return[x,z,0];if(d>bd){bd=d;best=[x,z,0]}}
 return best||[0,20,0]}
let esJt={};
function brFinalize(){esJt={};
 myTeam=0;myHero=pickHero;brPts=[];
 const p=brSpawn(0);me.x=p[0];me.z=p[1];brPlaced=true;brPts.push(p);
 for(const c of conns){const q=brSpawn(25),r=rp[c.peer];brPts.push(q);r.team=(!FFA&&r.foe)?1:0;r.x=q[0];r.z=q[1];r.sp=q}
 for(let k=0;k<(FFA?Math.max(0,brN-1-conns.length):brN);k++){const s0=FFA?brSpawn(20):[5000,5000],t=Math.random()<.5?0:1,hh=Math.floor(Math.random()*HERO[t].length);
  const b=botKit({i:k,team:1,hero:hh,mt:t,m:soldier(t,hh,{i:k}),x:s0[0],z:s0[1],y:0,ry:Math.random()*6.28,hp:100,cd:1+Math.random()});
  b.tg=null;b.lm=null;b.sx=Math.random()<.5?1:-1;b.sT=1+Math.random()*2;b.stk=0;b.sx2=1;b.px=b.x;b.pz=b.z;b.pt2=Math.random()*.5;b.m4=Math.random()<.5;if(!FFA){b.pl=1;b.es=Math.floor(k/3);b.jt=esJt[b.es]!=null?esJt[b.es]+Math.random()*1.5:(esJt[b.es]=2+Math.random()*(PLT-5))}bots.push(b)}
  if(!FFA){const nf=Math.max(0,brSq-1-conns.filter(c=>!rp[c.peer].foe).length);for(let q=0;q<nf;q++){const hh=Math.floor(Math.random()*HERO[0].length),ix=bots.length,   b=botKit({i:ix,team:0,hero:hh,mt:0,m:soldier(0,hh,{i:ix}),x:5000,z:5000,y:0,ry:Math.random()*6.28,hp:100,cd:1+Math.random()});   b.tg=null;b.lm=null;b.sx=Math.random()<.5?1:-1;b.sT=1+Math.random()*2;b.stk=0;b.sx2=1;b.px=b.x;b.pz=b.z;b.pt2=Math.random()*.5;b.m4=Math.random()<.5;b.pl=1;b.jt=0;b.gun=0;b.ox=(Math.random()-.5)*16;b.oz=(Math.random()-.5)*16;bots.push(b)}}
 if(FFA){conns.forEach(c=>c.send({t:'shop',team:0,sp:rp[c.peer].sp}));toShop(0);yaw=Math.random()*6.28}
 else{conns.forEach(c=>c.send({t:'shop',team:rp[c.peer].team|0,sp:rp[c.peer].sp,ns:1}));brNoShop()}
}
// Battle Royale: no shop, no gun. You jump with empty hands (knife only) and find every weapon on the ground.
function brNoShop(){
 myTeam=0;ug=0;ugT=0;me.vy=0;me.pr=0;me.sl=null;me.am=null;me.slc=0;yaw=Math.random()*6.28;
 $('s7').classList.add('h');pv&&bg.remove(pv);pv=null;$('s6').classList.add('h');
 inv={prim:null,armor:false,money:0,gl:0,sm:0};am={};cur=FFA?0:2;rl=0;buy=true;ph=2;buyT=0;wDis=-1;wCand=-1;wHint=0;setGun();
 if(isHost){hostRdy=true;endBuy()}}
// ---- the closing zone ----
function brPick(){const Z=brZ,nr=BRZ.r[Z.i+1];if(nr==null){Z.nr=null;return}
 const a=Math.random()*6.283,d=Math.random()*Math.max(0,Z.r-nr)*.85;Z.nx=Z.cx+Math.cos(a)*d;Z.nz=Z.cz+Math.sin(a)*d;Z.nr=nr}
function brBegin(){
 brT0=now;brZ=FFA?{i:2,cx:0,cz:0,r:FFR,st:'final',t:0,sx:0,sz:0,sr:0,nx:0,nz:0,nr:null}:{i:0,cx:0,cz:0,r:BRZ.r[0],st:'wait',t:BRZ.wait[0],sx:0,sz:0,sr:0,nx:0,nz:0,nr:null};if(!FFA)brPick();spawnProt=now+3;ffaShop=now+8;
 const mk=(c,o)=>{const m=new T.Mesh(new T.CylinderGeometry(1,1,60,64,1,true),new T.MeshBasicMaterial({color:c,transparent:true,opacity:o,side:T.DoubleSide,depthWrite:false,fog:false}));m.position.y=30;bg.add(m);return m};
 brMesh=mk(0xff2a2a,.22);brMesh2=mk(0xffffff,.12);mkExtras();
}
function brTick(dt){
 const Z=brZ;if(!Z||!running)return;
 if(Z.st=='wait'){Z.t-=dt;if(Z.t<=0){if(Z.nr==null)Z.st='final';else{Z.st='shrink';Z.t=BRZ.shr[Z.i];Z.sx=Z.cx;Z.sz=Z.cz;Z.sr=Z.r}}}
 else if(Z.st=='shrink'){Z.t-=dt;const dur=BRZ.shr[Z.i],k=Math.max(0,Math.min(1,1-Z.t/dur));
  Z.cx=Z.sx+(Z.nx-Z.sx)*k;Z.cz=Z.sz+(Z.nz-Z.sz)*k;Z.r=Z.sr+(Z.nr-Z.sr)*k;
  if(Z.t<=0){Z.cx=Z.nx;Z.cz=Z.nz;Z.r=Z.nr;Z.i++;if(BRZ.r[Z.i+1]==null){Z.st='final';Z.nr=null}else{Z.st='wait';Z.t=BRZ.wait[Z.i];brPick()}}}
 if(brMesh){brMesh.position.set(Z.cx,30,Z.cz);brMesh.scale.set(Z.r,1,Z.r)}
 if(brMesh2){brMesh2.visible=Z.nr!=null&&Z.st!='final';if(brMesh2.visible){brMesh2.position.set(Z.nx,30,Z.nz);brMesh2.scale.set(Z.nr,1,Z.nr)}}
 // damage outside the circle (hurts you and the bots)
 const dm=BRZ.dps[Math.min(Z.i,BRZ.dps.length-1)]*dt,out=(x,z)=>Math.hypot(x-Z.cx,z-Z.cz)>Z.r;
 if(me.hp>0&&out(me.x,me.z)){me.hp-=dm;flash=Math.max(flash,.3);if(now-brHs>1){brHs=now;sfx('hurt')}
  if(me.hp<=0&&!lastHit.H&&!dead.H){dead.H=1;emitKill(null,'H','Zone')}}
 for(const b of bots)if(b.hp>0&&!b.pl&&out(b.x,b.z)){b.hp-=dm;const key='B'+b.i;if(b.hp<=0&&!lastHit[key]&&!dead[key]){dead[key]=1;emitKill(null,key,'Zone')}}
 if(FFA){ffaTick(dt);return}
 // win / lose
 const al=bots.filter(b=>b.hp>0&&b.team==1).length,alH=(me.hp>0?1:0)+Object.values(rp).filter(p=>p.hp>0).length+bots.filter(b=>b.hp>0&&b.team==0).length;
 if(alH>0&&al>0&&now-brT0>=BR_TIME){brTimeUp();return}
 if(alH==0){if(!brDeadT){brDeadT=now;brPlace=Math.max(1,al+1)}
  if(now-brDeadT>(conns.length?2.5:8)||(!conns.length&&dth&&dth.mode=='sp'&&now-brDeadT>1.2)){conns.forEach(c=>c.open&&c.send({t:'brend',win:0,pl:brPlace}));brEnd(false)}}
 else if(al==0){conns.forEach(c=>c.open&&c.send({t:'brend',win:1}));brEnd(true)}
}
// 15:00 reached: humans win if nobody alive has more kills than the best living human; place = 1 + bots with more kills
function brTimeUp(){
 const hk=[];if(me.hp>0)hk.push(sv(selfK()).k);for(const id in rp)if(rp[id].hp>0)hk.push(sv('P'+id).k);
 const best=Math.max(...hk),better=bots.filter(b=>b.hp>0&&sv('B'+b.i).k>best).length,win=better==0;brPlace=better+1;
 conns.forEach(c=>c.open&&c.send({t:'brend',win:win?1:0,pl:brPlace,tu:1}));brEnd(win,1)}
function brGuest(dt){const Z=brZ;if(!Z||!running)return;
 if(brMesh){brMesh.position.set(Z.cx,30,Z.cz);brMesh.scale.set(Z.r,1,Z.r)}
 if(brMesh2){brMesh2.visible=Z.nr!=null&&Z.st!='final';if(brMesh2.visible){brMesh2.position.set(Z.nx,30,Z.nz);brMesh2.scale.set(Z.nr,1,Z.nr)}}
 if(!buy&&me.hp>0&&Math.hypot(me.x-Z.cx,me.z-Z.cz)>Z.r){me.hp-=BRZ.dps[Math.min(Z.i,BRZ.dps.length-1)]*dt;flash=Math.max(flash,.3);if(now-brHs>1){brHs=now;sfx('hurt')}}}
function brHud(){
 if(FFA)return ffaHud();
 const Z=brZ,al=bots.filter(b=>b.hp>0).length+(me.hp>0?1:0)+Object.values(rp).filter(p=>p.hp>0).length;
 if(!Z)return'🪂 Drop zone · 👥 '+al+' · ⏳ '+Math.floor(BR_TIME/60)+':'+String(BR_TIME%60).padStart(2,'0');
 const tx=Z.nr!=null?Z.nx:Z.cx,tz=Z.nr!=null?Z.nz:Z.cz,vx=tx-me.x,vz=tz-me.z,out=Math.hypot(me.x-Z.cx,me.z-Z.cz)>Z.r;
 const fw=-vx*Math.sin(yaw)-vz*Math.cos(yaw),rg=vx*Math.cos(yaw)-vz*Math.sin(yaw),ar=['⬆','↗','➡','↘','⬇','↙','⬅','↖'][((Math.round(Math.atan2(rg,fw)/(Math.PI/4))%8)+8)%8];
 const st=Z.st=='wait'?'⏱ '+Math.ceil(Z.t)+'s':Z.st=='shrink'?'⚠ SHRINKING':'🔴 FINAL';
 return'👥 '+al+' alive · ⏳ '+brLeft()+(out?' · ☠ OUTSIDE ZONE':'')+'\n'+ar+' safe '+Math.round(Math.hypot(vx,vz))+'m · '+st}
// ---- FREE FOR ALL (free for all): die -> respawn in a safe spot; first to FFK kills is the MVP (top 1) ----
const ffaRows=()=>sbRows().sort((a,b)=>b.k-a.k||a.d-b.d),ffaName=n=>String(n).replace(/^(🔵|🔴)/,'');
function ffaHud(){const R=ffaRows(),i=R.findIndex(r=>r.key==selfK())+1;return'🔫 '+sv(selfK()).k+'/'+FFK+' kills · #'+(i||R.length)+' of '+R.length+(me.hp<=0?'\n☠ respawning...':'')}
function ffaSpawn(skip){ // safest random spot: far from every living enemy and out of their sight
 const F=[];for(const o of [me,...Object.values(rp),...bots])if(o!==skip&&o.hp>0)F.push(o);
 let best=null,bd=-1e9;
 for(let k=0;k<60;k++){const a=Math.random()*6.283,r=Math.sqrt(Math.random())*(FFR-14),x=Math.cos(a)*r,z=Math.sin(a)*r;if(!spawnOK(x,z,0))continue;
  let d=1e9,seen=false;for(const o of F){const dd=Math.hypot(o.x-x,o.z-z);if(dd<d)d=dd;if(!seen&&dd<70&&los(new T.Vector3(x,1.5,z),new T.Vector3(o.x,(o.y||0)+1.5,o.z)))seen=true}
  const sc=Math.min(d,80)-(seen?1000:0);if(sc>bd){bd=sc;best=[x,z]}}
 return best||[0,0]}
function ffaRespawn(){const p=ffaSpawn(me);me.x=p[0];me.z=p[1];me.y=0;me.vy=0;me.chute=false;me.fell=null;me.zp=null;me.cl=null;me.sl=null;me.pr=false;me.hp=100;rl=0;fcd=0;scoped=false;
 for(const k in am)if(WD[k]&&!WD[k].knife)am[k]={m:WD[k].mag,r:WD[k].res};
 if(cheat)cheatApply();ug=0;ugT=0;yaw=Math.atan2(p[0],p[1]);pitch=0;spawnProt=now+3;ffaShop=now+7;endDeath();toast('🔫 Respawned · safe for 3s')}
function ffaTick(dt){ // host only
 for(const b of bots)if(b.hp<=0){b.rs=(b.rs||0)+dt;if(b.rs>3){b.rs=0;const p=ffaSpawn(b);b.x=p[0];b.z=p[1];b.y=0;b.hp=100;b.tg=null;b.cd=1;b.stk=0;b.px=b.x;b.pz=b.z;b.sl=null}}
 for(const k in ST)if(ST[k].k>=FFK){conns.forEach(c=>c.open&&c.send({t:'ffaend'}));ffaEnd();return}}
function ffaEnd(){
 if(!running)return;running=false;document.exitPointerLock&&document.exitPointerLock();closeP();closeShop();if(editing)endEdit();endDeath();
 $('hud').classList.add('h');scoped=false;cam.fov=75;cam.updateProjectionMatrix();
 const R=ffaRows(),w=R[0],mine=R.findIndex(r=>r.key==selfK())+1;
 $('ov').innerHTML=(mine==1?'🏆 YOU ARE THE MVP!':'🏁 Game over')+'<br><small>You placed #'+mine+' of '+R.length+' · '+sv(selfK()).k+' kills</small>';
 $('mv4').textContent=w?'🥇 MVP (Top 1): '+ffaName(w.n)+' · '+w.k+' kills':'';
 const el=$('sb4');el.textContent='';el.className='sb';const c=document.createElement('div');c.className='tm';
 const hd=document.createElement('div');hd.className='th';hd.textContent='🏅 Top 10';c.appendChild(hd);
 const add=(a,cls)=>{const r=document.createElement('div');r.className='row '+cls;a.forEach(v=>{const x=document.createElement('span');x.textContent=v;r.appendChild(x)});c.appendChild(r)};
 add(['Player','K','A','D'],'hd');
 R.slice(0,10).forEach((r,i)=>add([(i==0?'🥇 ':i==1?'🥈 ':i==2?'🥉 ':'#'+(i+1)+' ')+ffaName(r.n),r.k,r.a,r.d],r.key==selfK()?'me':''));
 el.appendChild(c);show('s4')}
const ffb=document.createElement('div');ffb.id='ffb';$('hud').appendChild(ffb);
function ffaLoop(dt){
 if(FFA&&running&&ph==0){
  if(me.hp<=0){ffaDT+=dt;if(ffaDT>3){ffaDT=0;ffaRespawn()}}else ffaDT=0;
  ffaLbT-=dt;if(ffaLbT<=0){ffaLbT=.5;const me_=selfK();ffb.textContent='🏆 TOP 10 · first to '+FFK+'\n'+ffaRows().slice(0,10).map((r,i)=>(r.key==me_?'▶':' ')+(i+1)+'. '+ffaName(r.n).slice(0,10)+' '+r.k).join('\n');ffb.style.display='block'}}
 else ffb.style.display='none'}
function brEnd(win,tu){
 if(!running)return;running=false;document.exitPointerLock&&document.exitPointerLock();closeP();closeShop();if(editing)endEdit();endDeath();
 $('hud').classList.add('h');scoped=false;cam.fov=75;cam.updateProjectionMatrix();
 const k=sv(selfK()).k,sec=Math.round(now-brT0),tt=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
 $('ov').innerHTML=(tu?(win?'⏰ TIME UP · 🏆 YOU WIN!':'⏰ TIME UP · You placed #'+brPlace+' of '+(brN+1)):(win?'🏆 WINNER! LAST ONE STANDING':'💀 You placed #'+brPlace+' of '+(brN+1)))+'<br><small>'+k+' kills · survived '+tt+'</small>';
 $('mv4').textContent=win?(tu?'15 minutes up · you were the best one left!':'You beat all '+brN+' enemies!'):'';
 const el=$('sb4');el.textContent='';el.className='sb';const c=document.createElement('div');c.className='tm';
 const hd=document.createElement('div');hd.className='th';hd.textContent='🏅 Top fighters';c.appendChild(hd);
 const add=(a,cls)=>{const r=document.createElement('div');r.className='row '+cls;a.forEach(v=>{const x=document.createElement('span');x.textContent=v;r.appendChild(x)});c.appendChild(r)};
 add(['Player','K','A','D'],'hd');
 const keys=new Set(Object.keys(ST));keys.add(selfK());
 [...keys].map(q=>({q,n:nm(q).replace(/^(🔵|🔴)/,''),...sv(q)})).sort((a,b)=>b.k-a.k||a.d-b.d).slice(0,8).forEach(r=>add([r.n,r.k,r.a,r.d],r.q==selfK()?'me':''));
 el.appendChild(c);show('s4')}
// ---- bots: everyone fights everyone ----
const NZ=[];function noise(x,z,src){NZ.push({x,z,t:now,s:src});if(NZ.length>40)NZ.shift()}
const bEnt=m=>m===-1?me:typeof m=='string'?rp[m.slice(1)]:bots[m];
function brBots(dt){
 const D=DF[diff],Z=brZ;if(!Z)return;
 const VR=Math.min(D.vis,D.ex?200:D.pro?105:wm=='sn'?90:70),SNP={normal:{cd:3,d:70},hard:{cd:2.2,d:85},super:{cd:1.5,d:100},pro:{cd:1.2,d:95},extreme:{cd:.9,d:100}},act=bots.filter(b=>b.hp>0);
 for(const v of V)if(v.bot&&(v.bot.hp<=0||v.dead||v.bot.dn))botLeave(v.bot,v,v.bot.hp<=0);
 for(const b of bots){const q=b.vp;if(!q)continue;const v=q.v;if(b.hp<=0||b.dn||v.dead||b.pl||b.air){botUnride(b,b.hp<=0||v.dead);continue}
  q.t+=dt;q.nd=v.d?0:q.nd+dt;q.id=Math.abs(v.v)<1.5?q.id+dt:0;const withMe=me.vh===v||(me.ps&&me.ps.v===v);
  if(q.nd>1.5||q.t>150||(q.id>6&&!withMe)||(q.id>12))botUnride(b)}
 const hum=[];if(me.hp>0&&!me.pl&&!GHOST()&&(me.y||0)<60)hum.push({m:-1,e:me});for(const id in rp)if(rp[id].hp>0&&!rp[id].gh&&(rp[id].y||0)<60)hum.push({m:'p'+id,e:rp[id]});const pt=now-brT0;
 for(const b of act){
  if(b.pl){if(b.team==0){if(me.pl||pt<2)continue}else if(pt<b.jt)continue;b.pl=0;b.air=1;const q=planeAt(pt);b.x=q[0];b.z=q[1];b.y=PLH;b.vy=0;b.ld=b.team==0?[me.x+b.ox,me.z+b.oz]:sqLand(b);b.tg=null}
  if(b.air){if(b.team==0)b.ld=[me.x+b.ox,me.z+b.oz];botAir(b,dt);continue}
  if(b.dn)continue; // knocked down: lies still
  b.cd-=dt;b.ucd-=dt;b.vt-=dt;b.pgt-=dt;b.rc-=dt;b.sT-=dt;b.pt2-=dt;if(D.ex)b.ht=(b.ht==null?12:b.ht)-dt; // extreme: loots ~12s after landing, then hunts
  // (removed: free gun after 40s) bots must loot a gun like everyone else
  // --- look around (staggered): nearest enemies first, line of sight on the closest few ---
  if(b.vt<=0){b.vt=.25+Math.random()*.15;const cand=[];
   for(const h of hum)if(b.team!=0||(h.e!==me&&h.e.team==1)){const d=Math.hypot(h.e.x-b.x,h.e.z-b.z);if(d<VR)cand.push({d:d*(D.ex?.35:1),m:h.m})}
   for(const o of act)if(o!==b&&!o.pl&&!o.air&&!(b.team==0&&o.team==0)&&!(b.es!=null&&o.es===b.es)){const d=Math.hypot(o.x-b.x,o.z-b.z);if(d<VR&&(!D.ex||b.team==0||d<25))cand.push({d,m:o.i})}
   cand.sort((p,q)=>p.d-q.d);let f=null;const bp=new T.Vector3(b.x,1.5+(b.y||0),b.z);
   for(let k=0;k<Math.min(3,cand.length);k++){const c=cand[k],e=bEnt(c.m),tp=new T.Vector3(e.x,1.4+(e.y||0),e.z);if(D.ex||(los(bp,tp)&&!inSmoke(bp,tp))){f=c;break}}
   if(f){const e=bEnt(f.m);if(!b.tg||b.tg.m!==f.m)b.rc=(b.amb>now?.02:D.react*(.7+Math.random()*.6));b.tg={m:f.m};b.lm={x:e.x,z:e.z,t:now}}else{if(b.tg&&D.sk&&b.lm&&Math.random()<(D.pro?.9:.65))b.amb=now+(D.pro?3.5:2.5)+Math.random()*3.5;b.tg=null}
   if(D.pro&&!f&&!b.tg){ // PRO: listens to gunshots (no wall-hack) -> third-party / ambush the fight
    let hn=null,hd=1e9;for(const n of NZ){if(now-n.t>7||n.s==='B'+b.i)continue;const sb=n.s[0]=='B'?bots[+n.s.slice(1)]:null;if(b.team==0&&sb&&sb.team==0)continue;const d=Math.hypot(n.x-b.x,n.z-b.z);if(d<95&&d>6&&d<hd){hd=d;hn=n}}
    if(hn)b.hr={x:hn.x,z:hn.z,t:hn.t}}}  // lost sight: sometimes hold still and wait in ambush
  let t=null,bd=1e9;
  if(b.tg){const e=bEnt(b.tg.m);if(e&&e.hp>0&&!(e===me?GHOST():e.gh)){t=e;bd=Math.hypot(e.x-b.x,e.z-b.z)}else b.tg=null}
  if(b.vh){botDrive(b,dt,t,bd,hum);continue}
  if(b.vp){botPass(b,dt,t,bd);continue}
  // --- where to go ---
  const nv=(x,z)=>{const l=Math.hypot(x,z)||1;return[x/l,z/l]};
  let dx=0,dz=0,sp=D.spd;
  let vs=null;if(!t&&!b.rv&&!(b.amb>now))vs=botSeekSeat(b,dt,nv)||botSeekVeh(b,dt,hum,Z,nv);
  const tx=Z.nr!=null?Z.nx:Z.cx,tz=Z.nr!=null?Z.nz:Z.cz,tr=Z.nr!=null?Z.nr:Z.r;
  const outNow=Math.hypot(b.x-Z.cx,b.z-Z.cz)>Z.r-4,outNext=(Z.st!='wait'||Z.t<10)&&Math.hypot(b.x-tx,b.z-tz)>tr-6;
  if(vs){[dx,dz]=vs;sp*=1.3}
  else if(outNow||(outNext&&!(t&&bd<16))){if(b.cs>=2){b.cs=4;bClimb(b,dt);[dx,dz]=b.cm||[0,0]}else{[dx,dz]=nv(tx-b.x,tz-b.z)}sp*=outNow?1.25:1.1}
  else if(b.rv){const rd=Math.hypot(b.rv.x-b.x,b.rv.z-b.z);if(rd>1.6){[dx,dz]=nv(b.rv.x-b.x,b.rv.z-b.z);sp*=1.35}else{dx=0;dz=0}  // run to heal / revive a squad mate
   if(D.pro&&b.sm>0&&b.ucd<=0&&rd<5){let en=null,ed=1e9;for(const o of act)if(o.team!=0&&!o.pl&&!o.air){const d=Math.hypot(o.x-b.x,o.z-b.z);if(d<ed){ed=d;en=o}}for(const h of hum)if(h.e!==me){const d=Math.hypot(h.e.x-b.x,h.e.z-b.z);if(d<ed){ed=d;en=h.e}}if(en&&ed<45){b.sm--;botSmoke(b,Math.sin(Math.atan2(en.x-b.x,en.z-b.z)),Math.cos(Math.atan2(en.x-b.x,en.z-b.z)),3);b.ucd=D.sk.ucd}}} // pro: smoke cover while reviving
  else if(t){
   const sn=b.role=='sn'||wm=='sn';
   if(wm=='kn'){[dx,dz]=nv(t.x-b.x,t.z-b.z);sp*=1.2}
   else if(!sn&&bd>22){[dx,dz]=nv(t.x-b.x,t.z-b.z)}
   else if(bd<8&&!sn){[dx,dz]=nv(b.x-t.x,b.z-t.z);sp*=.8}
   else{if(b.sT<=0){b.sT=1+Math.random()*1.8;b.sx=-b.sx}const v=nv(t.x-b.x,t.z-b.z);dx=-v[1]*b.sx;dz=v[0]*b.sx;sp*=.7}
  }else if(D.pro&&b.team==0&&me.hp>0&&(()=>{const lh=lastHit['H'];if(!lh||!lh.a||now-(b.bk||0)<4)return false;const ke=lh.a[0]=='B'?bots[+lh.a.slice(1)]:null;if(!ke||ke.hp<=0||ke.team==0||Math.hypot(ke.x-me.x,ke.z-me.z)>70)return false;b.bk=now;b.lm={x:ke.x,z:ke.z,t:now};return true})()){[dx,dz]=nv(b.lm.x-b.x,b.lm.z-b.z);sp*=1.25}  // pro squad: back up the player, go for whoever shot him
  else if(b.amb>now&&b.lm){dx=0;dz=0}  /* AMBUSH: stand still, gun up, wait for the enemy */ else if(b.lm&&now-b.lm.t<(D.pro?10:8)){[dx,dz]=nv(b.lm.x-b.x,b.lm.z-b.z);if(Math.hypot(b.lm.x-b.x,b.lm.z-b.z)<3)b.lm=null}
  else if(D.pro&&b.hr&&now-b.hr.t<10&&b.gun){const hd=Math.hypot(b.hr.x-b.x,b.hr.z-b.z);if(hd>24){[dx,dz]=nv(b.hr.x-b.x,b.hr.z-b.z);sp*=1.2}else{b.amb=now+4+Math.random()*4;b.lm={x:b.hr.x,z:b.hr.z,t:now};b.hr=null;dx=0;dz=0}}  // PRO: closes in to ~24 m of the gunfight, then holds a ambush and waits
  else if(b.team==0&&me.hp>0&&Math.hypot(me.x-b.x,me.z-b.z)>12){[dx,dz]=nv(me.x-b.x,me.z-b.z);sp*=1.1}  // stay with your squad
  else if(D.ex&&b.team!=0&&b.ht<=0&&b.gun&&hum.length){ // EXTREME: knows where every player is (ESP) and goes after the nearest one, even up the stairs
   let hn=null,hd=1e9;for(const h of hum){const d=Math.hypot(h.e.x-b.x,h.e.z-b.z);if(d<hd){hd=d;hn=h.e}}
   b.lt={x:hn.x,z:hn.z,y:hn.y||0,on:1,k:'hunt'};b.ltt=0;if(b.cs==3&&Math.abs((hn.y||0)-(b.y||0))>2.5)b.cs=4;
   if(b.cs&&b.cs!=3&&bClimb(b,dt)){[dx,dz]=b.cm;sp*=1.3}
   else if(hd<14&&Math.abs((hn.y||0)-(b.y||0))<2.5){[dx,dz]=nv(hn.x-b.x,hn.z-b.z);sp*=1.2}
   else if(botLoot(b,dt)){[dx,dz]=b.cm;sp*=1.25}
   else{[dx,dz]=nv(hn.x-b.x,hn.z-b.z);sp*=1.2}}
  else if(botLoot(b,dt)){[dx,dz]=b.cm;sp*=D.ex?1.35:D.pro?1.25:.95}
  else if(bClimb(b,dt)){[dx,dz]=b.cm;sp*=.95}
  else{
   if(!b.pg||Math.hypot(b.pg[0]-b.x,b.pg[1]-b.z)<3||b.pgt<=0){
    b.pg=null;
    if(!D.pro&&(FFA||b.gun)&&b.team!=0&&hum.length&&Math.random()<D.al){ // alert: go look for a player (normal = rough idea, extreme = exact)
     let hn=null,hd=1e9;for(const h of hum){const d=Math.hypot(h.e.x-b.x,h.e.z-b.z);if(d<hd){hd=d;hn=h.e}}
     const x=hn.x+(Math.random()-.5)*2*D.se,z=hn.z+(Math.random()-.5)*2*D.se;
     if(Math.hypot(x-Z.cx,z-Z.cz)<Z.r-6&&Math.abs(x)<BRR-5&&Math.abs(z)<BRR-5)b.pg=[x,z]}
    if(D.pro&&b.gun&&Math.random()<.65){const a=Math.random()*6.283,d=Math.random()*Math.max(8,tr*.55),x=tx+Math.cos(a)*d,z=tz+Math.sin(a)*d;if(Math.abs(x)<BRR-5&&Math.abs(z)<BRR-5)b.pg=[x,z]} // pro knows everyone ends up in the circle
    for(let k=0;k<8&&!b.pg;k++){const a=Math.random()*6.283,d=15+Math.random()*50,x=b.x+Math.cos(a)*d,z=b.z+Math.sin(a)*d;
     if(Math.hypot(x-Z.cx,z-Z.cz)<Math.max(6,Z.r-8)&&Math.abs(x)<BRR-5&&Math.abs(z)<BRR-5)b.pg=[x,z]}
    if(!b.pg)b.pg=[Z.cx,Z.cz];b.pgt=D.ex?5:10}
   [dx,dz]=nv(b.pg[0]-b.x,b.pg[1]-b.z);sp*=.85}
  // --- stuck on a wall? slide sideways for a moment ---
  if(b.pt2<=0){b.pt2=.5;const mv=Math.hypot(b.x-b.px,b.z-b.pz);if((dx||dz)&&mv<sp*.12){b.stk=1.1;b.sx2=Math.random()<.5?1:-1;b.pg=null}b.px=b.x;b.pz=b.z}
  if(b.stk>0){b.stk-=dt;const ox=dx,oz=dz;dx=-oz*b.sx2;dz=ox*b.sx2}
  if(dx||dz){b.x+=dx*sp*dt;b.z+=dz*sp*dt;col(b,.5)}
  if((!b.cs||b.cs==3)&&(b.vy||0)<=.5&&(dx||dz))botParkour(b,dx,dz,D,dt);
  {b.vy=(b.vy||0)-14*dt;if(b.vy<-7)b.vy=-3.2;b.y=(b.y||0)+b.vy*dt;const g0=gh(b.x,b.z,b.y,false);if(b.y<=g0){b.y=g0;b.vy=0}} // stairs, floors, drops
  botGrab(b);
  if(t)b.ry=Math.atan2(t.x-b.x,t.z-b.z);else if(b.amb>now&&b.lm)b.ry=Math.atan2(b.lm.x-b.x,b.lm.z-b.z);else if(dx||dz)b.ry=Math.atan2(dx,dz);
  // --- shoot ---
  if(t&&(FFA||b.gun||wm=='kn')&&b.rc<=0&&b.cd<=0&&bd<(wm=='kn'?2.8:D.ex?110:Math.min(VR,wm=='sn'?90:D.pro?85:60))){
   let hp,dm,w,k;
   if(wm=='kn'){b.cd=.6+Math.random()*.4;hp=Math.min(.95,D.acc+.35);dm=D.dmg*4;w='Knife';k='knife'}
   else if(wm=='sn'){const S=SNP[diff];b.cd=S.cd*(.9+Math.random()*.3);hp=D.acc*.8;dm=S.d;w='Sniper';k='awp'}
   else if(b.role=='sn'&&D.sk){b.cd=D.sk.snCd*(.9+Math.random()*.3);hp=D.acc*.7;dm=Math.min(D.sk.snD,65);w='Sniper';k='awp'}
   else{b.cd=D.rate*(.7+Math.random()*.6);hp=D.ex?D.acc*Math.max(.7,1-bd/150):D.pro?D.acc*Math.max(.5,1-bd/120):D.acc*Math.max(.25,1-bd/55);dm=D.dmg;w=null;k=b.m4?'m4':'ak'}
   if((t===me&&me.pr)||(t!==me&&t.cr))hp*=D.ex?.85:D.pro?.78:.6;
   sfx(k,b.x,b.z);if(wm!='kn')noise(b.x,b.z,'B'+b.i);
   if(Math.random()<hp){if(t===me)hurt('h',dm,'B'+b.i,w);else if(t.i==null){const pid=Object.keys(rp).find(q=>rp[q]===t);if(pid)hurt(pid,dm,'B'+b.i,w)}else{t.hp-=dm;reg('B'+t.i,'B'+b.i,w,dm)}}}
  // --- tricks: grenade / smoke ---
  if(t&&D.sk&&b.gun&&b.ucd<=0&&wm=='all'){
   if(b.sm>0&&b.hp<50&&bd<40){b.sm--;botSmoke(b,Math.sin(b.ry),Math.cos(b.ry),3);b.ucd=D.sk.ucd}
   else if(b.gl>0&&bd>8&&bd<32){b.gl--;botNade(b,t,D.sk.err);b.ucd=D.sk.ucd}}
 }
}

// ---------- weapons & shop ----------
const wp=()=>cur==3&&cheat?WD.kriss:cur==4&&cheat?WD.cpist:cur==2?WD.knife:cur==5&&inv.sec?WD[inv.sec]:cur==1&&inv.prim?WD[inv.prim]:(BR&&!FFA)?WD.knife:WD[myTeam?'glock':'usp']; // BR: 2 weapon slots (1 = inv.prim, 2 = inv.sec), no free pistol
const WK=()=>cur==5&&inv.sec?inv.sec+'2':wp().id; // ammo key per slot (so 2 of the same gun keep their own bullets)
const WA=()=>am[WK()]||(am[WK()]={m:wp().mag,r:wp().res});
const two=()=>BR&&!FFA,freeSlot=()=>!inv.prim||(two()&&!inv.sec),wTgtId=()=>cur==5&&inv.sec?inv.sec:inv.prim,gunBack=()=>inv.prim?1:(two()&&inv.sec)?5:two()?2:0;
function reload(){const W=wp(),a=WA();if(rl>0||a.m>=W.mag)return;if(a.r<=0){if(BR&&!W.knife&&(me.ap||0)>0){me.ap--;a.r=W.res;toast('🔫 Ammo pack used',1.2)}else return}rl=W.rt;scoped=false;sfx('reload')}
function setCur(c){if(c==3||c==4){if(!cheat)return}else if(wm=='kn'||(BR&&!FFA&&c==0))c=2;if(c==1&&!inv.prim)return;if(c==5&&!(inv.sec&&two()))return;if(cur!=c)sfx('swap');cur=c;rl=0;scoped=false;setGun()}
const swap=()=>{const o=(wm=='kn'?[2]:BR&&!FFA?(inv.prim?[1]:[]).concat(inv.sec?[5]:[],[2]):(inv.prim?[1,0,2]:[0,2])).concat(cheat?[3,4]:[]);setCur(o[(o.indexOf(cur)+1)%o.length])};
function setGun(){
 const W=wp(),G=GP[W.id];gun.clear();gun.userData.glow=null;
 const SK=curSkin(W.id),gl=[],CZ=Math.PI/2,P0=G.p[0],kn=!!W.knife;
 const add=(g,m,x,y,z,rx)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);if(rx)o.rotation.x=rx;gun.add(o);return o},
  bx=(w,h,d)=>new T.BoxGeometry(w,h,d),cy=(a,b,l,n)=>new T.CylinderGeometry(a,b,l,n||14);
 const DK=gm(0x18181a,.85,.32),RL=gm(0x26262a,.8,.4),BK=gm(0x070707,.4,.6,.3),GLASS=new T.MeshStandardMaterial({color:0x1a2f55,metalness:1,roughness:.04,envMap:GENV,envMapIntensity:1.4,emissive:0x081428});
 const hasScope=G.p.some(q=>q[6]==0x111111&&q[0]>=.05&&q[2]>=.25);let barrel=null;
 G.p.forEach(([w,h,d,x,y,z,c,rx],i)=>{let mt=gunMat(c);
  if(SK&&!kn||SK&&i==0){const col=i==0||SK.g?SK.c:dk2(SK.c,.55);mt=new T.MeshStandardMaterial({color:col,metalness:.7,roughness:.35,envMap:GENV,envMapIntensity:.9});if(SK.g){mt.emissive=new T.Color(SK.c);mt.emissiveIntensity=.7;gl.push(mt)}}
  if(c==0x111111&&d>=.2&&w<=.036){ // round barrel + flash hider
   add(cy(w*.46,w*.5,d,16),mt,x,y,z,CZ);barrel=barrel||[x,y,z,d,w];
   add(cy(w*.68,w*.68,.075,14),DK,x,y,z-d/2+.005,CZ);add(cy(w*.3,w*.3,.08,10),BK,x,y,z-d/2-.004,CZ);
   add(cy(w*.75,w*.75,.012,14),RL,x,y,z-d/2+.045,CZ);
  }else if(c==0x111111&&w>=.05&&d>=.25){ // scope
   add(cy(.025,.025,d,18),mt,x,y,z,CZ);
   add(cy(.034,.027,.07,18),mt,x,y,z-d/2+.02,CZ);add(cy(.03,.026,.06,18),mt,x,y,z+d/2-.01,CZ);
   add(cy(.03,.03,.004,18),GLASS,x,y,z-d/2-.016,CZ);add(cy(.022,.022,.004,18),GLASS,x,y,z+d/2+.021,CZ);
   add(cy(.011,.011,.03,10),RL,x,y+.03,z);add(cy(.011,.011,.03,10),RL,x+.03,y,z,CZ).rotation.z=CZ;
   [-.09,.09].forEach(o=>add(bx(.03,.034,.035),RL,x,y-.026,z+o));
  }else add(bx(w,h,d),mt,x,y,z,rx)});
 if(!kn){const [w,h,d,x,y,z]=P0,top=y+h/2,pist=W.id=='usp'||W.id=='glock';
  // top rail with ribs / pistol slide serrations
  if(!pist){add(bx(w*.5,.011,d*.92),RL,x,top+.0055,z);const n=Math.min(9,Math.floor(d/.05));for(let k=0;k<n;k++)add(bx(w*.5,.016,.013),DK,x,top+.008,z-d*.44+k*(d*.88/Math.max(1,n-1)))}
  else for(let k=0;k<6;k++)add(bx(w+.004,h*.55,.006),DK,x,y+h*.1,z+d/2-.03-k*.014);
  // sights
  if(!hasScope){
   if(barrel){add(bx(.034,.01,.03),RL,0,barrel[1]+barrel[4]/2+.004,barrel[2]-barrel[3]/2+.1);add(bx(.009,.03,.009),DK,0,barrel[1]+barrel[4]/2+.022,barrel[2]-barrel[3]/2+.1)}
   else if(pist)add(bx(.01,.014,.01),gm(0xe8e8e8,.1,.5,.2),x,top+.007,z-d/2+.03);
   if(W.id!='m4'){const rz=z+d/2-.05;add(bx(.05,.012,.03),RL,x,top+.006,rz);add(bx(.008,.022,.012),DK,x-.02,top+.02,rz);add(bx(.008,.022,.012),DK,x+.02,top+.02,rz)}}
  // trigger guard + trigger
  const gz=G.rh-.06,gy=y-h/2-.04;add(bx(.01,.012,.085),DK,x,gy,gz-.0);add(bx(.01,.04,.01),DK,x,gy+.02,gz-.043);add(bx(.008,.026,.01),BK,x,gy+.022,gz+.0);
  // side panel + screws on the face you see
  add(bx(.004,h*.5,d*.38),BK,x-w/2-.001,y,z-d*.12);[-.14,.1].forEach(o=>add(cy(.007,.007,.006,8),RL,x-w/2-.003,y+h*.28,z+d*o,0).rotation.z=CZ);
  gunDetail(W.id,add)}
 if(gl.length)gun.userData.glow=gl;
 const SLV=gm(0x2d3a2a,0,.92,.1),GLV=gm(0x141414,0,.62,.2),PAD=gm(0x2a2a2a,.1,.7,.2);
 const limb=(a,b,r0,r1,m)=>{const d=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),L=d.length(),o=new T.Mesh(cy(r1,r0,L,12),m);o.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());gun.add(o);return o},
  lerp3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
 // RIGHT hand (grip + trigger finger) with tactical glove and sleeve
 {const rh=G.rh,wr=[.012,-.095,rh+.035],el=[.13,-.38,rh+.7],m1=lerp3(wr,el,.16);
  limb(wr,m1,.032,.037,GLV);limb(m1,el,.039,.052,SLV);
  add(bx(.058,.074,.085),GLV,0,-.105,rh);add(bx(.066,.02,.03),PAD,0,-.07,rh+.03);
  for(let k=0;k<3;k++)add(bx(.03,.017,.05),GLV,-.034,-.082-k*.0185,rh-.028,0);
  add(bx(.012,.014,.05),GLV,-.012,-.054,rh-.09);   // trigger finger
  add(bx(.017,.017,.065),GLV,.034,-.068,rh-.03,0).rotation.y=.25}
 // LEFT hand (supports the front) - not for the knife
 if(!kn){const lh=G.lh,ps=W.id=='usp'||W.id=='glock',ly=ps?-.1:-.068,wr=[-.022,ly,lh+.04],el=[-.3,-.4,lh+.64],m1=lerp3(wr,el,.16);
  limb(wr,m1,.032,.037,GLV);limb(m1,el,.039,.052,SLV);
  add(bx(.066,.046,.092),GLV,-.004,ly,lh);add(bx(.05,.012,.07),PAD,-.004,ly-.026,lh);
  for(let k=0;k<4;k++)add(bx(.017,.034,.018),GLV,.036,ly+.012,lh-.034+k*.021);
  add(bx(.017,.017,.06),GLV,-.042,ly+.03,lh-.02).rotation.y=-.25}
 // muzzle flash: glowing star + two crossed streaks, plus a short light (driven in the main loop)
 const fl=new T.Group();fl.position.set(0,.01,G.mz-.05);fl.visible=false;
 [[0,0,.34],[CZ,0,.3],[0,CZ,.3]].forEach(([rx,ry,sz])=>{const p=new T.Mesh(new T.PlaneGeometry(sz,sz),FLM);p.rotation.set(rx,ry,0);fl.add(p)});
 gun.userData.fl=fl;gun.add(fl);mzL.position.set(.25,-.2,-.5+G.mz-.12);
}
function buyTime(){return !BR&&round>1?5:15}
function openShop(){if(liveShop){liveShop=false;panel=false}$('rd').textContent='✅ Ready';inv={prim:wm=='sn'?'scout':null,armor:false,money:wm=='sn'?3000:5000,gl:0,sm:0};am={};cur=wm=='kn'?2:wm=='sn'?1:0;rl=0;buy=true;ph=2;buyT=buyTime();setGun();$('rd').disabled=false;$('rd').classList.toggle('h',round>1);$('wt').textContent='⏱ '+buyTime()+'s';$('s6').classList.remove('h');renderShop()}
function renderShop(){
 $('mny').textContent='$'+inv.money;$('sx').classList.toggle('h',!(inv.prim||liveShop));const L=$('wl');L.innerHTML='';
 const add=(t,on,f)=>{const b=document.createElement('button');b.innerHTML=t;b.className=on?'on':'';b.onclick=f;L.appendChild(b)};
 WS.filter(w=>w.p&&(w.t==null||w.t==myTeam)&&wm!='kn'&&(wm!='sn'||w.sn)).forEach(w=>add(w.n+(w.sn||w.ads?' 🔭x4':'')+'<br><small>$'+w.p+' · '+w.d+(w.k>1?'x'+w.k:'')+' dmg · '+w.mag+' rounds</small>',inv.prim==w.id,()=>buyW(w.id)));
 add('🛡 Kevlar Vest<br><small>$650 · -50% dmg</small>',inv.armor===true,()=>buyArmor(1));
 add('🦺 Heavy Armor<br><small>$1050 · -65% dmg</small>',inv.armor===2,()=>buyArmor(2));
 if(wm=='all')add('💣 Grenade Launcher<br><small>$'+GLP+' · '+GLN+'pc · splash dmg</small>',inv.gl>0,()=>{if(inv.gl){inv.gl=0;inv.money+=GLP}else if(inv.money>=GLP){inv.gl=GLN;inv.money-=GLP}renderShop()});
 if(wm=='all')add('💨 Smoke Grenade<br><small>$'+SMP+' · '+SMN+'pc · blocks bot vision</small>',inv.sm>0,()=>{if(inv.sm){inv.sm=0;inv.money+=SMP}else if(inv.money>=SMP){inv.sm=SMN;inv.money-=SMP}renderShop()});
}
function buyArmor(k){const P={1:650,2:1050},c=inv.armor===2?2:inv.armor?1:0;
 if(c==k){inv.money+=P[k];inv.armor=false}
 else{const rf=c?P[c]:0;if(inv.money+rf<P[k])return;inv.money+=rf-P[k];inv.armor=k==2?2:true}
 renderShop()}
function buyW(id){
 const w=WD[id];
 if(inv.prim==id){if(wm=='sn')return;inv.money+=w.p;delete am[id];inv.prim=null;cur=0}
 else{const rf=inv.prim?WD[inv.prim].p:0;if(inv.money+rf<w.p)return;inv.money+=rf-w.p;if(inv.prim)delete am[inv.prim];inv.prim=id;cur=1}
 rl=0;setGun();renderShop();
}
let roundT=0;const ROUND_TIME=300; // 5 min per round (classic team modes)
function endBuy(){buy=false;ph=0;roundT=ROUND_TIME;$('s6').classList.add('h');$('rm').textContent='';if(isHost)conns.forEach(c=>c.send({t:'go'}));if(BR&&!brZ)brBegin()}
function readyBtn(){if(liveShop){closeShop();return}
$('rd').disabled=true;$('wt').textContent='Waiting for others...';if(isHost){hostRdy=true;checkGo()}else if(hostConn&&hostConn.open)hostConn.send({t:'rdy'})}


// ---------- in-game shop: open anytime, but only while inside your own base ----------
function inBase(){if(FFA)return now<ffaShop;if(BR)return false;const Z=spawnZones(myTeam),m=2.5;return Z.some(z=>me.x>=z[0]-m&&me.x<=z[1]+m&&me.z>=z[2]-m&&me.z<=z[3]+m)}
function loseGearIfDead(){gearKept=me.hp>0;if(!gearKept){inv={prim:wm=='sn'?'scout':null,armor:false,money:wm=='sn'?3000:5000,gl:0,sm:0};am={}}}
let ntT=0;
function toast(t){const e=$('nt');e.textContent=t;e.classList.remove('h');clearTimeout(ntT);ntT=setTimeout(()=>e.classList.add('h'),1800)}
function xShop(){if(liveShop)closeShop();else closeBuyShop()}
function closeBuyShop(){$('s6').classList.add('h');if(round==1||BR)$('rm').textContent='🛒 Tap 🛒 to change your weapon'}
function toggleLiveShop(){
 if(!running||editing)return;
 if(buy&&ph==2&&!liveShop){ // buy phase: open / close the shop again to change weapon
  if(!$('s6').classList.contains('h'))return closeBuyShop();
  $('rm').textContent='';$('rd').disabled=false;$('s6').classList.remove('h');renderShop();releaseTouch();document.exitPointerLock&&document.exitPointerLock();return}
 if(BR&&!FFA&&!liveShop)return toast('🔫 No shop in Battle Royale · find a weapon on the ground');
 if(liveShop)return closeShop();
 if(panel||buy||ph!=0||rend)return;
 if(me.hp<=0)return toast('💀 You are dead - you can buy next round');
 if(!inBase())return toast(FFA?'🛒 Shop opens for a few seconds after you respawn':'🛒 Shop works only inside your base');
 liveShop=true;panel=true;releaseTouch();
 $('wt').textContent='🛒 Base shop · weapons are ready to use right away';$('rd').textContent='✖ Close';$('rd').disabled=false;
 $('s6').classList.remove('h');renderShop();document.exitPointerLock&&document.exitPointerLock()}
function closeShop(){if(!liveShop)return;liveShop=false;panel=false;$('s6').classList.add('h')}
$('sh').addEventListener('click',()=>{if(!touch)toggleLiveShop()});

// ---------- grenade launcher, smoke, crawl ----------
const GLN=2,SMN=2,GLP=1200,SMP=300,SMR=3,SMLIFE=16;
let prj=[],smk=[],fxl=[],gcd=0,camH=1.6;
const prjGeo=new T.SphereGeometry(.13,8,8),smGeo=new T.SphereGeometry(1.6,12,10),bmGeo=new T.SphereGeometry(1,12,10);
function clearFx(){[...prj,...smk,...fxl].forEach(o=>bg&&bg.remove(o.m));prj=[];smk=[];fxl=[]}
const SCORCH_T=7; // seconds the wall stays damaged before it is back to normal
const scTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
 const r=g.createRadialGradient(64,64,4,64,64,62);r.addColorStop(0,'rgba(8,6,4,.95)');r.addColorStop(.35,'rgba(25,20,15,.8)');r.addColorStop(.7,'rgba(45,38,30,.35)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,128,128);
 g.strokeStyle='rgba(10,8,6,.85)';g.lineCap='round';
 for(let i=0;i<11;i++){let a=Math.random()*6.28,x=64,y=64,L=30+Math.random()*30;g.lineWidth=2.4;g.beginPath();g.moveTo(x,y);
  for(let k=0;k<5;k++){a+=(Math.random()-.5)*.8;x+=Math.cos(a)*L/5;y+=Math.sin(a)*L/5;g.lineTo(x,y);g.lineWidth=Math.max(.6,g.lineWidth-.4)}g.stroke()}
 for(let i=0;i<14;i++){const a=Math.random()*6.28,d=8+Math.random()*30;g.fillStyle='rgba(5,4,3,.9)';g.beginPath();g.arc(64+Math.cos(a)*d,64+Math.sin(a)*d,1.5+Math.random()*2.5,0,6.28);g.fill()} // shrapnel pits
 return new T.CanvasTexture(c)})();
const scGeo=new T.PlaneGeometry(1,1),chGeo=new T.BoxGeometry(.09,.09,.09),chMat=new T.MeshLambertMaterial({color:0x6d655c});
const _scDirs=[[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,-1,0],[0,1,0],[.7,0,.7],[-.7,0,.7],[.7,0,-.7],[-.7,0,-.7],[.6,-.5,.6],[-.6,-.5,-.6],[.6,-.5,-.6],[-.6,-.5,.6]];
function wallDamage(x,y,z){if(!mg)return;const o=new T.Vector3(x,y,z),N=new T.Vector3(),seen=[];
 for(const d of _scDirs){const dir=new T.Vector3(...d).normalize();tpRc.set(o,dir);tpRc.far=4.2;const h=tpRc.intersectObjects(WN(x-5,z-5,x+5,z+5))[0];if(!h||!h.face)continue;
  if(seen.some(p=>p.distanceTo(h.point)<1.2))continue;seen.push(h.point.clone());
  N.copy(h.face.normal).transformDirection(h.object.matrixWorld);const sz=(4.6-h.distance)*.85,nx=N.x,ny=N.y,nz=N.z,px=h.point.x,py=h.point.y,pz=h.point.z;
  const m=new T.Mesh(scGeo,new T.MeshBasicMaterial({map:scTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6}));
  m.position.set(px+nx*.02,py+ny*.02,pz+nz*.02);m.lookAt(px+nx,py+ny,pz+nz);m.rotateZ(Math.random()*6.28);m.scale.set(sz,sz,1);m.raycast=()=>{};m.renderOrder=3;mg.add(m);
  // chunks of wall that fly out and fall
  const ch=[];for(let i=0;i<6;i++){const c=new T.Mesh(chGeo,chMat);c.position.copy(m.position);c.raycast=()=>{};mg.add(c);
   ch.push({c,v:new T.Vector3(nx*(2+Math.random()*3)+(Math.random()-.5)*3,ny*3+2+Math.random()*3,nz*(2+Math.random()*3)+(Math.random()-.5)*3),r:Math.random()*10})}
  const t0=performance.now();let last=t0;
  const step=()=>{const tn=performance.now(),t=(tn-t0)/1000,dt=Math.min(.05,(tn-last)/1000);last=tn;
   if(!m.parent){ch.forEach(k=>k.c.parent&&k.c.parent.remove(k.c));m.material.dispose();return}
   ch.forEach(k=>{if(!k.c.parent)return;if(t>1.6){k.c.parent.remove(k.c);return}k.v.y-=14*dt;k.c.position.addScaledVector(k.v,dt);k.c.rotation.x+=k.r*dt;k.c.rotation.y+=k.r*dt;if(k.c.position.y<.05){k.c.position.y=.05;k.v.set(0,0,0)}});
   if(t>SCORCH_T)m.material.opacity=Math.max(0,1-(t-SCORCH_T)/1.5); // wall slowly goes back to normal
   if(t>SCORCH_T+1.5){m.parent.remove(m);m.material.dispose();ch.forEach(k=>k.c.parent&&k.c.parent.remove(k.c));return}
   requestAnimationFrame(step)};requestAnimationFrame(step)}}
function addBoom(x,y,z){sfx('boom',x,z);wallDamage(x,y,z);for(const v of V){if(v.dead)continue;const d=Math.hypot(v.x-x,v.y+.8-y,v.z-z);if(d<6)vDmg(v,160*(1-d/6),null,false)}const m=new T.Mesh(bmGeo,new T.MeshBasicMaterial({color:0xffa830,transparent:true,opacity:.9}));m.position.set(x,y,z);bg.add(m);fxl.push({m,t:0})}
function addSmoke(x,y,z){sfx('smoke',x,z);
 const g=new T.Group(),mt=new T.MeshBasicMaterial({color:0xd0d3d8,transparent:true,opacity:.93,side:T.DoubleSide,depthWrite:false});
 for(let i=0;i<8;i++){const s=new T.Mesh(smGeo,mt);s.position.set((Math.random()-.5)*2.6,(Math.random()-.2)*1.4,(Math.random()-.5)*2.6);g.add(s)}
 const cy=Math.max(1.2,Math.min(2,y));g.position.set(x,cy,z);g.scale.setScalar(.01);bg.add(g);smk.push({m:g,mt,x,y:cy,z,t:0})}
const segHit=(a,b,s)=>{const d=new T.Vector3().subVectors(b,a),L2=d.lengthSq();let t=L2?((s.x-a.x)*d.x+(s.y-a.y)*d.y+(s.z-a.z)*d.z)/L2:0;t=Math.max(0,Math.min(1,t));
 const dx=a.x+d.x*t-s.x,dy=a.y+d.y*t-s.y,dz=a.z+d.z*t-s.z;return dx*dx+dy*dy+dz*dz<SMR*SMR};
const inSmoke=(a,b)=>smk.some(s=>s.t>.4&&s.t<SMLIFE-1&&segHit(a,b,s));
function fxSend(m){if(isHost)conns.forEach(c=>c.open&&c.send(m));else if(hostConn&&hostConn.open)hostConn.send(m)}
function fxRecv(d,from){
 if(d.t=='exp')addBoom(d.x,d.y,d.z);else if(d.t=='smk')addSmoke(d.x,d.y,d.z);
 else if(d.t=='shot'){const q=rp[d.id];if(q){sfx(d.w,q.x,q.z);if(BR)noise(q.x,q.z,'P'+d.id)}}
 else if(d.t=='bsh')sfx(d.k,d.x,d.z);
 else if(d.t=='vh'||d.t=='vd'||d.t=='vs')vehRecv(d);
 else if(d.t=='bh')(d.h||[]).slice(0,12).forEach(q=>addHole(q[0],q[1],q[2],q[3],q[4],q[5],1));
 else if(d.t=='lp'){const p=d.u?PU.find(q=>q.u==d.u):d.ad?AD[d.i]:PU[d.i];if(p){if(d.ad)p.got=1;else p.on=0;if(p.m)p.m.visible=false}}
 else if(d.t=='wd'){const p=mkPickup(d.x,d.y,d.z,d.k,d.ws);p.u=d.u;if(d.n)p.n=d.n;if(d.am)p.am={m:d.am[0],r:d.am[1]};PU.push(p)}
 else{sfx('gl',d.x,d.z);const m=new T.Mesh(prjGeo,mat(0x222222));m.position.set(d.x,d.y,d.z);bg.add(m);prj.push({type:'gl',m,v:new T.Vector3(d.vx,d.vy,d.vz),g:d.g,t:4,vis:1})} // visual only
 if(isHost)conns.forEach(c=>c!==from&&c.open&&c.send(d))}
const dmgAt=(p,x,y,z,D)=>{const d=Math.hypot(x-p.x,y-p.y,z-p.z);return d>=6||!los(p,new T.Vector3(x,y,z))?0:Math.round(D*(1-d/6))};
function blast(p){ // damage from MY grenade only; each client reports hits like normal bullets
 const D=110,w='Grenade',dm=(x,y,z)=>dmgAt(p,x,y,z,D);
 bots.forEach((b,i)=>{if(b.hp<=0||b.team==myTeam)return;const d=dm(b.x,.9+(b.y||0),b.z);if(d>0){if(isHost){b.hp-=d;reg('B'+i,'H',w,d)}else if(hostConn&&hostConn.open)hostConn.send({t:'hit',i,d,w})}});
 for(const id in rp){const q=rp[id];if(q.hp<=0||(!FFA&&q.team==myTeam))continue;const d=dm(q.x,(q.cr?.3:.9)+(q.y||0),q.z);if(d>0){if(isHost)hurt(id,d,'H',w);else if(hostConn&&hostConn.open)hostConn.send({t:'phit',id,d,w})}}
 const s=dm(me.x,(lowP()?.3:.9)+(me.y||0),me.z);if(s>0)dmgMe(s*.35)}
function detonate(type,pt,own){
 if(type=='sm'){addSmoke(pt.x,pt.y,pt.z);fxSend({t:'smk',x:pt.x,y:pt.y,z:pt.z})}
 else{addBoom(pt.x,pt.y,pt.z);fxSend({t:'exp',x:pt.x,y:pt.y,z:pt.z});own?botBlast(pt,own):blast(pt)}}
function shootPrj(type){
 const d=new T.Vector3(),gl=type=='gl';cam.getWorldDirection(d);if(!gl){d.y+=.25;d.normalize()}
 const m=new T.Mesh(prjGeo,mat(gl?0x222222:0x8a8f96));m.position.copy(eye()).addScaledVector(d,.8);bg.add(m);
 const v=d.multiplyScalar(gl?26:14),g=gl?10:16;prj.push({type,m,v,g,t:gl?3:2.2});
 if(gl)fxSend({t:'gr',x:m.position.x,y:m.position.y,z:m.position.z,vx:v.x,vy:v.y,vz:v.z,g})}
// ---- aim sight for grenade / smoke: HOLD the button (or G / V) to see the arc + landing circle, RELEASE to throw ----
let aimP=null,aimLine=null,aimRing=null,pFire=false;
function aimUi(){const t=aimP&&aimP.type;$('gl').classList.toggle('on',t=='gl');$('sm').classList.toggle('on',t=='sm');const b=$('fb'),ic=t=='gl'?'💣':t=='sm'?'💨':'🔫';if(b.textContent!=ic)b.textContent=ic;b.dataset.a=t||''}
function startAim(type){if(aimP&&aimP.type==type)return cancelAim();if(me.vh||!running||buy||panel||editing||me.hp<=0||(type=='gl'?inv.gl:inv.sm)<=0)return;fire=false;aimP={type,id:null,x:0};$('gx').classList.remove('h','on');aimUi();toast('🎯 Aim, then press 🔥 to throw',1.6)}
function overCancel(x,y){const r=$('gx').getBoundingClientRect();return Math.hypot(x-(r.left+r.width/2),y-(r.top+r.height/2))<r.width*.75}
function cancelAim(){if(!aimP)return;aimP=null;aimHide();toast('✖ Cancelled',.8)}
// finger on the fire button: drag to adjust, lift to throw
function releaseAim(){if(aimP&&aimP.x)return cancelAim();const t=aimP&&aimP.type;aimP=null;aimHide();if(t=='gl')launchGL();else if(t=='sm')throwSmoke()}
function aimHide(){aimUi();if(aimLine)aimLine.visible=false;if(aimRing)aimRing.visible=false;const g=$('gx');if(g)g.classList.add('h')}
function updAim(){
 if(!aimP)return aimHide();
 const gl=aimP.type=='gl';
 if(!running||buy||panel||editing||me.hp<=0||(gl?inv.gl:inv.sm)<=0){aimP=null;return aimHide()}
 if(!aimLine){aimLine=new T.Line(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(90*3),3)),new T.LineBasicMaterial({transparent:true,opacity:.9,depthTest:false}));aimLine.renderOrder=999;aimLine.frustumCulled=false;scene.add(aimLine);
  aimRing=new T.Mesh(new T.RingGeometry(.88,1,48),new T.MeshBasicMaterial({transparent:true,opacity:.75,side:T.DoubleSide,depthTest:false}));aimRing.rotation.x=-Math.PI/2;aimRing.renderOrder=999;scene.add(aimRing)}
 const col=aimP.x?0xff2020:0x33ff66;aimLine.material.color.setHex(col);aimRing.material.color.setHex(col);
 // same physics as shootPrj / updFx
 const d=new T.Vector3();cam.getWorldDirection(d);if(!gl){d.y+=.25;d.normalize()}
 let pos=eye().clone().addScaledVector(d,.8);const v=d.multiplyScalar(gl?26:14),g=gl?10:16,life=gl?3:2.2,dt=1/30,P=aimLine.geometry.attributes.position.array;
 let n=0,end=pos.clone();P[n++]=pos.x;P[n++]=pos.y;P[n++]=pos.z;
 for(let t=0;t<life&&n<P.length-3;t+=dt){
  v.y-=g*dt;const seg=v.clone().multiplyScalar(dt),L=seg.length(),nx=pos.clone().add(seg);let hit=null;
  rc.set(pos,seg.clone().normalize());rc.far=L+.1;const h=rc.intersectObjects(WN(pos.x,pos.z,nx.x,nx.z))[0];if(h)hit=h.point.clone().addScaledVector(seg,-.15/L);
  if(!hit&&nx.y<=.12){nx.y=.12;hit=nx}
  if(hit){P[n++]=hit.x;P[n++]=hit.y;P[n++]=hit.z;end=hit;break}
  pos=nx;end=nx;P[n++]=pos.x;P[n++]=pos.y;P[n++]=pos.z}
 aimLine.geometry.setDrawRange(0,n/3);aimLine.geometry.attributes.position.needsUpdate=true;aimLine.visible=true;
 const r=gl?6:SMR;aimRing.position.set(end.x,end.y+.06,end.z);aimRing.scale.set(r,r,1);aimRing.visible=true}
function launchGL(){if(!running||buy||panel||editing||me.hp<=0||inv.gl<=0||gcd>0)return;inv.gl--;gcd=.7;sfx('gl');shootPrj('gl')}
function throwSmoke(){if(!running||buy||panel||editing||me.hp<=0||inv.sm<=0||gcd>0)return;inv.sm--;gcd=.5;sfx('throw');shootPrj('sm')}
function toggleCrawl(){if(!running||buy||panel||editing||me.hp<=0||me.dn||me.sl||(me.y||0)>gh(me.x,me.z,me.y||0)+.05)return;me.pr=me.pr?0:1}
// COD-style tactical slide: burst of speed that decays, low camera, slight steering, jump cancels and keeps momentum
const SLD=.95,SLV=11.5,slideV=t=>SLV*Math.pow(Math.max(0,1-t/SLD),1.4),lowP=()=>me.pr||me.sl?1:0;
function startSlide(){
 if(!running||buy||panel||editing||me.hp<=0||me.pr||me.sl||(me.slc||0)>0||(me.y||0)>gh(me.x,me.z,me.y||0)+.05)return;
 const f=-joy.y+(K.KeyW?1:0)-(K.KeyS?1:0),s=joy.x+(K.KeyD?1:0)-(K.KeyA?1:0);if(Math.hypot(f,s)<.3)return;
 const dx=Math.cos(yaw)*s-Math.sin(yaw)*f,dz=-Math.sin(yaw)*s-Math.cos(yaw)*f,l=Math.hypot(dx,dz)||1;me.sl={t:0,dx:dx/l,dz:dz/l};sfx('slide')}
function updFx(dt){
 for(let i=prj.length-1;i>=0;i--){
  const p=prj[i],pos=p.m.position;p.v.y-=p.g*dt;p.t-=dt;
  const seg=p.v.clone().multiplyScalar(dt),L=seg.length(),n=pos.clone().add(seg);let hp=null;
  if(L>0){rc.set(pos,seg.clone().normalize());rc.far=L+.1;const h=rc.intersectObjects(WN(pos.x,pos.z,pos.x+seg.x,pos.z+seg.z))[0];if(h)hp=h.point.clone().addScaledVector(seg,-.15/L)}
  if(!hp&&n.y<=.12){n.y=.12;hp=n}
  if(!hp&&p.type=='gl'&&!p.own&&!p.vis){const near=(x,z)=>Math.hypot(x-n.x,z-n.z)<.7&&n.y<1.9;
   if(bots.some(b=>b.hp>0&&b.team!=myTeam&&near(b.x,b.z))||Object.values(rp).some(q=>q.hp>0&&(FFA||q.team!=myTeam)&&near(q.x,q.z)))hp=n}
  if(!hp&&p.t<=0)hp=n;
  if(hp){bg.remove(p.m);prj.splice(i,1);if(!p.vis)detonate(p.type,hp,p.own)}else pos.copy(n)}
 for(let i=fxl.length-1;i>=0;i--){const f=fxl[i];f.t+=dt;f.m.scale.setScalar(.6+f.t*9);f.m.material.opacity=Math.max(0,.9*(1-f.t/.45));
  if(f.t>.45){bg.remove(f.m);f.m.material.dispose();fxl.splice(i,1)}}
 for(let i=smk.length-1;i>=0;i--){const s=smk[i];s.t+=dt;s.m.scale.setScalar(Math.min(1,.01+s.t/.8));s.mt.opacity=.93*Math.max(0,Math.min(1,(SMLIFE-s.t)/2));
  if(s.t>=SMLIFE){bg.remove(s.m);s.mt.dispose();smk.splice(i,1)}}
}

// ---------- input ----------
const K={};let joy={x:0,y:0},jid=null,jo,lid=null,lp,fid=null;
onkeydown=e=>{K[e.code]=1;if(e.code=='KeyV'&&running&&!e.repeat){if(dth&&dth.mode=='sp')dth.fp=!dth.fp;else toggleTP()}if(e.code=='Digit1')setCur(1);if(e.code=='Digit2')setCur(BR&&!FFA?5:0);if(e.code=='Digit3')setCur(2);if(e.code=='Digit4')setCur(3);if(e.code=='Space')jump();if(e.code=='KeyH'&&running&&!e.repeat)toggleLog();if(e.code=='KeyQ')swap();if(e.code=='KeyI'&&!e.repeat&&running&&BR&&!FFA)toggleBag();if(e.code=='KeyT'&&!e.repeat&&(cur==1||cur==5))dropW(cur==5?2:1);if(e.code=='KeyR')reload();if(e.code=='KeyB'&&!e.repeat)toggleLiveShop();
 if(dth){if(e.code=='KeyX')skipKc();if(e.code=='ArrowRight')specNext(1);if(e.code=='ArrowLeft')specNext(-1)}
 if(e.code=='KeyF'&&!e.repeat)chute();if(e.code=='KeyE'&&!e.repeat&&wCand>=0)wSwap(1);if(e.code=='KeyX'&&!e.repeat){if(wCand>=0)wSwap(0);else useMed()}if(e.code=='KeyG'&&!e.repeat)startAim('gl');if(e.code=='KeyV'&&!e.repeat)startAim('sm');if(e.code=='KeyC'&&!e.repeat)toggleCrawl();if(e.code=='KeyZ'&&!e.repeat)startSlide()};onkeyup=e=>{K[e.code]=0};
ren.domElement.onclick=()=>{if(!touch&&running)ren.domElement.requestPointerLock()};
onmousemove=e=>{if(document.pointerLockElement){yaw-=e.movementX*.002*SENS*zs();pitch=Math.max(-1.4,Math.min(1.4,pitch-e.movementY*.002*SENS*zs()))}};
onmousedown=e=>{if(!document.pointerLockElement)return;if(e.button==2){if(!aimP)toggleScope()}else if(aimP)releaseAim();else fire=true};onmouseup=e=>{if(e.button!=2)fire=false};oncontextmenu=e=>e.preventDefault();
const cl=v=>Math.max(-1,Math.min(1,v));
addEventListener('touchstart',e=>{if(!running||buy||editing||panel)return;for(const t of e.changedTouches){
 const bt=t.target.closest&&t.target.closest('#gx,.cc,#s9,#hb,#st,#kc,#sv,#rc,#wsw,.ws,.wdr,#bgp'),id=bt?bt.id:t.target.id;
 if(id=='sw')swap();
 else if(id=='rl')reload();
 else if(id=='sp')toggleScope();
 else if(id=='kn')setCur(cur==2?gunBack():2);
 else if(id=='wb1')setCur(1);
 else if(id=='wb2')setCur(5);
 else if(id=='bgb')toggleBag();
 else if(id=='wd1')dropW(1);
 else if(id=='wd2')dropW(2);
 else if(id=='fb'){if(aimP){if(aimP.id==null){aimP.id=t.identifier;aimP.lp=[t.clientX,t.clientY]}}else{fire=true;fid=t.identifier}}
 else if(id=='gx')cancelAim();
 else if(id=='jp'){jpT=t.identifier;jump()}
 else if(id=='pa')chute();
 else if(id=='md')useMed();
 else if(id=='gl')startAim('gl');
 else if(id=='sm')startAim('sm');
 else if(id=='cr')toggleCrawl();
 else if(id=='tp')toggleTP();
 else if(id=='sd')startSlide();
 else if(id=='sh')toggleLiveShop();
 else if(id=='hb'||id=='st'||id=='s9'||id=='kc'||id=='sv'||id=='rc'||id=='wsw'||id=='wbag'||id=='bgp'){}
 else if(jid==null&&Math.hypot(t.clientX-jc()[0],t.clientY-jc()[1])<95){jid=t.identifier;jo=jc();joy.x=cl((t.clientX-jo[0])/50);joy.y=cl((t.clientY-jo[1])/50);setKnob()}
 else if(lid==null){lid=t.identifier;lp=[t.clientX,t.clientY]}}});
addEventListener('touchmove',e=>{for(const t of e.changedTouches){
 if(aimP&&aimP.id===t.identifier){aimP.x=overCancel(t.clientX,t.clientY)?1:0;$('gx').classList.toggle('on',!!aimP.x);if(!aimP.x){yaw-=(t.clientX-aimP.lp[0])*.006*SENS*zs();pitch=Math.max(-1.4,Math.min(1.4,pitch-(t.clientY-aimP.lp[1])*.006*SENS*zs()))}aimP.lp=[t.clientX,t.clientY];continue}
 if(t.identifier==jid){joy.x=cl((t.clientX-jo[0])/50);joy.y=cl((t.clientY-jo[1])/50);setKnob()}
 else if(t.identifier==lid){yaw-=(t.clientX-lp[0])*.006*SENS*zs();pitch=Math.max(-1.4,Math.min(1.4,pitch-(t.clientY-lp[1])*.006*SENS*zs()));lp=[t.clientX,t.clientY]}}});
addEventListener('touchend',e=>{for(const t of e.changedTouches){
 if(t.identifier==jpT)jpT=null;if(t.identifier==jid){jid=null;joy={x:0,y:0};setKnob()}else if(t.identifier==lid)lid=null;else if(t.identifier==fid){fid=null;fire=false}
 if(aimP&&aimP.id===t.identifier)releaseAim()}});
addEventListener('touchcancel',e=>{for(const t of e.changedTouches)if(aimP&&aimP.id===t.identifier){aimP=null;aimHide()}});
// PC: Esc or right-click while holding G/V = cancel
addEventListener('keydown',e=>{if(e.code=='Escape'&&aimP)cancelAim()});addEventListener('mousedown',e=>{if(e.button==2&&aimP){e.preventDefault();cancelAim()}});

// ---- BULLET HOLES (like CrossFire): every bullet that hits a wall/floor leaves a mark that stays ----
const BH=[],BH_MAX=120,bhGeo=new T.PlaneGeometry(.14,.14),bhMat=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
 const r=g.createRadialGradient(32,32,2,32,32,30);r.addColorStop(0,'rgba(0,0,0,1)');r.addColorStop(.22,'rgba(15,12,10,.95)');r.addColorStop(.45,'rgba(60,55,50,.55)');r.addColorStop(1,'rgba(0,0,0,0)');
 g.fillStyle=r;g.fillRect(0,0,64,64);g.strokeStyle='rgba(20,18,16,.7)';g.lineWidth=1.3;
 for(let i=0;i<7;i++){const a=Math.random()*6.28,l=12+Math.random()*16;g.beginPath();g.moveTo(32+Math.cos(a)*5,32+Math.sin(a)*5);g.lineTo(32+Math.cos(a+.25)*l*.6,32+Math.sin(a+.25)*l*.6);g.lineTo(32+Math.cos(a)*l,32+Math.sin(a)*l);g.stroke()}
 return new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4})})();
const bhDust=new T.MeshBasicMaterial({color:0xb8aa96,transparent:true,depthWrite:false});
function addHole(px,py,pz,nx,ny,nz,dust){if(!mg)return;
 const m=new T.Mesh(bhGeo,bhMat);m.position.set(px+nx*.012,py+ny*.012,pz+nz*.012);m.lookAt(px+nx,py+ny,pz+nz);m.rotateZ(Math.random()*6.28);const k=.8+Math.random()*.5;m.scale.set(k,k,1);m.raycast=()=>{};m.renderOrder=2;mg.add(m);
 BH.push(m);if(BH.length>BH_MAX){const o=BH.shift();if(o.parent)o.parent.remove(o)}
 if(!dust)return; // little dust/chip puff that flies out of the wall and fades
 const d=new T.Mesh(new T.SphereGeometry(.05,5,4),bhDust.clone());d.position.copy(m.position);d.raycast=()=>{};mg.add(d);const t0=performance.now();
 const step=()=>{const t=(performance.now()-t0)/260;if(t>=1||!d.parent){if(d.parent)d.parent.remove(d);d.geometry.dispose();d.material.dispose();return}
  d.position.set(px+nx*(.02+t*.35),py+ny*(.02+t*.35)+t*.08,pz+nz*(.02+t*.35));d.scale.setScalar(1+t*3);d.material.opacity=.8*(1-t);requestAnimationFrame(step)};requestAnimationFrame(step)}
const _bhN=new T.Vector3();
const HITRED=new T.MeshBasicMaterial({color:0xff1a1a});
function hitFlash(g){if(!g)return;const ms=hm(g);ms.forEach(m=>{if(m.isMesh&&!m._om){m._om=m.material;m.material=HITRED}});clearTimeout(g._hf);
 g._hf=setTimeout(()=>ms.forEach(m=>{if(m._om){m.material=m._om;m._om=null}}),130)}
function bloodPuff(p){if(!bg)return;for(let i=0;i<5;i++){const d=new T.Mesh(new T.SphereGeometry(.05,5,4),new T.MeshBasicMaterial({color:0xc00000,transparent:true,depthWrite:false}));d.position.copy(p);d.raycast=()=>{};bg.add(d);
 const v=new T.Vector3((Math.random()-.5)*2.5,Math.random()*2,(Math.random()-.5)*2.5),t0=performance.now();
 const step=()=>{const t=(performance.now()-t0)/350;if(t>=1){bg.remove(d);d.geometry.dispose();d.material.dispose();return}d.position.addScaledVector(v,.016);v.y-=.15;d.material.opacity=1-t;d.scale.setScalar(1+t);requestAnimationFrame(step)};requestAnimationFrame(step)}}
function shoot(){
 const W=wp(),a=WA();if(me.vh||me.hp<=0||me.dn||fcd>0||rl>0||(BR&&!FFA&&(me.pl||me.chute||inAir())))return;
 if(!W.knife){if(UNL()&&a.m<W.mag)a.m=W.mag;if(a.m<=0){if(a.r<=0){fcd=.25;sfx('dry')}reload();return}if(!UNL())a.m--}
 fcd=W.r;sfx(W.id);if(BR&&!W.knife)noise(me.x,me.z,'H');fxSend({t:'shot',id:isHost?'h':(peer&&peer.id),w:W.id});if(W.knife){gun.position.z=-.8;gun.rotation.x=-.7}else{if(!cheat3){gun.position.z=-.4}flt=.05}/* no recoil in all modes */
 const ts=bots.filter(b=>b.hp>0&&b.team!=myTeam&&(!BR||(b.x-me.x)*(b.x-me.x)+(b.z-me.z)*(b.z-me.z)<14400)).flatMap(b=>hm(b.m));
 for(const id in rm)if(rp[id]&&rp[id].hp>0&&!rp[id].gh&&(FFA||rp[id].team!=myTeam))ts.push(...hm(rm[id]));
 for(const v of V)if(!v.dead&&v!==me.vh&&!(me.ps&&me.ps.v===v)&&Math.abs(v.x-me.x)<85&&Math.abs(v.z-me.z)<85)ts.push(...v.body); // cars can be shot
 const all=(W.id=='kriss'||cheat2||cheat3)?ts:ts.concat(WN(me.x-82,me.z-82,me.x+82,me.z+82)),dealt={},vdt={}; // cheat KRISS / cheat 2: shoot through walls
 const sp=cheat3?0:W.sn&&!scoped?.08:(W.ads&&scoped?W.s*.35:W.s),holes=[];
 let rd=null; // cheat 3: aim at the ground (look down) and the bullets curve to the nearest enemy
 if(cheat3&&!W.knife&&pitch<-.25&&ts.length){const o=cam.position;let bk=null,bd=1e9;
  for(const m of ts){const u=m.userData,k=u.i!=null?'b'+u.i:u.pid!=null?'p'+u.pid:null;if(!k)continue;const q=m.getWorldPosition(new T.Vector3()),d=q.distanceToSquared(o);if(d<bd){bd=d;bk=k}}
  if(bk){let pick=null;for(const m of ts){const u=m.userData,k=u.i!=null?'b'+u.i:u.pid!=null?'p'+u.pid:null;if(k!==bk)continue;if(!pick||u.h)pick=m}
   if(pick)rd=pick.getWorldPosition(new T.Vector3()).sub(o).normalize()}}
 for(let n=0;n<W.k;n++){
  if(rd)rc.set(cam.position,rd);else{rc.setFromCamera({x:(Math.random()-.5)*sp,y:(Math.random()-.5)*sp},cam);if(TP())tpAim()}rc.far=W.knife?2.8:(rd?200:80);
  const h=rc.intersectObjects(all)[0];if(!h)continue;
  const u=h.object.userData,key=u.i!=null?'b'+u.i:u.pid!=null?'p'+u.pid:null;
  if(u.vh!=null){vdt[u.vh]=(vdt[u.vh]||0)+W.d;vSpark(h.point);continue}
  if(!key){if(!W.knife&&h.face){_bhN.copy(h.face.normal).transformDirection(h.object.matrixWorld);const q=[h.point.x,h.point.y,h.point.z,_bhN.x,_bhN.y,_bhN.z].map(v=>+v.toFixed(3));addHole(...q,1);holes.push(q)}continue}
  (dealt[key]=dealt[key]||{u,d:0}).d+=W.d*(u.h?W.hm:1);bloodPuff(h.point);
 }
 if(holes.length)fxSend({t:'bh',h:holes});
 for(const k in vdt){sfx('hit');vDmg(V[k],vdt[k],selfK(),true)} // friends see your bullet holes too
 if(Object.keys(dealt).length)sfx('hit');
 for(const k in dealt){const {u,d}=dealt[k];hitFlash(u.i!=null?bots[u.i]&&bots[u.i].m:rm[u.pid]); // enemy flashes RED = you really hit him
  if(u.i!=null){if(isHost){bots[u.i].hp-=d;reg('B'+u.i,'H',W.n,d)}else if(hostConn&&hostConn.open)hostConn.send({t:'hit',i:u.i,d,w:W.n})}
  else if(isHost)hurt(u.pid,d,'H',W.n);else if(hostConn&&hostConn.open)hostConn.send({t:'phit',id:u.pid,d,w:W.n})}
}
function move(dt){
 if(me.hp<=0)return;
 if(me.pl)return;
 if(me.vh){vehDrive(dt);return}
 if(me.ps){seatFollow();return}
 if(me.zp){const q=me.zp,Z=q.z,S=q.rev?[Z.bx,Z.by,Z.bz]:[Z.ax,Z.ay,Z.az],E=q.rev?[Z.ax,Z.ay,Z.az]:[Z.bx,Z.by,Z.bz];q.t+=14*dt/Z.len;if(q.t>=1){me.x=E[0];me.z=E[2];me.y=E[1];me.zp=null;me.vy=0;me.top=E[1];return}
  me.x=S[0]+(E[0]-S[0])*q.t;me.z=S[2]+(E[2]-S[2])*q.t;me.y=S[1]+(E[1]-S[1])*q.t-(q.t<.97?1.2:0);me.vy=0;me.top=me.y;return}
 if(me.cl){const q=me.cl,k=Math.min(1,dt*4);me.y=(me.y||0)+11*dt;me.x+=(q.x-me.x)*k;me.z+=(q.z-me.z)*k;me.vy=0;me.top=me.y;
  if(me.y>=q.y){me.y=q.y;me.x=q.x;me.z=q.z;me.cl=null;me.top=q.y;toast('🧗 You are at the top · press 🪢 ZIPLINE',2)}return}
 const f=-joy.y+(K.KeyW?1:0)-(K.KeyS?1:0),s=joy.x+(K.KeyD?1:0)-(K.KeyA?1:0),mag=Math.hypot(f,s),L=Math.max(1,mag),
  ix=Math.cos(yaw)*s-Math.sin(yaw)*f,iz=-Math.sin(yaw)*s-Math.cos(yaw)*f,gnd=(me.y||0)<=gh(me.x,me.z,me.y||0)+.05;
 me.slc=(me.slc||0)-dt;
 if(me.sl){
  const S=me.sl;S.t+=dt;const v=slideV(S.t);
  if(mag>.2){const il=Math.hypot(ix,iz)||1,b=Math.min(1,dt*2.5);S.dx=S.dx*(1-b)+ix/il*b;S.dz=S.dz*(1-b)+iz/il*b;const n=Math.hypot(S.dx,S.dz)||1;S.dx/=n;S.dz/=n}
  const ox=me.x,oz=me.z;me.x+=S.dx*v*dt;me.z+=S.dz*v*dt;if(!cheat3)col(me,.4);
  if(S.t>=SLD||!gnd||(S.t>.15&&Math.hypot(me.x-ox,me.z-oz)<v*dt*.3)){me.sl=null;me.slc=.8}
 }else{
  const v=(me.pr?2.64:7.2)*((me.y||0)>gh(me.x,me.z,me.y||0)+3?1.8:1)*dt/L;me.x+=ix*v;me.z+=iz*v;   // +20% speed (was 6 / 2.2)
  if(me.am){if(gnd&&(me.vy||0)<=0)me.am=null;else{me.x+=me.am.dx*me.am.v*dt;me.z+=me.am.dz*me.am.v*dt;me.am.v*=Math.max(0,1-.5*dt)}}
  if(!cheat3)col(me,.4)}
 if(cheat3&&ug>0){me.y=gh(me.x,me.z,0)-1.9;me.vy=0;me.top=me.y;me.chute=false;return}
 me.vy=(me.vy||0)-14*dt;if(me.vy<-45)me.vy=-45;if(me.chute&&me.vy<-2.4)me.vy=-2.4; // parachute open = slow, safe fall
 const dy=me.vy*dt,ns=Math.max(1,Math.ceil(Math.abs(dy)/.3));let gg=0,hit=false;me.top=Math.max(me.top||0,me.y||0);
 for(let i=0;i<ns;i++){me.y=(me.y||0)+dy/ns;gg=gh(me.x,me.z,me.y);if(me.y<=gg){hit=true;break}}
 if(hit){const fh=Math.round((me.top||gg)-gg);
  if(BR&&!me.chute&&me.vy<-11){me.hp-=Math.round((-me.vy-11)*6);flash=.5;sfx('hurt');if(me.hp<=0)me.fell={h:fh,t:now}} // landing without a parachute hurts
  me.y=gg;me.vy=0;me.chute=false;me.top=gg}
}
const inAir=()=>BR&&running&&me.hp>0&&!buy&&(me.vy||0)<-6&&(me.y||0)>gh(me.x,me.z,me.y||0)+1;
// ================= BATTLE ROYALE EXTRAS: plane drop, parachute, zipline, loot, airdrop, medkit, minimap =================
const PA=[-BRR+20,-BRR*.55],PB=[BRR-20,BRR*.55],PLH=130,PLT=Math.hypot(PB[0]-PA[0],PB[1]-PA[1])/22;
const planeAt=t=>{const k=Math.max(0,Math.min(1,t/PLT));return[PA[0]+(PB[0]-PA[0])*k,PA[1]+(PB[1]-PA[1])*k]};
let PU=[],AD=[],adN=0,PLN=null,CAN=null,xtT=0,mmT=0,lastA='';
const zipNear=()=>{if(!BR||me.hp<=0||me.pl||me.zp||me.cl)return null;const y=me.y||0;for(const z of(MAPS[map]&&MAPS[map].zip)||[]){
 if(Math.hypot(me.x-z.ax,me.z-z.az)<3.5&&Math.abs(y-z.ay)<1.5)return{z,rev:0};            // top end: ride down
 if(Math.hypot(me.x-z.bx,me.z-z.bz)<3.5&&Math.abs(y-z.by)<1.5)return{z,rev:1}}return null}; // bottom end: ride BACK up
// below a zipline end (ground or a lower floor)? climb up to it
const climbNear=()=>{if(!BR||me.hp<=0||me.pl||me.zp||me.cl||buy)return null;const y=me.y||0;if(y>gh(me.x,me.z,y)+.6)return null;let best=null,bd=1e9;
 for(const z of(MAPS[map]&&MAPS[map].zip)||[])for(const e of[[z.ax,z.ay,z.az],[z.bx,z.by,z.bz]]){const d=Math.hypot(me.x-e[0],me.z-e[2]);if(d<4&&y<e[1]-6&&d<bd){bd=d;best={x:e[0],y:e[1],z:e[2]}}}return best};
const ctxA=()=>{if(!BR||!running||me.hp<=0||buy)return null;if(me.vh||me.ps)return'out';if(me.pl)return'jump';if(me.zp||me.cl)return'let';if(inAir()&&!me.chute)return'chute';{const vn=vehNear();if(vn)return vn.k=='car'?'drive':'ride';if(seatNear())return'seat'}const zn=zipNear();if(zn)return zn.rev?'zipb':'zip';return climbNear()?'climb':null};
function chute(){const a=ctxA();if(a=='out'){if(me.ps)seatExit();else vehExit()}else if(a=='drive'||a=='ride')vehEnter(vehNear());else if(a=='seat')seatEnter(seatNear());else if(a=='jump'){me.pl=0;me.vy=0;me.top=me.y}else if(a=='chute')me.chute=true;else if(a=='zip'||a=='zipb'){const zn=zipNear();if(zn)me.zp={z:zn.z,t:0,rev:zn.rev}}else if(a=='climb'){const c=climbNear();if(c){me.cl=c;toast('🧗 Climbing... (press ⬇ to let go)',1.6)}}else if(a=='let'){me.zp=null;me.cl=null;me.vy=0}}
// ================= VEHICLES: cars 🚗 and motorbikes 🏍 parked along the roads (Battle Royale) =================
// Walk next to one -> DRIVE / RIDE button. Joystick (or WASD) = gas, brake/reverse and steering. EXIT button to get out.
// Run over an enemy fast = big damage. Your friends see you drive (position is shared).
const VC={car:{max:30,acc:9,brk:22,turn:1.55,r:1.05,o:1.3,cd:7.5,ch:2.6},moto:{max:36,acc:13,brk:24,turn:2.3,r:.7,o:0,cd:5.5,ch:2.2}};
const VCOL=[0xc0392b,0x2e86de,0xf1c40f,0x27ae60,0xecf0f1,0x2c3e50,0xe67e22];
let V=[],vSendT=0;
const myVid=()=>isHost?'h':(peer&&peer.id)||'g';
const PM=(m,x,y,z)=>{m.position.set(x,y,z);return m}; // place a mesh (three.js position is read-only, can't Object.assign it)
// ---- realistic vehicle models: every part is merged by material (few draw calls) and the materials are shared ----
function gMerge(items){
 const P=[],N=[],I=[];let nv=0;
 for(const it of items){const g=new T.BufferGeometry().copy(it.g);g.applyMatrix4(it.m);if(!g.attributes.normal)g.computeVertexNormals();
  const p=g.attributes.position.array,n=g.attributes.normal.array;
  for(let k=0;k<p.length;k++){P.push(p[k]);N.push(n[k])}
  const c=p.length/3;if(g.index){const ix=g.index.array;for(let k=0;k<ix.length;k++)I.push(ix[k]+nv)}else for(let k=0;k<c;k++)I.push(nv+k);
  nv+=c;g.dispose()}
 const o=new T.BufferGeometry();o.setAttribute('position',new T.Float32BufferAttribute(P,3));o.setAttribute('normal',new T.Float32BufferAttribute(N,3));o.setIndex(I);o.computeBoundingSphere();return o}
let VMt=null;
function vMats(){return VMt||(VMt={
 glass:new T.MeshStandardMaterial({color:0x0b1620,metalness:.9,roughness:.05,envMap:GENV,envMapIntensity:1.6,transparent:true,opacity:.6,depthWrite:false}),
 trim:gm(0x141416,.35,.5,.5),chrome:gm(0xdde2e8,1,.1,1.25),alloy:gm(0xaab1ba,.95,.22,1.1),
 rubber:new T.MeshStandardMaterial({color:0x0d0d0e,metalness:0,roughness:.96}),
 seat:new T.MeshStandardMaterial({color:0x2a2622,metalness:0,roughness:.9}),
 lamp:new T.MeshStandardMaterial({color:0xfff8e2,emissive:0xfff0b8,emissiveIntensity:.95,metalness:.3,roughness:.08}),
 tail:new T.MeshStandardMaterial({color:0x8a0b0b,emissive:0xff1a1a,emissiveIntensity:.75,metalness:.2,roughness:.2}),
 plate:new T.MeshStandardMaterial({color:0xf1f1ea,metalness:0,roughness:.6}),
 shirt:new T.MeshLambertMaterial({color:0x3b5d3a}),skin:new T.MeshLambertMaterial({color:0xd9a87a}),
 burnt:new T.MeshLambertMaterial({color:0x161412}),
 paint:VCOL.map(c=>new T.MeshStandardMaterial({color:c,metalness:.55,roughness:.26,envMap:GENV,envMapIntensity:1.15}))})}
function vBuild(){const bk=new Map(),e=new T.Euler(),q=new T.Quaternion(),p=new T.Vector3(),sc=new T.Vector3();
 const put=(mat,geo,x,y,z,rx,ry,rz,s)=>{e.set(rx||0,ry||0,rz||0);q.setFromEuler(e);p.set(x,y,z);if(s)sc.set(s[0],s[1],s[2]);else sc.set(1,1,1);let a=bk.get(mat);if(!a)bk.set(mat,a=[]);a.push({g:geo,m:new T.Matrix4().compose(p,q,sc)})};
 return{put,
  box:(mat,w,h,d,x,y,z,rx,ry,rz)=>put(mat,new T.BoxGeometry(w,h,d),x,y,z,rx,ry,rz),
  cyl:(mat,rt,rb,h,n,x,y,z,rx,ry,rz)=>put(mat,new T.CylinderGeometry(rt,rb,h,n),x,y,z,rx,ry,rz),
  sph:(mat,r,x,y,z,s,n)=>put(mat,new T.SphereGeometry(r,n||14,Math.max(6,(n||14)-4)),x,y,z,0,0,0,s),
  geo:(mat,g,x,y,z,rx,ry,rz)=>put(mat,g,x,y,z,rx,ry,rz),
  done:(grp,shoot,vi)=>{bk.forEach((it,mat)=>{const m=new T.Mesh(gMerge(it),mat);if(shoot){m.userData={vh:vi};m.castShadow=!mat.transparent;shoot.push(m)}else m.raycast=()=>{};grp.add(m)})}}}
// side profile (z along the car, y up; the nose is at -z) -> solid with rounded edges, width w
function vProf(pts,w,bev){const sh=new T.Shape();pts.forEach(([z,y],k)=>k?sh.lineTo(-z,y):sh.moveTo(-z,y));
 const g=new T.ExtrudeGeometry(sh,{depth:w-2*bev,bevelEnabled:true,bevelThickness:bev,bevelSize:bev,bevelSegments:3,curveSegments:1});
 g.translate(0,0,-(w-2*bev)/2);g.rotateY(Math.PI/2);return g}
function mkVeh(q,i){const g=new T.Group(),M=vMats(),P=M.paint[i%M.paint.length],body=[],wh=[],car=q.k=='car',PI=Math.PI;
 const mkWheel=(r,w,x,y,z,tor)=>{const a=new T.Group(),b=vBuild();a.position.set(x,y,z);
  if(tor){b.geo(M.rubber,new T.TorusGeometry(r*.78,r*.22,10,28).rotateY(PI/2),0,0,0);b.cyl(M.alloy,r*.58,r*.58,.05,22,0,0,0,0,0,PI/2);b.cyl(M.trim,r*.42,r*.42,.07,18,0,0,0,0,0,PI/2);b.cyl(M.alloy,r*.14,r*.14,.14,10,0,0,0,0,0,PI/2)}
  else{b.cyl(M.rubber,r,r,w,30,0,0,0,0,0,PI/2);b.cyl(M.alloy,r*.7,r*.7,w+.02,24,0,0,0,0,0,PI/2);b.cyl(M.trim,r*.5,r*.5,w+.034,20,0,0,0,0,0,PI/2);b.cyl(M.alloy,r*.13,r*.13,w+.07,10,0,0,0,0,0,PI/2)}
  const n=tor?8:5;for(let k=0;k<n;k++){const an=k*PI*2/n,y0=r*.33;b.box(M.alloy,tor?.05:w+.05,r*.62,tor?.025:.07,0,y0*Math.cos(an),y0*Math.sin(an),an,0,0)}
  b.done(a);g.add(a);wh.push(a)};
 const dummy=(x,y,z)=>{const r=new T.Group();r.add(PM(new T.Mesh(new T.BoxGeometry(.45,.5,.3),M.shirt),x,y,z),PM(new T.Mesh(new T.SphereGeometry(.15,10,8),M.skin),x,y+.38,z));r.visible=false;g.add(r);return r};
 const SEAT=car?[[.45,-.35],[-.45,.75],[.45,.75]]:[[0,.6]],pax=SEAT.map(([x,z])=>dummy(x,car?1.2:1.5,z));let rider;
 const b=vBuild(),{box,cyl,sph,geo}=b;
 if(car){
  geo(P,vProf([[2.12,.44],[2.19,.6],[2.16,.95],[1.95,1.07],[1.5,1.1],[-1.3,1.1],[-1.75,1.02],[-2.05,.93],[-2.19,.75],[-2.17,.52],[-2.1,.44]],1.84,.06),0,0,0);   // body
  geo(M.glass,vProf([[1.55,1.1],[1.15,1.72],[-.6,1.74],[-1.3,1.1]],1.64,.04),0,0,0);                                                                              // glass
  geo(P,vProf([[1.2,1.7],[-.65,1.72],[-.65,1.76],[1.2,1.74]],1.7,.03),0,0,0);                                                                                      // roof
  for(const s of[-1,1]){
   box(P,.06,.98,.07,s*.82,1.42,-.95,.8,0,0);box(P,.06,.77,.08,s*.82,1.41,1.35,-.545,0,0);box(P,.06,.66,.1,s*.83,1.45,.35);          // A, C, B pillars
   box(M.trim,.012,.7,.014,s*.925,.78,-.8);box(M.trim,.012,.7,.014,s*.925,.78,.38);box(M.trim,.012,.7,.014,s*.925,.78,1.4);          // door seams
   box(M.chrome,.014,.035,.17,s*.93,.98,-.25);box(M.chrome,.014,.035,.17,s*.93,.98,.75);                                          // door handles
   box(M.trim,.02,.09,2.9,s*.93,.5,0);box(P,.14,.1,.2,s*1.02,1.22,-1);box(M.trim,.05,.02,.06,s*.96,1.2,-1);                          // skirt, mirror
   box(M.chrome,.03,.03,1.7,s*.72,1.82,.3);                                                                                          // roof rails
   box(M.lamp,.46,.15,.09,s*.62,.86,-2.14,0,s*.12,0);box(M.lamp,.14,.07,.04,s*.7,.56,-2.23);                                         // headlights, fog lamps
   box(M.tail,.5,.16,.08,s*.62,.93,2.17,0,-s*.1,0);                                                                                  // tail lights
   for(const z of[-1.38,1.38])cyl(M.trim,.5,.5,.012,22,s*.926,.42,z,0,0,PI/2)}                                                      // wheel arches
  box(M.trim,1.7,.2,.08,0,.56,-2.2);box(M.trim,1,.18,.04,0,.7,-2.21);for(const y of[.65,.7,.75])box(M.chrome,.96,.015,.01,0,y,-2.235);box(M.plate,.5,.12,.015,0,.54,-2.25);
  box(M.trim,1.75,.2,.08,0,.56,2.2);box(M.plate,.5,.13,.015,0,.76,2.23);cyl(M.chrome,.05,.05,.16,10,.5,.46,2.24,PI/2,0,0);
  box(M.trim,1.55,.22,.45,0,1.24,-1.05);geo(M.trim,new T.TorusGeometry(.17,.02,6,18),-.45,1.36,-.72,-.5,0,0);                       // dashboard, steering wheel
  for(const s of[-1,1]){box(M.seat,.5,.12,.5,s*.45,1.2,-.2);box(M.seat,.5,.62,.12,s*.45,1.5,.1);box(M.seat,.22,.16,.1,s*.45,1.88,.1)}
  box(M.seat,1.4,.12,.5,0,1.2,.75);box(M.seat,1.4,.62,.12,0,1.5,1.05);
  [[-.88,-1.38],[.88,-1.38],[-.88,1.38],[.88,1.38]].forEach(([x,z])=>mkWheel(.42,.3,x,.42,z));
  rider=new T.Group();rider.add(PM(new T.Mesh(new T.BoxGeometry(.45,.5,.3),M.shirt),-.45,1.2,-.35),PM(new T.Mesh(new T.SphereGeometry(.15,10,8),M.skin),-.45,1.58,-.35))}
 else{
  mkWheel(.36,.18,0,.36,-.8,1);mkWheel(.39,.2,0,.39,.8,1);
  box(M.trim,.28,.3,.42,0,.62,0);cyl(M.trim,.075,.075,.24,12,0,.84,-.17,-.74,0,0);cyl(M.trim,.075,.075,.24,12,0,.84,.17,.74,0,0);cyl(M.alloy,.1,.1,.07,16,.15,.62,0,0,0,PI/2);cyl(M.alloy,.1,.1,.07,16,-.15,.62,0,0,0,PI/2);   // engine
  for(const s of[-1,1]){cyl(M.trim,.022,.022,.6,8,s*.08,.78,-.35,2.41,0,0);cyl(M.chrome,.026,.026,.78,10,s*.1,.76,-.675,.326,0,0);cyl(M.alloy,.036,.036,.3,10,s*.1,.5,-.75,.326,0,0);   // frame, fork
   box(M.trim,.05,.07,.7,s*.1,.45,.45);cyl(M.grips||M.trim,.027,.027,.13,10,s*.36,1.3,-.52,0,0,PI/2);cyl(M.chrome,.008,.008,.22,6,s*.3,1.4,-.55);box(M.trim,.12,.08,.015,s*.3,1.52,-.55);box(M.chrome,.1,.03,.03,s*.22,.48,.2)}
  sph(P,1,0,1.12,-.25,[.21,.19,.42],16);sph(P,1,0,1.1,.93,[.15,.1,.3],14);box(M.trim,.02,.16,.22,-.2,1.08,-.15);box(M.trim,.02,.16,.22,.2,1.08,-.15);  // tank, tail cowl, knee pads
  box(M.seat,.27,.09,.62,0,1,.42,-.05);box(P,.14,.03,.55,0,.76,-.85,.12);box(M.trim,.22,.03,.5,0,.84,1.05,-.2);                              // seat, fenders
  cyl(M.chrome,.018,.018,.78,10,0,1.3,-.52,0,0,PI/2);box(M.trim,.1,.07,.07,0,1.27,-.48);                                                     // handlebar, dash
  sph(P,.14,0,1.17,-.7,[1,1,.8],14);sph(M.lamp,.11,0,1.17,-.74,[1,1,.75],12);box(M.tail,.14,.05,.03,0,1.08,1.17);box(M.plate,.2,.12,.015,0,.82,1.22);   // headlight, tail light, plate
  cyl(M.chrome,.045,.045,1.11,10,.2,.535,.45,1.417,0,0);cyl(M.alloy,.062,.062,.4,12,.2,.62,.8,1.417,0,0);box(M.trim,.015,.03,.7,.12,.44,.45);cyl(M.chrome,.02,.02,.3,8,0,.7,.5,.5,0,0);   // exhaust, chain, shock
  rider=new T.Group();rider.add(PM(new T.Mesh(new T.BoxGeometry(.45,.6,.3),M.shirt),0,1.45,.15),PM(new T.Mesh(new T.SphereGeometry(.15,10,8),M.skin),0,1.9,.1),PM(new T.Mesh(new T.BoxGeometry(.5,.15,.15),M.shirt),0,1.35,-.3))}
 b.done(g,body,i);
 rider.visible=false;g.add(rider);g.traverse(o=>{if(o.isMesh&&!body.includes(o))o.raycast=()=>{}}); // only the body can be shot
 g.position.set(q.x,0,q.z);g.rotation.y=q.ry;bg.add(g);
 const mhp=car?300:150;
 return{i,k:q.k,x:q.x,z:q.z,y:0,ry:q.ry,v:0,vy:0,d:null,g,wh,rider,lt:0,tx:q.x,tz:q.z,ty:0,tr:q.ry,body,seat:SEAT,pax,ps:SEAT.map(()=>null),hp:mhp,mhp,dead:0,smT:0,la:null,bot:null}}
function vehNear(){if(!BR||FFA||!running||buy||me.hp<=0||me.vh||me.ps||me.pl||me.zp||me.cl||me.dn||inAir())return null;const y=me.y||0;if(y>gh(me.x,me.z,y)+.3)return null;
 let best=null,bd=1e9;for(const v of V){if(v.d||v.dead)continue;const d=Math.hypot(v.x-me.x,v.z-me.z);if(d<(v.k=='car'?3.3:2.3)&&Math.abs(v.y-y)<1.5&&d<bd){bd=d;best=v}}return best}
const vSend=v=>fxSend({t:'vh',i:v.i,x:+v.x.toFixed(2),z:+v.z.toFixed(2),y:+v.y.toFixed(2),r:+v.ry.toFixed(3),s:+v.v.toFixed(1),d:v.d});
function vehEnter(v){if(!v||v.d)return;me.vh=v;v.d=myVid();v.v=0;me.sl=null;me.pr=0;me.am=null;scoped=false;fire=false;sfx('swap');vSend(v);toast(v.k=='car'?'🚗 Driving · joystick = gas & steer':'🏍 Riding · joystick = gas & steer',2.2)}
function vehExit(){const v=me.vh;if(!v)return;me.vh=null;v.d=null;v.v=0;
 const rx=Math.cos(v.ry),rz=-Math.sin(v.ry),off=v.k=='car'?2.3:1.3;me.x=v.x-rx*off;me.z=v.z-rz*off;col(me,.4);me.y=gh(me.x,me.z,v.y+.6);me.vy=0;me.top=me.y;vSend(v);sfx('swap')}
function vehDrive(dt){const v=me.vh,C=VC[v.k];
 const f=-joy.y+(K.KeyW?1:0)-(K.KeyS?1:0),st=joy.x+(K.KeyD?1:0)-(K.KeyA?1:0);
 if(f>.1)v.v+=(v.v<0?C.brk:C.acc)*Math.min(1,f)*dt;
 else if(f<-.1)v.v-=(v.v>0?C.brk:C.acc*.6)*Math.min(1,-f)*dt;
 else{v.v*=Math.max(0,1-1.1*dt);if(Math.abs(v.v)<.3)v.v=0}
 if(K.Space)v.v*=Math.max(0,1-3*dt); // handbrake (PC)
 v.v=Math.max(-C.max*.3,Math.min(C.max,v.v));
 v.ry-=Math.max(-1,Math.min(1,st))*C.turn*dt*Math.min(1,Math.abs(v.v)/5)*Math.sign(v.v);
 const fx=-Math.sin(v.ry),fz=-Math.cos(v.ry);v.x+=fx*v.v*dt;v.z+=fz*v.v*dt;
 // bump into walls: test a front and a back point (cars are long), bounce back a little
 let mx=0,mz=0;for(const o of C.o?[C.o,-C.o]:[0]){const p={x:v.x+fx*o,z:v.z+fz*o,y:v.y+.3};col(p,C.r);mx+=p.x-(v.x+fx*o);mz+=p.z-(v.z+fz*o)}
 if(Math.hypot(mx,mz)>.01){v.x+=mx;v.z+=mz;const sp=Math.abs(v.v);if(sp>9){sfx('hurt');flash=Math.max(flash,.15);vDmg(v,(sp-8)*6,selfK(),true);if(sp>18)dmgMe((sp-18)*3)}v.v*=-.25;if(v.dead)return}
 const R=BRR-3;v.x=Math.max(-R,Math.min(R,v.x));v.z=Math.max(-R,Math.min(R,v.z));
 const g=gh(v.x,v.z,v.y+.3);if(v.y>g+.05){v.vy-=20*dt;v.y=Math.max(g,v.y+v.vy*dt)}else{v.y=g;v.vy=0}
 me.x=v.x;me.z=v.z;me.y=v.y;me.vy=0;me.top=me.y;me.sl=null;me.pr=0;
 // run over enemies
 if(Math.abs(v.v)>6){const hr=(v.k=='car'?1.9:1.1),d0=Math.round(Math.abs(v.v)*4);
  for(const b of bots){if(b.hp<=0||b.pl||b.air||b.team==myTeam||(b._rk||0)>now)continue;if(Math.hypot(b.x-v.x,b.z-v.z)<hr&&Math.abs((b.y||0)-v.y)<1.6){b._rk=now+.7;hitFlash(b.m);bloodPuff(new T.Vector3(b.x,(b.y||0)+1,b.z));sfx('hit');v.v*=.75;vDmg(v,4,selfK(),true);
   if(isHost){b.hp-=d0;reg('B'+b.i,'H','Vehicle',d0)}else if(hostConn&&hostConn.open)hostConn.send({t:'hit',i:b.i,d:d0,w:'Vehicle'})}}
  for(const id in rp){const q=rp[id];if(q.hp<=0||(!FFA&&q.team==myTeam)||(q._rk||0)>now)continue;if(Math.hypot(q.x-v.x,q.z-v.z)<hr&&Math.abs((q.y||0)-v.y)<1.6){q._rk=now+.7;hitFlash(rm[id]);sfx('hit');v.v*=.75;
   if(isHost)hurt(id,d0,'H','Vehicle');else if(hostConn&&hostConn.open)hostConn.send({t:'phit',id,d:d0,w:'Vehicle'})}}}
 vSendT-=dt;if(vSendT<=0){vSendT=.1;vSend(v)}
 toast((v.k=='car'?'🚗 ':'🏍 ')+Math.round(Math.abs(v.v)*3.6)+' km/h · 🔧 '+Math.max(0,Math.ceil(v.hp/v.mhp*100))+'%',.25)}
// ---- PASSENGER seats (RIDE): car = 3 passengers, motorbike = 1. Passengers CAN shoot and throw grenades ----
const seatW=(v,k)=>{const[sx,sz]=v.seat[k],c=Math.cos(v.ry),s_=Math.sin(v.ry);return[v.x+sx*c+sz*s_,v.z-sx*s_+sz*c]};
function seatNear(){if(!BR||FFA||!running||buy||me.hp<=0||me.vh||me.ps||me.pl||me.zp||me.cl||me.dn||inAir())return null;const y=me.y||0;
 for(const v of V){if(v.dead||!v.d)continue;if(typeof v.d=='string'&&v.d[0]=='~'){const bo=bots[+v.d.slice(1)];if(!bo||bo.team!=0)continue}const d=Math.hypot(v.x-me.x,v.z-me.z);if(d<(v.k=='car'?3.5:2.5)&&Math.abs(v.y-y)<1.6){const k=v.ps.indexOf(null);if(k>=0)return{v,k}}}return null}
function seatEnter(q){if(!q||q.v.ps[q.k])return;me.ps={v:q.v,k:q.k};q.v.ps[q.k]=myVid();me.sl=null;me.pr=0;me.am=null;fxSend({t:'vs',i:q.v.i,k:q.k,id:myVid()});sfx('swap');toast('🪑 You are a passenger · you can shoot!',2)}
function seatExit(){const q=me.ps;if(!q)return;me.ps=null;const v=q.v;v.ps[q.k]=null;fxSend({t:'vs',i:v.i,k:q.k,id:null});
 const sx=v.seat[q.k][0]||1,c=Math.cos(v.ry),s_=Math.sin(v.ry),o=Math.sign(sx)*(v.k=='car'?1.5:1.2),p=seatW(v,q.k);me.x=p[0]+o*c;me.z=p[1]-o*s_;col(me,.4);me.y=gh(me.x,me.z,v.y+.6);me.vy=0;me.top=me.y;sfx('swap')}
function seatFollow(){const q=me.ps,v=q.v;if(v.dead||me.hp<=0)return seatExit();const p=seatW(v,q.k);me.x=p[0];me.z=p[1];me.y=v.y+.25;me.vy=0;me.top=me.y;me.sl=null;me.pr=0}
// ---- VEHICLE DAMAGE: bullets, grenades and crashes. At 0 HP it EXPLODES (everybody inside is hurt very badly) ----
function vSmoke(v,dark){if(!bg)return;const c=Math.cos(v.ry),s_=Math.sin(v.ry),fz=v.k=='car'?-1.6:-.5,x=v.x+fz*s_,z=v.z+fz*c;
 const m=new T.Mesh(new T.SphereGeometry(.35,6,5),new T.MeshBasicMaterial({color:dark?0x1a1a1a:0x777777,transparent:true,opacity:.6,depthWrite:false}));m.position.set(x+(Math.random()-.5)*.5,v.y+1.2,z+(Math.random()-.5)*.5);m.raycast=()=>{};bg.add(m);const t0=performance.now();
 const step=()=>{const t=(performance.now()-t0)/1800;if(t>=1||!m.parent){if(m.parent)m.parent.remove(m);m.geometry.dispose();m.material.dispose();return}m.position.y+=.03;m.scale.setScalar(1+t*3);m.material.opacity=.6*(1-t);requestAnimationFrame(step)};requestAnimationFrame(step)}
function vSpark(p){if(!bg)return;const m=new T.Mesh(new T.SphereGeometry(.06,5,4),new T.MeshBasicMaterial({color:0xffd060,transparent:true}));m.position.copy(p);m.raycast=()=>{};bg.add(m);const t0=performance.now();
 const step=()=>{const t=(performance.now()-t0)/150;if(t>=1){bg.remove(m);m.geometry.dispose();m.material.dispose();return}m.scale.setScalar(1+t*2);m.material.opacity=1-t;requestAnimationFrame(step)};requestAnimationFrame(step)}
function vDmg(v,d,from,send){if(!v||v.dead||d<=0)return;v.hp-=d;if(from)v.la=from;if(send)fxSend({t:'vd',i:v.i,d:Math.round(d),a:from||null});if(v.hp<=0)vBoom(v)}
function vBoom(v){if(v.dead)return;v.dead=1;v.hp=0;v.v=0;v.smT=30;
 const inside=me.vh===v||(me.ps&&me.ps.v===v);if(me.vh===v)vehExit();if(me.ps&&me.ps.v===v)seatExit();
 if(isHost)v.ps.forEach(id=>{const bb=bAt(id);if(bb&&bb.hp>0&&bb.vp){bb.hp-=150;if(v.la)reg('B'+bb.i,v.la,'Explosion',150);botUnride(bb,true)}});
 v.d=null;v.ps=v.ps.map(()=>null);v.rider.visible=false;v.pax.forEach(p=>p.visible=false);
 v.g.traverse(o=>{if(o.isMesh)o.material=vMats().burnt});v.g.rotation.z=v.k=='moto'?1.2:.06; // burnt wreck
 if(isHost&&v.bot){const bb=v.bot;botLeave(bb,v,1);bb.hp-=150;if(v.la)reg('B'+bb.i,v.la,'Explosion',150)}
 addBoom(v.x,v.y+.8,v.z);flash=Math.max(flash,.3);
 const pt=new T.Vector3(v.x,v.y+1,v.z);
 if(inside&&me.hp>0){me.hp-=150;flash=.7;sfx('hurt')} // inside the car when it blows up = almost always dead
 else{const s0=dmgAt(pt,me.x,(me.y||0)+.9,me.z,120);if(s0>0)dmgMe(s0*.6)}
 if(isHost)bots.forEach(b=>{if(b.hp<=0||b.pl||b.air)return;const d=dmgAt(pt,b.x,(b.y||0)+.9,b.z,140);if(d>0){b.hp-=d;if(v.la)reg('B'+b.i,v.la,'Explosion',d)}});
 toast(v.k=='car'?'💥 Car destroyed!':'💥 Motorbike destroyed!',1.6)}
function vehTick(dt){const mine=myVid();
 for(const v of V){
  if(v.d&&v.d!==mine&&now-v.lt>3)v.d=null; // driver left the game
  if(v.d&&v!==me.vh){const k=Math.min(1,dt*10);v.x+=(v.tx-v.x)*k;v.z+=(v.tz-v.z)*k;v.y+=(v.ty-v.y)*k;v.ry=lerpA(v.ry,v.tr,k)}
  v.g.position.set(v.x,v.y,v.z);v.g.rotation.y=v.ry;v.g.visible=v===me.vh||(Math.abs(v.x-me.x)<175&&Math.abs(v.z-me.z)<175);
  if(v.dead){if(v.smT>0){v.smT-=dt;v._sp=(v._sp||0)-dt;if(v._sp<=0){v._sp=.18;vSmoke(v,1)}}continue}
  v.rider.visible=!!v.d;v.pax.forEach((p,k)=>p.visible=!!v.ps[k]&&!(me.ps&&me.ps.v===v&&me.ps.k==k&&!TP())); // don't block your own view
  if(v.hp<v.mhp*.35){v._sp=(v._sp||0)-dt;if(v._sp<=0){v._sp=.3;vSmoke(v,v.hp<v.mhp*.15)}} // damaged: smoking
  if(v.k=='moto')v.g.rotation.z=v.d?Math.max(-.3,Math.min(.3,(v.sv||0))):.12; // kickstand lean when parked
  const spin=v.v*dt/.4;v.wh.forEach(w=>w.rotation.x-=spin)}
 if(me.vh&&me.hp<=0)vehExit();if(me.ps&&me.hp<=0)seatExit()}
function vehRecv(d){const v=V[d.i];if(!v)return;
 if(d.t=='vd'){vDmg(v,d.d,d.a,false);return}
 if(d.t=='vs'){if(!(me.ps&&me.ps.v===v&&me.ps.k==d.k))v.ps[d.k]=d.id;return}
 if(v===me.vh||v.dead)return;v.tx=d.x;v.tz=d.z;v.ty=d.y;v.tr=d.r;v.v=d.s;v.d=d.d;v.lt=now;if(!d.d){v.x=d.x;v.z=d.z;v.y=d.y;v.ry=d.r;v.v=0}}
function vehCam(){const v=me.vh,C=VC[v.k];
 if(Math.abs(v.v)>2)yaw=lerpA(yaw,v.ry,Math.min(1,.04+Math.abs(v.v)*.004)); // camera swings behind the vehicle
 const pp=Math.max(-1,Math.min(.25,pitch))-.2,cp=Math.cos(pp),sp=Math.sin(pp),o=new T.Vector3(v.x,v.y+C.ch,v.z),d=new T.Vector3(Math.sin(yaw)*cp,-sp,Math.cos(yaw)*cp).normalize();
 let L=C.cd;tpRc.set(o,d);tpRc.far=L+.3;const h=tpRc.intersectObjects(WN(v.x-9,v.z-9,v.x+9,v.z+9))[0];if(h)L=Math.max(1,h.distance-.3);
 cam.position.copy(o).addScaledVector(d,L);if(cam.position.y<.4)cam.position.y=.4;cam.rotation.set(pp,yaw,0)}

// ================= BOTS + VEHICLES (Battle Royale) =================
// Bots grab any free car / motorbike nearby right away, drive to the zone or toward a player, run people over,
// and when they see an enemy close up they jump out and wait in ambush with the gun up. Teammates drive to catch up with you.
const bAng=a=>{while(a>Math.PI)a-=6.2832;while(a<-Math.PI)a+=6.2832;return a};
const bAt=id=>typeof id=='string'&&id[0]=='~'?bots[+id.slice(1)]:null;
// does bot b trust the driver of v? teammates ride with me / my friends / teammate bots; enemies ride with their own squad
function botDrvOK(b,v){const d=v.d;if(!d)return false;const o=bAt(d);
 if(b.team==0)return d==myVid()||(o&&o.team==0)||(!o&&!FFA&&rp[d]&&rp[d].team==myTeam);
 return !!o&&o.team!=0&&b.es!=null&&o.es===b.es}
function botRide(b,v,k){b.vp={v,k,t:0,nd:0,id:0};v.ps[k]='~'+b.i;b.vsk=null;b.vsk2=null;b.vst=0;fxSend({t:'vs',i:v.i,k,id:'~'+b.i});const p=seatW(v,k);b.x=p[0];b.z=p[1];b.y=v.y+.25}
function botUnride(b,dead){const q=b.vp;if(!q)return;b.vp=null;const v=q.v;if(v.ps[q.k]==='~'+b.i)v.ps[q.k]=null;fxSend({t:'vs',i:v.i,k:q.k,id:null});
 const p=seatW(v,q.k),sx=(v.seat[q.k][0]||1),o=Math.sign(sx)*(v.k=='car'?1.6:1.2),c=Math.cos(v.ry),s_=Math.sin(v.ry);b.x=p[0]+o*c;b.z=p[1]-o*s_;
 if(!dead&&!v.dead){col(b,.5);b.y=gh(b.x,b.z,v.y+.6,false)}b.vy=0;b.vsk2=null;b.vt4=3}
function botSeekSeat(b,dt,nv){
 if(!V.length||b.vh||b.vp||b.pl||b.air||b.dn||(b.cs&&b.cs!=3)||(b.y||0)>.8)return null;
 b.vt4=(b.vt4||0)-dt;
 if(b.vsk2&&(b.vsk2.dead||!b.vsk2.d||b.vsk2.ps.indexOf(null)<0||!botDrvOK(b,b.vsk2)))b.vsk2=null;
 if(!b.vsk2){if(b.vt4>0)return null;b.vt4=.5+Math.random()*.4;let best=null,bd=b.team==0?32:45;
  for(const v of V){if(v.dead||!v.d||v.ps.indexOf(null)<0||Math.abs(v.y-(b.y||0))>1.5||Math.abs(v.v)>16||!botDrvOK(b,v))continue;const d=Math.hypot(v.x-b.x,v.z-b.z);if(d<bd){bd=d;best=v}}
  if(!best)return null;b.vsk2=best;b.vsT2=0}
 const v=b.vsk2;b.vsT2=(b.vsT2||0)+dt;if(b.vsT2>16){b.vsk2=null;b.vt4=4;return null}
 const k=v.ps.indexOf(null),d=Math.hypot(v.x-b.x,v.z-b.z);
 if(d<(v.k=='car'?3.1:2.3)&&k>=0){botRide(b,v,k);return null}
 return nv(v.x-b.x,v.z-b.z)}
// shoot from a moving car (driver and passengers): a bit less accurate than on foot
function botFire(b,t,bd,mult){const D=DF[diff];if(!(FFA||b.gun)||b.rc>0||b.cd>0||bd>Math.min(D.vis,D.ex?110:D.pro?85:60))return;
 b.cd=D.rate*(.9+Math.random()*.6)*1.1;let hp=(D.ex?D.acc*Math.max(.7,1-bd/150):D.pro?D.acc*Math.max(.5,1-bd/120):D.acc*Math.max(.25,1-bd/55))*mult;
 if((t===me&&me.pr)||(t!==me&&t.cr))hp*=.75;if(t===me&&(me.vh||me.ps))hp*=.75;
 sfx(b.m4?'m4':'ak',b.x,b.z);noise(b.x,b.z,'B'+b.i);
 if(Math.random()<hp){const dm=D.dmg;if(t===me)hurt('h',dm,'B'+b.i,null);else if(t.i==null){const pid=Object.keys(rp).find(q=>rp[q]===t);if(pid)hurt(pid,dm,'B'+b.i,null)}else{t.hp-=dm;reg('B'+t.i,'B'+b.i,null,dm)}}}
function botPass(b,dt,t,bd){const q=b.vp,v=q.v,p=seatW(v,q.k);b.x=p[0];b.z=p[1];b.y=v.y+.25;b.vy=0;b.ry=t?Math.atan2(t.x-b.x,t.z-b.z):v.ry+Math.PI;if(t)botFire(b,t,bd,.7)}
function botEnter(b,v){b.vh=v;v.bot=b;v.d='~'+b.i;b.vwait=0;b.vbd=0;
 if(b.team!=0&&b.es!=null&&v.ps.indexOf(null)>=0&&bots.some(o=>o!==b&&o.es===b.es&&o.hp>0&&!o.vh&&!o.vp&&!o.pl&&!o.air&&Math.hypot(o.x-v.x,o.z-v.z)<38))b.vbd=now+6; // wait a few seconds so the squad can jump in
v.v=0;v.lt=now;b.vsk=null;b.vst=0;b.vbk=0;b.vstk=0;b.vg=null;b.px2=v.x;b.pz2=v.z;b.pt3=.6;b.vs2=0;vSend(v)}
function botLeave(b,v,dead){if(!v)return;if(v.bot===b)v.bot=null;v.ps.forEach(id=>{const o=bAt(id);if(o&&o.vp&&o.vp.v===v)botUnride(o,!!dead)});if(v.d==='~'+b.i)v.d=null;b.vh=null;v.v*=.3;
 if(!dead&&!v.dead){const rx=Math.cos(v.ry),rz=-Math.sin(v.ry),off=v.k=='car'?2.3:1.3;b.x=v.x-rx*off;b.z=v.z-rz*off;col(b,.5);b.y=gh(b.x,b.z,v.y+.6,false);b.vy=0}else{b.x=v.x;b.z=v.z}
 vSend(v)}
function botSeekVeh(b,dt,hum,Z,nv){
 if(!V.length||b.vh||b.pl||b.air||b.dn||(b.cs&&b.cs!=3)||(b.y||0)>.8)return null;
 if(b.team==0&&!(me.hp>0&&Math.hypot(me.x-b.x,me.z-b.z)>45)&&!(Math.hypot(b.x-Z.cx,b.z-Z.cz)>Z.r-6))return null; // teammates only drive to catch up / escape the zone
 b.vt2=(b.vt2||0)-dt;
 if(b.vsk&&(b.vsk.d||b.vsk.dead))b.vsk=null;
 if(!b.vsk){if(b.vt2>0)return null;b.vt2=.7+Math.random()*.5;let best=null,bd=b.team==0?40:85;
  for(const v of V){if(v.d||v.dead||v.hp<v.mhp*.45||Math.abs(v.y-(b.y||0))>1.5)continue;const d=Math.hypot(v.x-b.x,v.z-b.z);if(d<bd){bd=d;best=v}}
  if(!best)return null;b.vsk=best;b.vsT=0}
 const v=b.vsk;b.vsT=(b.vsT||0)+dt;if(b.vsT>28){b.vsk=null;return null}
 const d=Math.hypot(v.x-b.x,v.z-b.z);
 if(d<(v.k=='car'?2.3:1.6)){botEnter(b,v);return null}
 return nv(v.x-b.x,v.z-b.z)}
function botDrive(b,dt,t,bd,hum){
 const v=b.vh,C=VC[v.k],Z=brZ,D=DF[diff];if(!v||!Z)return;
 if(v.dead||v.hp<v.mhp*.3){botLeave(b,v);return}
 b.vst=(b.vst||0)+dt;if(b.vst>70){botLeave(b,v);return}
 let gx=null,gz=null,ram=false,idle=false;const pax=v.ps.some(x=>x);
 const out=(x,z)=>Math.hypot(x-Z.cx,z-Z.cz)>Z.r-10,nx=Z.nr!=null?Z.nx:Z.cx,nz=Z.nr!=null?Z.nz:Z.cz;
 if(t){ // enemy seen: too close to stop -> run them over, else jump out and fight / ambush
  if(pax)botFire(b,t,bd,.45); // the driver shoots too
  if(bd<28&&!pax&&!(bd<14&&Math.abs(v.v)>8)){botLeave(b,v);b.amb=now+3+Math.random()*3;b.lm={x:t.x,z:t.z,t:now};b.rc=0;return}
  gx=t.x;gz=t.z;ram=true;
  if(pax&&bd<14){const a=now*.7+b.i;gx=t.x+Math.cos(a)*26;gz=t.z+Math.sin(a)*26} // drive circles around the enemy while everybody shoots
 }
 else if(b.team==0){const myRide=me.ps&&me.ps.v===v,dm=Math.hypot(me.x-v.x,me.z-v.z);
  if(myRide){ // I am riding with the squad: drive to the safe zone, then roam inside it
   if(out(v.x,v.z)||(Z.nr!=null&&Math.hypot(v.x-nx,v.z-nz)>Z.nr-8)){gx=nx;gz=nz}
   else{b.vgt=(b.vgt||0)-dt;if(!b.vg||b.vgt<=0||Math.hypot(b.vg[0]-v.x,b.vg[1]-v.z)<10){const a=Math.random()*6.283,d=12+Math.random()*Math.max(10,(Z.nr!=null?Z.nr:Z.r)*.45);b.vg=[nx+Math.cos(a)*d,nz+Math.sin(a)*d];b.vgt=9}gx=b.vg[0];gz=b.vg[1]}}
  else if(me.hp>0&&dm>14){gx=me.x;gz=me.z;b.vwait=0}
  else{idle=true;b.vwait=(b.vwait||0)+dt;if(b.vwait>(pax?14:8)){botLeave(b,v);return}} // stop next to you and wait so you (and the squad) can get in
 }
 else if(out(v.x,v.z)||(Z.nr!=null&&Math.hypot(v.x-nx,v.z-nz)>Z.nr-8)){gx=nx;gz=nz}
 else{let hn=null,hd=1e9;for(const h of hum){const d=Math.hypot(h.e.x-v.x,h.e.z-v.z);if(d<hd){hd=d;hn=h.e}}
  if(hn&&hd>24){b.vgt=(b.vgt||0)-dt;if(!b.vg||b.vgt<=0){b.vg=[hn.x+(Math.random()-.5)*2*D.se,hn.z+(Math.random()-.5)*2*D.se];b.vgt=5}gx=b.vg[0];gz=b.vg[1]}
  else if(pax&&hn){const a=now*.5+b.i;gx=hn.x+Math.cos(a)*30;gz=hn.z+Math.sin(a)*30} // giragira around the players while the squad shoots from the seats
  else{botLeave(b,v);b.amb=now+2+Math.random()*3;return}}
 if(!idle&&b.vbd>now&&!t&&v.ps.indexOf(null)>=0)idle=true; // waiting for the squad to board
 if(idle){v.v*=Math.max(0,1-3*dt);if(Math.abs(v.v)<.2)v.v=0;const fx0=-Math.sin(v.ry),fz0=-Math.cos(v.ry);v.x+=fx0*v.v*dt;v.z+=fz0*v.v*dt;b.x=v.x;b.z=v.z;b.y=v.y;b.ry=v.ry;v.tx=v.x;v.tz=v.z;v.ty=v.y;v.tr=v.ry;v.lt=now;b.vs2-=dt;if(b.vs2<=0){b.vs2=.1;vSend(v)}return}
 const dx=gx-v.x,dz=gz-v.z,dist=Math.hypot(dx,dz);
 if(!ram&&dist<9){botLeave(b,v);b.amb=now+2+Math.random()*3;return}
 const da=bAng(Math.atan2(-dx,-dz)-v.ry);
 b.pt3-=dt;if(b.pt3<=0){b.pt3=.6;const mv=Math.hypot(v.x-b.px2,v.z-b.pz2);
  if(mv<.9&&(b.vbk||0)<=0){b.vbk=1.1;b.vsd=Math.random()<.5?1:-1;b.vstk=(b.vstk||0)+1;if(b.vstk>4){botLeave(b,v);return}}else if(mv>3)b.vstk=0;b.px2=v.x;b.pz2=v.z}
 let f,st;
 if(b.vbk>0){b.vbk-=dt;f=-1;st=b.vsd}
 else{st=-Math.max(-1,Math.min(1,da*2.2));f=Math.abs(da)>1.6?.35:1;if(!ram&&dist<20)f=Math.min(f,.45);if(Math.abs(v.v)>12&&Math.abs(da)>.9)f=0}
 if(f>.1)v.v+=(v.v<0?C.brk:C.acc)*Math.min(1,f)*dt;
 else if(f<-.1)v.v-=(v.v>0?C.brk:C.acc*.6)*Math.min(1,-f)*dt;
 else{v.v*=Math.max(0,1-1.1*dt)}
 v.v=Math.max(-C.max*.3,Math.min(C.max*.9,v.v));
 v.ry-=Math.max(-1,Math.min(1,st))*C.turn*dt*Math.min(1,Math.abs(v.v)/5)*Math.sign(v.v);
 const fx=-Math.sin(v.ry),fz=-Math.cos(v.ry);v.x+=fx*v.v*dt;v.z+=fz*v.v*dt;
 let mx=0,mz=0;for(const o of C.o?[C.o,-C.o]:[0]){const p={x:v.x+fx*o,z:v.z+fz*o,y:v.y+.3};col(p,C.r);mx+=p.x-(v.x+fx*o);mz+=p.z-(v.z+fz*o)}
 if(Math.hypot(mx,mz)>.01){v.x+=mx;v.z+=mz;const sp=Math.abs(v.v);if(sp>9){vDmg(v,(sp-8)*6,null,true);if(v.dead)return;b.vbk=.9;b.vsd=Math.random()<.5?1:-1}v.v*=-.25}
 const R=BRR-3;v.x=Math.max(-R,Math.min(R,v.x));v.z=Math.max(-R,Math.min(R,v.z));
 const g=gh(v.x,v.z,v.y+.3);if(v.y>g+.05){v.vy-=20*dt;v.y=Math.max(g,v.y+v.vy*dt)}else{v.y=g;v.vy=0}
 b.x=v.x;b.z=v.z;b.y=v.y;b.ry=v.ry;v.tx=v.x;v.tz=v.z;v.ty=v.y;v.tr=v.ry;v.lt=now;
 // run over enemies
 if(Math.abs(v.v)>6){const hr=v.k=='car'?1.9:1.1,d0=Math.round(Math.abs(v.v)*4);
  if(b.team!=0&&me.hp>0&&!me.vh&&!me.ps&&!me.pl&&(me._rk||0)<=now&&Math.hypot(me.x-v.x,me.z-v.z)<hr&&Math.abs((me.y||0)-v.y)<1.6){me._rk=now+.7;v.v*=.75;vDmg(v,4,null,true);hurt('h',d0,'B'+b.i,'Vehicle')}
  for(const id in rp){const q=rp[id];if(q.hp<=0||q.gh||(b.team==0&&q.team!=1)||(q._rk||0)>now)continue;if(Math.hypot(q.x-v.x,q.z-v.z)<hr&&Math.abs((q.y||0)-v.y)<1.6){q._rk=now+.7;v.v*=.75;vDmg(v,4,null,true);hurt(id,d0,'B'+b.i,'Vehicle')}}
  for(const o of bots){if(o===b||o.hp<=0||o.pl||o.air||o.vh||(b.team==0&&o.team==0)||(b.es!=null&&o.es===b.es)||o.vp||(o._rk||0)>now)continue;if(Math.hypot(o.x-v.x,o.z-v.z)<hr&&Math.abs((o.y||0)-v.y)<1.6){o._rk=now+.7;v.v*=.75;vDmg(v,4,null,true);o.hp-=d0;reg('B'+o.i,'B'+b.i,'Vehicle',d0)}}}
 b.vs2-=dt;if(b.vs2<=0){b.vs2=.1;vSend(v)}}
const vDrv=id=>V.some(v=>v.d==id||v.ps.includes(id));
function toast(t,d){xtT=now+(d||2.5);const e=$('xt');if(e.textContent!=t)e.textContent=t;e.classList.remove('h')}
function useMed(){if(BR&&running&&me.hp>0&&(me.med||0)>0&&me.hp<100){me.med--;me.hp=Math.min(100,me.hp+50);toast('💊 +50 HP',1.2)}}
// ---- BAG: Lv0 3 slots, Lv1 6, Lv2 10, Lv3 15. Medkit = 1 slot, grenade = 1 slot, ammo pack = 1 slot ----
const BAG=[{n:'No bag',cap:3},{n:'Bag Lv1',cap:6},{n:'Bag Lv2',cap:10},{n:'Bag Lv3',cap:15}];
const bagCap=()=>BAG[me.bag||0].cap,bagUsed=()=>(me.med||0)+(inv.gl||0)+(inv.sm||0)+(me.ap||0);
function addItem(k,n){let g=0;for(let i=0;i<n;i++){if(bagUsed()>=bagCap())break;if(k=='med')me.med=(me.med||0)+1;else if(k=='gl')inv.gl=(inv.gl||0)+1;else me.ap=(me.ap||0)+1;g++}return g}
function take(k,n){ // returns true when the item was taken (full bag leaves it on the floor)
 if(k.length==4&&k.slice(0,3)=='bag'){const L=+k[3],c=me.bag||0;if(L>c){me.bag=L;toast('🎒 '+BAG[L].n+' · '+BAG[L].cap+' slots ('+bagUsed()+'/'+BAG[L].cap+')',2.4);return true}toast('🎒 Naa na ka\'y '+BAG[c].n+' (parehas o mas maayo)',1.6);return false}
 if(k=='arm'){inv.armor=2;toast('🦺 Heavy Armor!',2);return true}
 if(k=='med'||k=='ammo'||k=='gren'){const g=addItem(k=='med'?'med':k=='gren'?'gl':'ap',k=='gren'?(n||2):1);
  if(!g){toast('🎒 Bag full '+bagUsed()+'/'+bagCap()+' · use 💊 or find a bigger bag',2.4);return false}
  toast(k=='med'?'💊 Medkit +1 · press 💊 (X) to heal':k=='ammo'?'🔫 Ammo pack +1 (auto-reload when out of reserve)':'💣 Grenade +'+g,2);return true}
 if(k=='sup'){me.bag=Math.max(me.bag||0,2);addItem('med',2);addItem('gl',3);inv.armor=2;toast('🎁 SUPPLY: '+BAG[me.bag].n+' + 2 medkit + heavy armor + grenades',2.6);return true}
 me.bag=3;me.hp=100;inv.armor=2;addItem('med',5);addItem('gl',5);addItem('ap',2);toast('📦 AIRDROP: Bag Lv3 + full HP + heavy armor + 5 medkit!',3);return true}

// ================= BR WEAPON LOOT: everything is lying on the ground, swap when you find a better one =================
const WTIER={usp:0,glock:0,mp5:1,nova:1,scout:1,vector:2,ak:2,m4:2,awp:3},WCOL=[0xdddddd,0x4aa3ff,0xb060ff,0xffcc22],WTXT=['#fff','#7cc0ff','#d6a6ff','#ffd84a'];
const wpk=k=>k&&k.length>2&&k[0]=='w'&&k[1]=='_'?k.slice(2):null; // 'w_ak' -> 'ak'
const wOK=id=>!!WD[id]&&wm!='kn'&&(wm!='sn'||!!WD[id].sn);
let wDis=-1,wCand=-1,wHint=0,wUid=0,wShown=-2;const WLB={};
function wLabel(id){if(WLB[id])return WLB[id];const c=document.createElement('canvas');c.width=260;c.height=64;const g=c.getContext('2d'),t=WTIER[id]||0;
 g.fillStyle='rgba(0,0,0,.66)';g.fillRect(0,0,260,64);g.strokeStyle=WTXT[t];g.lineWidth=3;g.strokeRect(1.5,1.5,257,61);
 g.drawImage(wIconCv(id,104,40),8,12);g.fillStyle=WTXT[t];g.font='bold 24px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(WD[id].n,184,32);
 const sp=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),transparent:true,depthTest:false}));sp.scale.set(2.7,.67,1);return WLB[id]=sp.material}
// ---- weapon icons (side view drawn from the real gun parts) used in the bag, the labels and the swap prompt ----
const WIC={};
function wIconCv(id,W,H){const G=GP[id]||GP.ak,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;G.p.forEach(([w,h,d,x,y,z])=>{x0=Math.min(x0,z-d/2);x1=Math.max(x1,z+d/2);y0=Math.min(y0,y-h/2);y1=Math.max(y1,y+h/2)});
 const s=Math.min((W-10)/(x1-x0),(H-8)/(y1-y0)),ox=(W-(x1-x0)*s)/2,oy=(H-(y1-y0)*s)/2,X=v=>ox+(x1-v)*s,Y=v=>oy+(y1-v)*s;
 const lift=col=>{const r=col>>16&255,gg=col>>8&255,b=col&255,k=.42;return'rgb('+((r*(1-k)+150*k)|0)+','+((gg*(1-k)+156*k)|0)+','+((b*(1-k)+166*k)|0)+')'};
 g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=3;g.shadowOffsetY=1.5;
 G.p.forEach(([w,h,d,x,y,z,col,rx])=>{const cx=X(z),cy=Y(y),pw=Math.max(2,d*s),ph=Math.max(2,h*s);g.save();g.translate(cx,cy);if(rx)g.rotate(-rx);
  g.fillStyle=lift(col);g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=1;const r=Math.min(3,ph/2,pw/2);
  g.beginPath();g.moveTo(-pw/2+r,-ph/2);g.lineTo(pw/2-r,-ph/2);g.quadraticCurveTo(pw/2,-ph/2,pw/2,-ph/2+r);g.lineTo(pw/2,ph/2-r);g.quadraticCurveTo(pw/2,ph/2,pw/2-r,ph/2);g.lineTo(-pw/2+r,ph/2);g.quadraticCurveTo(-pw/2,ph/2,-pw/2,ph/2-r);g.lineTo(-pw/2,-ph/2+r);g.quadraticCurveTo(-pw/2,-ph/2,-pw/2+r,-ph/2);g.fill();g.stroke();g.restore()});
 return c}
const wIcon=(id,W,H)=>{const k=id+'|'+W+'|'+H;return WIC[k]||(WIC[k]=wIconCv(id,W,H).toDataURL())};
// ---- spinning loot model: the same detailed gun that you hold (round barrels, scope, rails), a glow, a ring and a light beam ----
const GLOWT=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(.4,'rgba(255,255,255,.35)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);return new T.CanvasTexture(c)})();
function fitModel(m,len){const bb=new T.Box3().setFromObject(m),c=bb.getCenter(new T.Vector3()),sz=bb.getSize(new T.Vector3()),k=len/Math.max(sz.x,sz.z,.2);m.position.set(-c.x,-c.y,-c.z);const p=new T.Group();p.add(m);p.scale.setScalar(k);return p}
function mkGunPickup(x,y,z,id){
 const t=WTIER[id]||0,g=new T.Group(),col=WCOL[t];
 g.userData.lz=()=>{g.userData.lz=null;const gm_=lobGunC(id);if(gm_){const p=fitModel(gm_,id=='knife'||id=='usp'||id=='glock'?1.1:2.1);p.rotation.z=.12;g.add(p)}};
 const glow=new T.Sprite(new T.SpriteMaterial({map:GLOWT,color:col,transparent:true,opacity:.55,blending:T.AdditiveBlending,depthWrite:false}));glow.scale.set(3,1.6,1);g.add(glow);
 const ring=new T.Mesh(new T.RingGeometry(.62,.86,28),new T.MeshBasicMaterial({color:col,transparent:true,opacity:.75,side:T.DoubleSide,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=-.82;g.add(ring);
 const disc=new T.Mesh(new T.CylinderGeometry(.62,.62,.04,24),new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.35}));disc.position.y=-.84;g.add(disc);
 const beam=new T.Mesh(new T.CylinderGeometry(.05,.18,2.6,10,1,true),new T.MeshBasicMaterial({color:col,transparent:true,opacity:.28,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false}));beam.position.y=.5;g.add(beam);
 const sp=new T.Sprite(wLabel(id));sp.position.y=1.35;g.add(sp);
 g.position.set(x,y+.95,z);bg.add(g);return g}
// ---- BLUE LOOT BOX: an enemy that dies drops the weapons he was carrying in here ----
const CRL={};
function crLabel(ws){const k=ws.join('+');if(CRL[k])return CRL[k];const c=document.createElement('canvas');c.width=300;c.height=84;const g=c.getContext('2d');
 g.fillStyle='rgba(8,24,60,.78)';g.fillRect(0,0,300,84);g.strokeStyle='#4aa3ff';g.lineWidth=3;g.strokeRect(1.5,1.5,297,81);
 g.fillStyle='#9fd0ff';g.font='bold 15px system-ui,sans-serif';g.textAlign='center';g.fillText('📦 LOOT BOX',150,19);
 ws.forEach((id,i)=>{const W=ws.length,cx=150+(i-(W-1)/2)*136,t=WTIER[id]||0;g.drawImage(wIconCv(id,96,30),cx-48,24);g.fillStyle=WTXT[t];g.font='bold 14px system-ui,sans-serif';g.fillText(WD[id].n,cx,72)});
 const sp=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),transparent:true,depthTest:false}));sp.scale.set(3.4,.95,1);return CRL[k]=sp.material}
function mkCrateModel(x,y,z,ws){const g=new T.Group(),B=0x2a8cff;
 const body=new T.Mesh(new T.BoxGeometry(.9,.9,.9),new T.MeshStandardMaterial({color:0x1a6dff,emissive:0x0b44c8,emissiveIntensity:.85,metalness:.35,roughness:.3,transparent:true,opacity:.8,envMap:GENV}));g.add(body);
 g.add(new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(.95,.95,.95)),new T.LineBasicMaterial({color:0xd6ebff})));
 const band=new T.Mesh(new T.BoxGeometry(.96,.14,.96),new T.MeshStandardMaterial({color:0x0a2f78,metalness:.6,roughness:.4}));g.add(band);
 const core=new T.Mesh(new T.OctahedronGeometry(.26),new T.MeshBasicMaterial({color:0xaedcff}));g.add(core);
 const glow=new T.Sprite(new T.SpriteMaterial({map:GLOWT,color:B,transparent:true,opacity:.7,blending:T.AdditiveBlending,depthWrite:false}));glow.scale.set(3.2,3.2,1);g.add(glow);
 const ring=new T.Mesh(new T.RingGeometry(.7,.98,30),new T.MeshBasicMaterial({color:B,transparent:true,opacity:.8,side:T.DoubleSide,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=-.6;g.add(ring);
 const beam=new T.Mesh(new T.CylinderGeometry(.06,.22,3.2,10,1,true),new T.MeshBasicMaterial({color:B,transparent:true,opacity:.3,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false}));beam.position.y=1;g.add(beam);
 ws.forEach((id,i)=>{const m=lobGunC(id);if(!m)return;const p=fitModel(m,.95);p.position.set(0,.98+i*.34,0);p.rotation.y=i*1.4;g.add(p)});
 const sp=new T.Sprite(crLabel(ws));sp.position.y=1.9+Math.max(0,ws.length-1)*.3;g.add(sp);
 g.position.set(x,y+.75,z);bg.add(g);return g}
function dropCrate(ws,x,y,z){const u=(isHost?'h':(peer&&peer.id)||'g')+(++wUid),p=mkPickup(x,y,z,'box',ws);p.u=u;PU.push(p);fxSend({t:'wd',u,k:'box',x,y,z,ws})}
function openCrate(p){if(!p.on)return;p.on=0;p.m.visible=false;fxSend(p.u?{t:'lp',u:p.u}:{t:'lp',i:PU.indexOf(p)});
 const ws=p.ws||[],n=Math.max(1,ws.length);ws.forEach((id,k)=>{const a=k/n*6.283+.7;dropGun(id,null,p.x+Math.cos(a)*1.05,p.y,p.z+Math.sin(a)*1.05)});
 sfx('swap');toast('📦 Loot box: '+ws.map(i=>WD[i].n).join(' + '),2.4)}
// ---- weapon bag HUD: 2 slots (1 and 2), tap a slot to switch ----
let bagSig='';
function bagHud(){const el=$('wbag');if(!el)return;const on=(BR&&!FFA&&running)||editing;el.classList.toggle('h',!on);if(!on){bagSig='';return}
 const smp=editing&&!running,S=[[1,smp?'ak':inv.prim,'1'],[5,smp?'vector':inv.sec,'2']],ak=(c,id)=>{const k=c==5?id+'2':id,a=am[k];return a?a.m+'/'+a.r:WD[id].mag+'/'+WD[id].res};
 const sig=S.map(([c,id])=>id?id+(cur==c?'*':'')+ak(c,id):'-').join('|')+(cur==2?'k':'')+smp;if(sig==bagSig)return;bagSig=sig;
 el.innerHTML=S.map(([c,id,k])=>{const t=id?(WTIER[id]||0):0,col=WTXT[t];
  return '<div class="wg"><div class="ws'+(id?'':' empty')+(cur==c?' on':'')+'" id="wb'+k+'" style="border-color:'+(id?col:'#555')+';--c:'+col+'"><span class="k">'+k+'</span>'+(id?'<img src="'+wIcon(id,96,34)+'"><div class="n" style="color:'+col+'">'+WD[id].n+'</div><div class="a">'+(UNL()?'∞':ak(c,id))+'</div>':'<div class="n" style="margin-top:20px;color:#888">Empty</div>')+'</div>'+'</div>'}).join('')}
// weapon on the ground at (x,y,z); u = unique id for weapons somebody dropped (so friends stay in sync)
function dropGun(id,a,x,y,z){const u=(isHost?'h':(peer&&peer.id)||'g')+(++wUid),p=mkPickup(x,y,z,'w_'+id);p.u=u;if(a)p.am={m:a.m,r:a.r};PU.push(p);
 fxSend({t:'wd',u,k:'w_'+id,x,y,z,am:a?[a.m,a.r]:0});return PU.length-1}
function grabGun(p){const id=wpk(p.k);if(!id)return;
 const sl=!inv.prim?'prim':(two()&&!inv.sec)?'sec':(two()&&cur==5&&inv.sec?'sec':'prim');
 const old=inv[sl],ok=old?(sl=='sec'?old+'2':old):null,nk=sl=='sec'?id+'2':id,oam=old?am[ok]:null;let di=-1;
 if(old)di=dropGun(old,oam,me.x,gh(me.x,me.z,me.y||0),me.z);  // swap: your old gun stays on the ground
 inv[sl]=id;if(ok)delete am[ok];if(p.am)am[nk]={m:p.am.m,r:p.am.r};else delete am[nk];
 cur=sl=='sec'?5:1;rl=0;scoped=false;setGun();sfx('swap');
 p.on=0;p.m.visible=false;fxSend(p.u?{t:'lp',u:p.u}:{t:'lp',i:PU.indexOf(p)});
 wDis=di;toast('🔫 '+WD[id].n+(old?' · dropped '+WD[old].n:' · slot '+(sl=='sec'?2:1)),2.2)}
// ---- BAG PANEL: shows everything you looted; press Drop and the item leaves the bag and lies on the ground ----
let bagOpen=false,bagSg='',bagT0=0;
function toggleBag(v){bagOpen=v==null?!bagOpen:v;const p=$('bgp');p.classList.toggle('h',!bagOpen);if(bagOpen){document.exitPointerLock&&document.exitPointerLock();renderBag(true)}}
function renderBag(f){const el=$('bgp');if(!el)return;
 const sg=[inv.prim,inv.sec,cur,me.med,inv.gl,inv.sm,me.ap,inv.armor,me.bag,inv.prim&&am[inv.prim]&&am[inv.prim].m,inv.sec&&am[inv.sec+'2']&&am[inv.sec+'2'].m].join('|');if(!f&&sg==bagSg)return;bagSg=sg;
 const row=(ic,name,sub,btns)=>'<div class="bi">'+ic+'<div class="bn"><b>'+name+'</b><small>'+sub+'</small></div>'+btns+'</div>',
  btn=(a,t,c)=>'<button class="bb'+(c?' '+c:'')+'" onpointerdown="bagAct(\''+a+'\')">'+t+'</button>';
 let h='<div class="bh"><b>🎒 '+BAG[me.bag||0].n+' · '+bagUsed()+'/'+bagCap()+' slots</b><span class="bx" onpointerdown="toggleBag(false)">✖</span></div><div class="bs">WEAPONS</div>';
 [[1,inv.prim,'prim'],[2,inv.sec,'sec']].forEach(([s,id])=>{if(id){const a=am[s==2?id+'2':id],t=WTIER[id]||0;
   h+=row('<img src="'+wIcon(id,84,30)+'">','<span style="color:'+WTXT[t]+'">'+WD[id].n+'</span>','Slot '+s+(a?' · '+a.m+'/'+a.r:''),btn('w'+s,'⬇ Drop'))}
  else h+='<div class="bi"><div class="bn"><small>Slot '+s+' · empty</small></div></div>'});
 let it='';
 if(me.med>0)it+=row('<span class="ic">💊</span>','Medkit x'+me.med,'heals you · 1 slot each',btn('use','Use','g')+btn('med','⬇ Drop'));
 if(inv.gl>0)it+=row('<span class="ic">💣</span>','Grenade x'+inv.gl,'1 slot each',btn('gl','⬇ Drop'));
 if(inv.sm>0)it+=row('<span class="ic">💨</span>','Smoke x'+inv.sm,'1 slot each','');
 if(me.ap>0)it+=row('<span class="ic">🔫</span>','Ammo pack x'+me.ap,'1 slot each',btn('ap','⬇ Drop'));
 if(inv.armor===2)it+=row('<span class="ic">🦺</span>','Heavy Armor','equipped',btn('arm','⬇ Drop'));
 h+='<div class="bs">ITEMS</div>'+(it||'<div class="bi"><div class="bn"><small>Nothing yet · loot medkits, grenades and ammo</small></div></div>');
 el.innerHTML=h}
function bagAct(a){if(!two()||!running||me.hp<=0)return;
 if(a=='w1'||a=='w2'){dropW(a=='w2'?2:1);renderBag(true);return}
 if(a=='use'){useMed();renderBag(true);return}
 const fx=-Math.sin(yaw),fz=-Math.cos(yaw),y0=me.y||0;let x=me.x+fx*3.6,z=me.z+fz*3.6,y=gh(x,z,y0);if(Math.abs(y-y0)>1.5){x=me.x;z=me.z;y=gh(x,z,y0)}
 const mk=(k,n)=>{const u=(isHost?'h':(peer&&peer.id)||'g')+(++wUid),p=mkPickup(x,y,z,k);p.u=u;p.n=n;PU.push(p);fxSend({t:'wd',u,k,x,y,z,n});wDis=PU.length-1;sfx('swap')};
 if(a=='med'&&me.med>0){me.med--;mk('med',1);toast('🗑 Medkit dropped',1.4)}
 else if(a=='gl'&&inv.gl>0){inv.gl--;mk('gren',1);toast('🗑 Grenade dropped',1.4)}
 else if(a=='ap'&&me.ap>0){me.ap--;mk('ammo',1);toast('🗑 Ammo pack dropped',1.4)}
 else if(a=='arm'&&inv.armor===2){inv.armor=false;mk('arm',1);toast('🗑 Heavy Armor dropped',1.4)}
 renderBag(true)}
function bagTick(){const on=BR&&!FFA&&running,b=$('bgb');if(!b)return;b.classList.toggle('h',!on&&!editing);if(on)$('bgc').textContent=bagUsed()+'/'+bagCap();
 if(bagOpen&&(!on||me.hp<=0))toggleBag(false);if(bagOpen&&now-bagT0>.35){bagT0=now;renderBag()}}
function dropW(s){if(!two()||!running||me.hp<=0||me.pl||me.vh||me.dn||buy)return;const sl=s==2?'sec':'prim',id=inv[sl];if(!id)return;
 const k=s==2?id+'2':id,a=am[k],fx=-Math.sin(yaw),fz=-Math.cos(yaw),y0=me.y||0;let x=me.x+fx*3.6,z=me.z+fz*3.6,y=gh(x,z,y0);if(Math.abs(y-y0)>1.5){x=me.x;z=me.z;y=gh(x,z,y0)}
 const di=dropGun(id,a,x,y,z);wDis=di;inv[sl]=null;delete am[k];
 if(cur==(s==2?5:1))setCur(gunBack());else{rl=0;setGun()}
 sfx('swap');toast('🗑 '+WD[id].n+' · dropped from slot '+s,1.8)}
function wPrompt(){const el=$('wsw');if(!el)return;
 if(wCand<0){if(wShown!=-1){wShown=-1;el.classList.add('h')}return}
 if(wShown!=wCand){wShown=wCand;const p=PU[wCand],id=wpk(p.k),W=WD[id],O=WD[wTgtId()];
  $('wst').innerHTML='<img src="'+wIcon(id,132,40)+'" style="display:block;margin:0 auto 2px"><b style="color:'+WTXT[WTIER[id]||0]+'">'+W.n+'</b> · '+W.d+(W.k>1?'x'+W.k:'')+' dmg · '+(p.am?p.am.m:W.mag)+' rounds<br><small>Replace your <b>'+O.n+'</b> (slot '+(cur==5&&inv.sec?2:1)+')?</small>';el.classList.remove('h')}}
function wSwap(y){if(wCand<0)return;const i=wCand,p=PU[i];wCand=-1;wShown=-2;if(p&&p.on){if(y)grabGun(p);else wDis=i}wPrompt()}
// ================= REALISTIC LOOT: medkit, heavy armor, backpacks Lv1-3, ammo box, grenades, supply crate, airdrop =================
const ITI={med:['💊 Medkit','#5dff8a',0x33dd66,1.25],arm:['🦺 Heavy Armor','#6fb6ff',0x3399ff,1.2],sup:['🎁 Supply Crate','#ffd84a',0xffcc22,1.25],drop:['📦 AIRDROP','#ff9a3a',0xff8800,1],
 bag1:['🎒 Bag Lv1 · 6 slots','#e4e4e4',0xdddddd,1.3],bag2:['🎒 Bag Lv2 · 10 slots','#c9a0ff',0xb060ff,1.3],bag3:['🎒 Bag Lv3 · 15 slots','#ff6b85',0xff3355,1.3],ammo:['🔫 Ammo Pack','#e6c27a',0xc8a060,1.2],gren:['💣 Grenades x2','#c8e63c',0x99bb22,1.25]};
const ITC={};
function itLabel(k){if(ITC['L'+k])return ITC['L'+k];const c=document.createElement('canvas');c.width=288;c.height=56;const g=c.getContext('2d');g.fillStyle='rgba(0,0,0,.68)';g.fillRect(0,0,288,56);g.strokeStyle=ITI[k][1];g.lineWidth=3;g.strokeRect(1.5,1.5,285,53);g.fillStyle=ITI[k][1];g.font='bold 22px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(ITI[k][0],144,29);
 return ITC['L'+k]=new T.SpriteMaterial({map:new T.CanvasTexture(c),transparent:true,depthTest:false})}
function itGlow(col){return ITC['G'+col]||(ITC['G'+col]=new T.SpriteMaterial({map:GLOWT,color:col,transparent:true,opacity:.5,blending:T.AdditiveBlending,depthWrite:false}))}
function buildItem(k){const g=new T.Group(),S_=(c,m,r,e)=>gm(c,m,r,e==null?.6:e),
 bx=(w,h,d,x,y,z,mt,rx,rz)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),mt);o.position.set(x,y,z);if(rx)o.rotation.x=rx;if(rz)o.rotation.z=rz;o.castShadow=true;g.add(o);return o},
 cy=(r1,r2,l,x,y,z,mt,ax)=>{const o=new T.Mesh(new T.CylinderGeometry(r1,r2,l,14),mt);o.position.set(x,y,z);if(ax=='x')o.rotation.x=1.5708;if(ax=='z')o.rotation.z=1.5708;o.castShadow=true;g.add(o);return o};
 const DK=S_(0x2a2c30,.7,.4),GR=S_(0x9aa0a6,.9,.3,1),GOLD=S_(0xd4b24a,.9,.3,1);
 if(k=='med'){const W=S_(0xf4f4f2,.05,.45),R=S_(0xd8232a,.1,.5);
  bx(.6,.4,.22,0,0,0,W);bx(.62,.035,.24,0,.07,0,S_(0xd5d8dc,.1,.5));[.112,-.112].forEach(z=>{bx(.28,.075,.012,0,0,z,R);bx(.075,.28,.012,0,0,z,R)});
  bx(.26,.05,.06,0,.24,0,DK);bx(.04,.09,.05,-.12,.2,0,DK);bx(.04,.09,.05,.12,.2,0,DK);[-.2,.2].forEach(x=>{bx(.05,.09,.02,x,.07,.115,GR);bx(.05,.09,.02,x,.07,-.115,GR)});
  [-.3,.3].forEach(x=>[-.2,.2].forEach(y=>bx(.03,.03,.23,x,y*.9,0,S_(0xc9ccd0,.6,.4))))}
 else if(k=='arm'){const O=S_(0x3b4634,.05,.85),P=S_(0x24272b,.6,.45),B=S_(0x2a67c9,.25,.5),F=S_(0x2f382a,.05,.9);
  bx(.56,.62,.15,0,0,0,O);bx(.4,.46,.05,0,.02,.1,P);bx(.4,.46,.05,0,.02,-.1,P);bx(.4,.05,.052,0,.2,.1,B);bx(.12,.2,.16,-.2,.38,0,O);bx(.12,.2,.16,.2,.38,0,O);bx(.64,.14,.18,0,-.25,0,F);
  for(let i=0;i<3;i++){bx(.12,.15,.06,-.16+i*.16,-.2,.14,O);bx(.1,.03,.065,-.16+i*.16,-.14,.14,DK)}bx(.1,.1,.02,0,.1,.13,GR)}
 else if(k[0]=='b'&&k.length==4){const L=+k[3],C=[0xb9bdc2,0x7a4bd1,0xd2263d][L-1],Dk=[0x6b7076,0x4a2a8a,0x7a1424][L-1],z=[[.42,.52,.24],[.52,.64,.3],[.62,.78,.36]][L-1],w=z[0],h=z[1],d=z[2],F=S_(C,.02,.88,.35),FD=S_(Dk,.02,.88,.35),BLK=S_(0x1b1b1d,.2,.7);
  bx(w,h,d,0,0,0,F);bx(w*1.03,h*.3,d*1.06,0,h*.36,0,FD);bx(w*.8,h*.4,d*.36,0,-h*.12,d*.62,F);bx(w*.8,.02,d*.37,0,-h*.12+h*.2,d*.62,FD);
  bx(.05,h*.9,.03,-w*.28,0,-d*.52,BLK);bx(.05,h*.9,.03,w*.28,0,-d*.52,BLK);bx(w*.7,.012,.01,0,h*.2,d*.5,BLK);
  if(L>=2){bx(w*.18,h*.4,d*.7,-w*.6,-h*.2,0,FD);bx(w*.18,h*.4,d*.7,w*.6,-h*.2,0,FD)}
  if(L>=3){bx(w*.3,.04,.05,0,h*.54,0,BLK);bx(w*.55,h*.2,d*.3,0,h*.14,d*.7,FD);bx(.06,.04,.02,0,h*.3,d*.56,GOLD)}
  for(let i=0;i<L;i++)bx(.07,.022,.012,(i-(L-1)/2)*.1,-h*.04,d*.8,GOLD)}
 else if(k=='ammo'){const OL=S_(0x4b5230,.4,.6),Y=S_(0xe6c23a,.1,.6),BR=S_(0xc8a24a,.9,.3,1),CU=S_(0xb5651d,.8,.35,1);
  bx(.56,.3,.3,0,-.05,0,OL);bx(.3,.06,.01,0,-.04,.152,Y);bx(.2,.04,.04,0,.14,0,DK);bx(.04,.1,.02,-.22,.02,.152,GR);bx(.04,.1,.02,.22,.02,.152,GR);
  for(let i=0;i<6;i++){const x=-.2+i*.08;cy(.026,.026,.14,x,.16,0,BR);cy(.006,.024,.06,x,.26,0,CU)}}
 else if(k=='gren'){const G=S_(0x4c5a2c,.3,.55),Gd=S_(0x2c3518,.3,.6);
  [-.17,.17].forEach(dx=>{const o=new T.Mesh(new T.SphereGeometry(.14,16,12),G);o.scale.y=1.2;o.position.set(dx,0,0);o.castShadow=true;g.add(o);cy(.145,.145,.014,dx,0,0,Gd);cy(.145,.145,.014,dx,.07,0,Gd);cy(.145,.145,.014,dx,-.07,0,Gd);
   cy(.04,.05,.08,dx,.18,0,GR);bx(.035,.22,.03,dx+.05,.09,0,GR,0,-.12);const t=new T.Mesh(new T.TorusGeometry(.04,.008,6,12),GOLD);t.position.set(dx-.06,.2,0);t.rotation.x=1.5708;g.add(t)})}
 else if(k=='sup'){const Yc=S_(0xd9a520,.05,.75),Db=S_(0x6b4a12,.1,.8),Wt=S_(0xffffff,0,.6);
  bx(.8,.55,.55,0,0,0,Yc);bx(.08,.58,.58,-.28,0,0,Db);bx(.08,.58,.58,.28,0,0,Db);bx(.84,.04,.59,0,.2,0,Db);bx(.22,.06,.01,0,0,.278,Wt);bx(.06,.22,.01,0,0,.278,S_(0xd8232a,0,.6));bx(.22,.06,.01,0,0,-.278,Wt);bx(.2,.03,.03,0,.31,0,DK)}
 else if(k=='drop'){const Or=S_(0xe8651a,.15,.6),Db=S_(0x3a2412,.3,.7),Wt=S_(0xffffff,0,.6);
  bx(1.1,.8,.8,0,0,0,Or);bx(.12,.84,.84,-.38,0,0,Db);bx(.12,.84,.84,.38,0,0,Db);bx(.7,.1,.01,0,.12,.402,Wt);bx(.7,.1,.01,0,.12,-.402,Wt);bx(1.14,.05,.84,0,.4,0,Db);bx(.3,.05,.05,0,.46,0,DK);
  const cn=new T.Group();cn.name='cn';const cv=new T.Mesh(new T.SphereGeometry(1.9,20,8,0,6.283,0,1.35),new T.MeshStandardMaterial({color:0xff5533,roughness:.8,side:T.DoubleSide}));cv.position.y=3.1;cn.add(cv);
  const pts=[];[[.55,.4],[-.55,.4],[.55,-.4],[-.55,-.4]].forEach(([x,z])=>{pts.push(new T.Vector3(x,.4,z),new T.Vector3(x*3.2,3.1+.3,z*3.2))});cn.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:0xffffff})));g.add(cn)}
 return g}
function mkItemPickup(x,y,z,k){const I=ITI[k]||ITI.med,g=new T.Group(),mdl=k=='drop'?buildItem(k):(ITC['M'+k]||(ITC['M'+k]=buildItem(k))).clone();mdl.scale.setScalar(I[3]);g.add(mdl);const big=k=='drop';
 const glow=new T.Sprite(itGlow(I[2]));glow.scale.set(big?4:2.2,big?4:2.2,1);g.add(glow);
 const ring=new T.Mesh(new T.RingGeometry(.5,.7,26),new T.MeshBasicMaterial({color:I[2],transparent:true,opacity:.75,side:T.DoubleSide,depthWrite:false}));ring.rotation.x=-Math.PI/2;ring.position.y=-.5;if(big)ring.scale.setScalar(1.6);g.add(ring);
 if(!big){const beam=new T.Mesh(new T.CylinderGeometry(.05,.16,2.4,10,1,true),new T.MeshBasicMaterial({color:I[2],transparent:true,opacity:.25,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false}));beam.position.y=.8;g.add(beam)}
 const sp=new T.Sprite(itLabel(k));sp.scale.set(2.5,.49,1);sp.position.y=big?5.3:1.15;g.add(sp);
 g.position.set(x,y+.75,z);bg.add(g);return{x,y,z,k,m:g,on:1,by:g.position.y}}
function mkPickup(x,y,z,k,ws){if(k=='box'){const m=mkCrateModel(x,y,z,ws||[]);return{x,y,z,k,m,on:1,ws:ws||[],by:m.position.y}}if(wpk(k)){const m=mkGunPickup(x,y,z,wpk(k));return{x,y,z,k,m,on:1,by:m.position.y}}return mkItemPickup(x,y,z,k)}
function mkExtras(){me.vh=null;me.ps=null;V=[];if(BR&&!FFA)((MAPS[map]&&MAPS[map].veh)||[]).forEach((q,i)=>V.push(mkVeh(q,i)));PU=[];AD=[];adN=0;PLN=null;me.med=0;me.bag=0;me.ap=0;me.pl=0;me.zp=null;me.cl=null;me.chute=false;me.fell=null;
 ((MAPS[map]&&MAPS[map].pk)||[]).forEach(p=>PU.push(mkPickup(p.x,p.y,p.z,p.k)));
 wDis=-1;wCand=-1;wShown=-2;PU.forEach(p=>{const id=wpk(p.k);if(id&&(FFA||!wOK(id))){p.on=0;p.m.visible=false}});
 if(!FFA){me.pl=1;me.top=PLH;const g=new T.Group(),mt=c=>new T.MeshLambertMaterial({color:c}),f=new T.Mesh(new T.BoxGeometry(3,3,20),mt(0xcfd3d8)),w=new T.Mesh(new T.BoxGeometry(26,.5,5),mt(0x9aa0a8)),t=new T.Mesh(new T.BoxGeometry(8,.5,3),mt(0x9aa0a8));
  w.position.z=1;t.position.set(0,1.5,-9);g.add(f,w,t);bg.add(g);PLN=g}}
function brExtras(dt){
 if(BR&&running&&V.length)vehTick(dt);
 const on=BR&&running,xt=$('xt');if(now>xtT)xt.classList.add('h');
 const cl=!BR&&running&&ph!=1;$('mm').classList.toggle('h',!(on||cl||editing));$('mm').classList.toggle('cl',cl);if(cl&&now-mmT>.08){mmT=now;drawCM()}$('md').classList.toggle('h',!(editing||(on&&touch)));
 const a=ctxA();$('pa').classList.toggle('h',!(editing||a));
 if(a&&a!=lastA){lastA=a;const L={jump:['✈','JUMP'],chute:['🪂','PARACHUTE'],zip:['🪢','ZIPLINE'],zipb:['🪢','ZIP BACK'],climb:['🧗','CLIMB'],let:['⬇','LET GO'],drive:['🚗','DRIVE'],ride:['🏍','DRIVE'],seat:['🪑','RIDE'],out:['🚪','EXIT']}[a];$('pa').innerHTML='<div style="text-align:center;line-height:1.05">'+L[0]+'<br><span style="font-size:10px">'+L[1]+'</span></div>'}
 if(me.hp<=0){me.chute=false;me.zp=null;me.cl=null}
 if(CAN){CAN.visible=!!me.chute&&me.hp>0;if(CAN.visible){CAN.position.set(me.x,me.y||0,me.z);CAN.rotation.y=yaw}}
 else{CAN=mkChute();scene.add(CAN);CAN.visible=false}
 if(!on)return;
 $('mdc').textContent=me.med||0;const t=now-brT0;
 if(isHost&&!FFA){bots.forEach(b=>{if(b.hp>0){b._cd=0;return}if(b._cd||b.dn||(b.team==0&&!b.dd))return;b._cd=1;const ws=[b.gun,b.gun2].filter(w=>w&&WD[w]&&!WD[w].knife);b.gun=0;b.gun2=0;if(ws.length)dropCrate(ws,b.x,b.y||0,b.z)});
  if(me.hp>0)me._cd=0;else if(!me._cd&&!me.dn&&(!isSq()||me.dd)){me._cd=1;const ws=[inv.prim,inv.sec].filter(w=>w&&WD[w]);if(ws.length)dropCrate(ws,me.x,me.y||0,me.z)}}
 if(PLN){const q=planeAt(t);PLN.position.set(q[0],PLH,q[1]);PLN.rotation.y=Math.atan2(PB[0]-PA[0],PB[1]-PA[1]);PLN.visible=t<PLT+4;
  if(me.pl){me.x=q[0];me.z=q[1];me.y=PLH;me.vy=0;fire=false;if(t>=PLT)me.pl=0;else toast('✈ Press JUMP · '+Math.ceil(PLT-t)+'s',.3)}}
 if(inAir()&&!me.chute&&(me.y||0)-gh(me.x,me.z,me.y||0)<70)toast('🪂 PRESS PARACHUTE!',.3);
 if(!FFA&&brZ&&adN<8&&t>=60+100*adN){const q=((adN+1)*2654435761)>>>0,x=((q%1000)/1000*2-1)*BRR*.6,z=(((q>>>10)%1000)/1000*2-1)*BRR*.6;AD.push({x,z,y:130,ad:1,m:mkPickup(x,130,z,'drop').m});adN++;toast('📦 AIRDROP! Look for the yellow square on the minimap',3)}
 AD.forEach((a,i)=>{if(a.got)return;{const cn=a.m.getObjectByName&&a.m.getObjectByName('cn');if(cn)cn.visible=a.y>.5}if(a.y>0){a.y=Math.max(0,a.y-6*dt);a.m.position.y=a.y+.7}else if(!me.pl&&me.hp>0&&Math.hypot(me.x-a.x,me.z-a.z)<2.4&&Math.abs(me.y||0)<2.5){a.got=1;a.m.visible=false;take('drop');fxSend({t:'lp',i,ad:1})}});
 wCand=-1;let wBest=1e9;
 PU.forEach((p,i)=>{if(!p.on)return;{const nr=Math.abs(me.x-p.x)<70&&Math.abs(me.z-p.z)<70;if(p.m.visible!==nr)p.m.visible=nr;if(!nr)return;if(p.m.userData.lz)p.m.userData.lz()} // only draw nearby guns (keeps phones fast)
  p.m.rotation.y+=dt*1.5;if(p.by!=null)p.m.position.y=p.by+Math.sin(now*2.2+i)*.09;if(me.pl||me.hp<=0||Math.abs((me.y||0)-p.y)>2.2)return;const d=Math.hypot(me.x-p.x,me.z-p.z),id=wpk(p.k);
  if(p.k=='box'){if(d<1.8)openCrate(p);return}
  if(id){if(d<1.9){if(freeSlot()&&i!=wDis)grabGun(p);else if(wTgtId()!=id&&i!=wDis&&d<wBest){wBest=d;wCand=i}}else if(i==wDis&&d>3.4)wDis=-1;return}
  if(d<1.6&&take(p.k,p.n)){p.on=0;p.m.visible=false;fxSend(p.u?{t:'lp',u:p.u}:{t:'lp',i})}});
 wPrompt();
 if(!FFA&&!wHint&&!me.pl&&me.hp>0&&!inAir()&&now-brT0>3&&(me.y||0)<=gh(me.x,me.z,me.y||0)+.6){wHint=1;toast('🔫 No weapon yet · find one on the ground · swap with ⇄',4)}
 if(now-mmT>.1){mmT=now;drawMM()}}
// ---------- classic minimap / compass: red half vs blue half, you + teammates, rotates with your view ----------
function drawCM(){const c=$('mm'),S=240,H=276;if(c.width!=S||c.height!=H){c.width=S;c.height=H}
 const g=c.getContext('2d'),M=MAPS[map],R=M.R,C=S/2,k=(C-14)/R*.95,cs=1,sn=0; // map stays still, only your arrow turns
 g.clearRect(0,0,S,H);g.save();g.beginPath();g.arc(C,C,C-3,0,6.283);g.clip();g.fillStyle='#14161a';g.fillRect(0,0,S,S);
 g.translate(C,C);g.scale(k,k);
 g.drawImage(rTex(GKIND[map]||'dirt',M.fl).image,-R,-R,2*R,2*R);
 g.fillStyle='rgba(215,50,50,.45)';g.fillRect(-R,-R,2*R,R);g.fillStyle='rgba(45,110,230,.45)';g.fillRect(-R,0,2*R,R);
 // team bases (darker)
 (M.sp||[]).forEach((Z,t)=>{const z=Z[0];g.fillStyle=t?'rgba(150,0,0,.75)':'rgba(0,45,160,.75)';g.fillRect(z[0],z[2],z[1]-z[0],z[3]-z[2])});
 g.strokeStyle='#fff';g.lineWidth=2/k;g.strokeRect(-R,-R,2*R,2*R);g.beginPath();g.moveTo(-R,0);g.lineTo(R,0);g.stroke();
 for(const[o,c]of[[1.2,'rgba(0,0,0,.55)'],[0,'#'+M.wc.toString(16).padStart(6,'0')]]){g.fillStyle=c;for(const s of solids)if(s.y0<1&&s.top>0&&s.w<R&&s.d<R){g.fillRect(s.x-s.w/2+o,s.z-s.d/2+o,s.w,s.d);if(!o){g.strokeStyle='#fff';g.lineWidth=1/k;g.strokeRect(s.x-s.w/2,s.z-s.d/2,s.w,s.d)}}}
 g.fillStyle='#000a';g.strokeStyle='#ffd23a';g.lineWidth=1.5/k;(M.tn||[]).forEach(t=>{g.fillRect(t-UW/2,-UL,UW,2*UL);g.strokeRect(t-UW/2,-UL,UW,2*UL)});
 g.restore();
 // world -> screen (rotated), far points stay on the rim
 const P=(x,z,lim)=>{let X=(x*cs-z*sn)*k,Y=(x*sn+z*cs)*k;const d=Math.hypot(X,Y);if(d>lim){X*=lim/d;Y*=lim/d}return[C+X,C+Y]};
 const dot=(x,z)=>{const[X,Y]=P(x,z,C-10);g.beginPath();g.arc(X,Y,6,0,6.283);g.fillStyle='#3f6';g.fill();g.lineWidth=2;g.strokeStyle='#000';g.stroke()};
 bots.forEach(b=>{if(b.team==myTeam&&b.hp>0)dot(b.x,b.z)});for(const id in rp){const p=rp[id];if(p.team==myTeam&&p.hp>0)dot(p.x,p.z)}
 const[mx,my]=P(me.x,me.z,C-12);g.save();g.translate(mx,my);g.rotate(-yaw);g.beginPath();g.moveTo(0,-11);g.lineTo(8,8);g.lineTo(0,4);g.lineTo(-8,8);g.closePath();g.fillStyle='#fff';g.fill();g.lineWidth=2.5;g.strokeStyle='#000';g.stroke();g.restore();
 g.lineWidth=5;g.strokeStyle=myTeam?'#f44':'#4af';g.beginPath();g.arc(C,C,C-3,0,6.283);g.stroke();
 // compass letters (N = red side, S = blue side)
 g.font='bold 18px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
 [['N',0,-1],['E',1,0],['S',0,1],['W',-1,0]].forEach(([t,x,z])=>{const[X,Y]=[C+(x*cs-z*sn)*(C-14),C+(x*sn+z*cs)*(C-14)];g.fillStyle='#000c';g.beginPath();g.arc(X,Y,11,0,6.283);g.fill();g.fillStyle=t=='N'?'#ff6b6b':'#fff';g.fillText(t,X,Y+1)});
 // where am I
 const inZ=t=>(M.sp[t]||[]).some(z=>me.x>=z[0]&&me.x<=z[1]&&me.z>=z[2]&&me.z<=z[3]);
 const side=me.z>0?0:1,[txt,col]=inZ(1-myTeam)?['⚠ ENEMY BASE','#d22']:inZ(myTeam)?['🏠 YOUR BASE','#163']:side!=myTeam?['ENEMY TERRITORY','#a40']:['YOUR TERRITORY','#333'];
 g.fillStyle=col;g.fillRect(4,S+4,S-8,30);g.fillStyle='#fff';g.font='bold 17px system-ui,sans-serif';g.fillText(txt,C,S+20,S-16)}
function drawMM(){const c=$('mm');if(c.width!=120||c.height!=120){c.width=120;c.height=120}const g=c.getContext('2d'),S=120,R=BRR,k=S/(2*R),X=x=>(x+R)*k,Y=z=>(z+R)*k,M=MAPS[map]||{};
 g.clearRect(0,0,S,S);g.fillStyle='rgba(40,80,40,.7)';g.fillRect(0,0,S,S);
 g.strokeStyle='rgba(140,140,145,.9)';g.lineWidth=1.2;g.beginPath();[0,-150,150].forEach(o=>{g.moveTo(X(o),0);g.lineTo(X(o),S);g.moveTo(0,Y(o));g.lineTo(S,Y(o))});g.stroke();
 (M.bld||[]).forEach(B=>{g.fillStyle='#e0d2b0';g.fillRect(X(B.cx-B.hx),Y(B.cz-B.hz),B.hx*2*k,B.hz*2*k)});V.forEach(v=>{g.fillStyle=v.d?'#f33':v.k=='car'?'#ff3':'#fa3';g.fillRect(X(v.x)-1,Y(v.z)-1,2.5,2.5)});
 g.strokeStyle='#ffee55';g.lineWidth=.8;g.beginPath();(M.zip||[]).forEach(z=>{g.moveTo(X(z.ax),Y(z.az));g.lineTo(X(z.bx),Y(z.bz))});g.stroke();
 const Z=brZ;if(Z){g.strokeStyle='#fff';g.lineWidth=1.5;g.beginPath();g.arc(X(Z.cx),Y(Z.cz),Z.r*k,0,6.283);g.stroke();if(Z.nr!=null&&Z.st!='final'){g.strokeStyle='#f44';g.beginPath();g.arc(X(Z.nx),Y(Z.nz),Z.nr*k,0,6.283);g.stroke()}}
 g.fillStyle='#fc2';AD.forEach(a=>{if(!a.got)g.fillRect(X(a.x)-3,Y(a.z)-3,6,6)});
 if(PLN&&PLN.visible){const q=planeAt(now-brT0);g.strokeStyle='#8cf';g.lineWidth=1;g.beginPath();g.moveTo(X(PA[0]),Y(PA[1]));g.lineTo(X(PB[0]),Y(PB[1]));g.stroke();g.fillStyle='#8cf';g.fillRect(X(q[0])-2,Y(q[1])-2,5,5)}
 g.fillStyle='#4f4';for(const id in rp)if(rp[id].hp>0)g.fillRect(X(rp[id].x)-2,Y(rp[id].z)-2,4,4);
 if(typeof DT!='undefined')DT.forEach(d=>{g.fillStyle='#ffd23a';g.strokeStyle='#000';g.lineWidth=1;g.fillRect(X(d.x)-3,Y(d.z)-3,6,6);g.strokeRect(X(d.x)-3,Y(d.z)-3,6,6)});
 g.save();g.translate(X(me.x),Y(me.z));g.rotate(-yaw);g.fillStyle='#fff';g.strokeStyle='#000';g.lineWidth=1;g.beginPath();g.moveTo(0,-5);g.lineTo(4,4);g.lineTo(-4,4);g.closePath();g.fill();g.stroke();g.restore();
 let lb='Outside';for(const B of M.bld||[])if(Math.abs(me.x-B.cx)<B.hx&&Math.abs(me.z-B.cz)<B.hz){const y=me.y||0;lb=y>=B.N*4-.6?'🏢 ROOF':'🏢 Floor '+(Math.min(B.N,Math.floor((y+.3)/4)+1))+'/'+B.N;break}
 if(me.pl)lb='✈ Plane';else if((me.y||0)>12&&lb=='Outside')lb='🪂 '+Math.round(me.y)+'m';
 g.fillStyle='rgba(0,0,0,.65)';g.fillRect(0,S-15,S,15);g.fillStyle='#fff';g.font='bold 11px system-ui,sans-serif';g.fillText(lb,4,S-4);
 g.fillStyle='rgba(0,0,0,.65)';g.fillRect(0,0,S,14);g.fillStyle=['#ccc','#eee','#c9f','#f67'][me.bag||0];g.font='bold 10px system-ui,sans-serif';g.fillText('🎒 '+BAG[me.bag||0].n+' '+bagUsed()+'/'+bagCap()+'  💊'+(me.med||0)+' 🔫'+(me.ap||0),3,10.5)}
// ---- bots: parachute from the plane, climb the stairs, roam the floors, come back down ----
function sqLand(b){if(b.es==null)return botLand();const L=bots.find(o=>o!==b&&o.es===b.es&&o.sqld);if(L)return[L.sqld[0]+(Math.random()-.5)*14,L.sqld[1]+(Math.random()-.5)*14];const p=botLand();b.sqld=p;return p}
function botLand(){const Bs=(MAPS[map]&&MAPS[map].bld)||[];if(Math.random()<.4&&Bs.length){const B=Bs[Math.floor(Math.random()*Bs.length)];return[B.cx+(Math.random()*2-1)*(B.hx-4),B.cz+(Math.random()*2-1)*(B.hz-4)]}const p=brSpawn(15);return[p[0],p[1]]}
function botAir(b,dt){const L=b.ld,dx=L[0]-b.x,dz=L[1]-b.z,d=Math.hypot(dx,dz);if(d>1.5){const v=Math.min(d/dt,b.y>30?16:8);b.x+=dx/d*v*dt;b.z+=dz/d*v*dt}
 b.vy=b.y>30?-11:-4.5;b.y+=b.vy*dt;const g=gh(b.x,b.z,b.y,false);if(b.y<=g+.05){b.y=g;b.vy=0;b.air=0;b.cs=0}b.ry=Math.atan2(L[0]-b.x,L[1]-b.z)}

// ---- bots hunt for loot: medkit when hurt, armor, supply crates and airdrops (upper floors via the stairs) ----
const botWants=(b,p)=>wpk(p.k)||p.k=='box'?(!FFA&&(!b.gun||!b.gun2)):p.k=='med'?b.hp<92:p.k=='arm'?!b.ar:(p.k=='sup'||p.k=='drop');
function botGrab(b){
 for(let i=0;i<PU.length;i++){const p=PU[i];if(!p.on||!botWants(b,p))continue;
  if(Math.abs((b.y||0)-p.y)<2.2&&Math.hypot(p.x-b.x,p.z-b.z)<1.7){
   if(wpk(p.k)){if(!b.gun)b.gun=wpk(p.k);else b.gun2=wpk(p.k)}else if(p.k=='box'){(p.ws||[]).forEach(w=>{if(!b.gun)b.gun=w;else if(!b.gun2)b.gun2=w})}else if(p.k=='med')b.hp=Math.min(HPM(),b.hp+50);else if(p.k=='arm'){b.ar=1;b.hp=Math.min(HPM(),b.hp+25)}else{b.ar=1;b.hp=Math.min(HPM(),b.hp+60);b.bag=Math.max(b.bag||0,p.k=='drop'?3:2)}
   p.on=0;p.m.visible=false;fxSend(p.u?{t:'lp',u:p.u}:{t:'lp',i});if(b.lt===p)b.lt=null;return}}
 for(let i=0;i<AD.length;i++){const a=AD[i];if(a.got||a.y>0)continue;
  if(Math.abs(b.y||0)<2.5&&Math.hypot(a.x-b.x,a.z-b.z)<2.6){a.got=1;a.m.visible=false;b.hp=HPM();b.ar=1;b.bag=3;fxSend({t:'lp',i,ad:1});if(b.lt===a)b.lt=null;return}}}
function botLoot(b,dt){
 const X=DF[diff].ex; // extreme bots loot very fast
 if(b.cs&&b.cs!=3)return false; // busy walking the stairs
 if(b.lt&&!(b.lt.ad?(!b.lt.got&&b.lt.y<=0):b.lt.on))b.lt=null;
 b.llt=(b.llt==null?(X?0:Math.random()*5):b.llt)-dt;
 if(!b.lt){
  if(b.llt>0)return false;b.llt=X?.3+Math.random()*.4:2.5+Math.random()*3;
  let best=null,bs=1e9;const y0=b.y||0,roam=b.cs==3;
  const cons=p=>{const d=Math.hypot(p.x-b.x,p.z-b.z);if(d>(roam?(X?80:45):(X?200:100)))return;if(roam&&Math.abs(p.y-y0)>2.5)return;
   const w=p.k=='drop'?.3:p.k=='box'?.7:(p.k=='med'&&b.hp<75?.45:(p.k=='arm'&&!b.ar?.6:(p.k=='sup'?.5:1.3))),sc=d*w+(p.y>1&&!roam?30+p.y*1.5:0);if(sc<bs){bs=sc;best=p}};
  for(const p of PU)if(p.on&&botWants(b,p))cons(p);
  for(const a of AD)if(!a.got&&a.y<=0)cons(a);
  if(!best||(!X&&Math.random()<.15))return false;b.lt=best;b.ltt=0}
 const p=b.lt;b.ltt=(b.ltt||0)+dt;if(b.ltt>70){b.lt=null;return false}
 if(b.cs==3&&Math.abs(p.y-(b.y||0))>2.5){b.lt=null;return false}
 if(p.y>1&&b.cs!=3){ // loot is upstairs: use the building stairs
  let B=null;for(const q of(MAPS[map]&&MAPS[map].bld)||[])if(Math.abs(p.x-q.cx)<q.hx&&Math.abs(p.z-q.cz)<q.hz)B=q;
  if(!B){b.lt=null;return false}
  if(!b.cs||b.bd!==B){b.bd=B;b.fl=Math.max(1,Math.round(p.y/4));b.cs=1;b.cst=0;b.clt=12+Math.random()*20}
  return bClimb(b,dt)}
 const l=Math.hypot(p.x-b.x,p.z-b.z)||1;b.cm=[(p.x-b.x)/l,(p.z-b.z)/l];return true}
function bClimb(b,dt){
 if(!b.cs){b.clt=(b.clt==null?Math.random()*8:b.clt)-dt;if(b.clt>0)return false;b.clt=12+Math.random()*25;
  let best=null,bd=1e9;for(const B of(MAPS[map]&&MAPS[map].bld)||[]){const d=Math.hypot(B.cx-b.x,B.cz-b.z);if(d<bd){bd=d;best=B}}
  if(!best||bd>120||Math.random()<.3)return false;b.bd=best;b.fl=1+Math.floor(Math.random()*best.N);b.cs=1;b.cst=0}
 const B=b.bd;if(!B){b.cs=0;return false}
 b.cst=(b.cst||0)+dt;if(b.cst>150){b.cs=0;b.bd=null;return false}
 const ex=B.cx+B.hx+2.1,e0=B.cz-B.E,N=B.N,y=b.y||0,go=(x,z)=>{const l=Math.hypot(x-b.x,z-b.z)||1;b.cm=[(x-b.x)/l,(z-b.z)/l];return l},ramp=sg=>{const dx=(ex-b.x)*.8,l=Math.hypot(dx,1);b.cm=[dx/l,sg/l]};
 if(b.cs==1){if(go(ex,e0-2)<1.6)b.cs=2;return true}
 if(b.cs==2){const n=b.fl;if(n<N?b.z>=e0+10*n+1.5:y>=4*N-.45){b.cs=25;return true}ramp(1);return true}
 if(b.cs==25){const n=b.fl;go(B.cx+B.hx-3.5,n<N?e0+10*n+1.7:b.z);if(b.x<B.cx+B.hx-1.5){b.cs=3;b.ct=18+Math.random()*25;b.pg=null}return true}
 if(b.cs==3){b.ct-=dt;if(b.ct<=0){b.cs=4;return true}
  if(!b.pg||Math.hypot(b.pg[0]-b.x,b.pg[1]-b.z)<2.5)b.pg=[B.cx+(Math.random()*2-1)*(B.hx-3),B.cz+(Math.random()*2-1)*(B.hz-3)];
  go(b.pg[0],b.pg[1]);return true}
 if(b.cs==4){const fc=Math.round(y/4);if(y<1.2){b.cs=0;b.bd=null;return false}
  if(b.x<B.cx+B.hx+.8)go(ex,fc>=N?B.cz+B.E-3:e0+10*fc+1.7);else ramp(-1);return true}
 b.cs=0;return false}

// ---------- killcam (7s replay of how you died) + spectate teammates ----------
let rec=[],recAcc=0,dth=null,myKiller=null;
const lerpN=(a,b,t)=>a+(b-a)*t,lerpA=(a,b,t)=>{let d=(b-a)%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;return a+d*t};
function recSnap(dt){ // snapshot of everyone every 0.05s, keeps last ~9s
 recAcc+=dt;if(recAcc<.05)return;recAcc=0;
 const s={t:now,m:[me.x,me.y||0,me.z,yaw,1,lowP()],b:bots.map(b=>[b.x,b.y||0,b.z,b.ry+Math.PI,b.hp>0?1:0,b.sl?1:0]),p:{}};
 for(const id in rp){const q=rp[id];s.p[id]=[q.x,q.y||0,q.z,q.ry,q.hp>0?1:0,q.cr?1:0]}
 rec.push(s);while(rec.length&&now-rec[0].t>9)rec.shift()}
function snapAt(T){let i=rec.length-1;while(i>0&&rec[i].t>T)i--;const a=rec[i],b=rec[Math.min(i+1,rec.length-1)];return[a,b,b.t>a.t?Math.min(1,Math.max(0,(T-a.t)/(b.t-a.t))):0]}
function ent(sn,key){ // interpolated [x,y,z,yaw,alive,crawl] of one entity ('M' = me)
 const[a,b,f]=sn;let u,v;
 if(key=='M'){u=a.m;v=b.m}else if(key[0]=='B'){u=a.b[+key.slice(1)];v=b.b[+key.slice(1)]}else{u=a.p[key];v=b.p[key]}
 if(!u||!v)return null;return[lerpN(u[0],v[0],f),lerpN(u[1],v[1],f),lerpN(u[2],v[2],f),lerpA(u[3],v[3],f),u[4],u[5]]}
const pk=k=>k[0]=='B'?k:k=='H'?(isHost?'M':'h'):(k=='P'+(peer&&peer.id)?'M':k.slice(1)); // killer key -> snapshot key
function applyRp(T){
 const sn=snapAt(T);
 bots.forEach((b,i)=>{const e=ent(sn,'B'+i);if(e){b.m.position.set(e[0],e[1],e[2]);b.m.rotation.y=e[3]-Math.PI;b.m.scale.set(1,e[5]?.4:1,e[5]?1.5:1);b.m.visible=!!e[4]}});
 for(const id in rm){const e=ent(sn,id);if(e){rm[id].position.set(e[0],e[1],e[2]);rm[id].rotation.y=e[3]+Math.PI;rm[id].scale.set(1,e[5]?.4:1,e[5]?1.5:1);rm[id].visible=!!e[4]}}
 if(dth.gm){const e=ent(sn,'M');if(e){dth.gm.position.set(e[0],e[1],e[2]);dth.gm.rotation.y=e[3]+Math.PI;dth.gm.scale.set(1,e[5]?.4:1,e[5]?1.5:1)}}
 return sn}
function chase(x,y,z,yw,dist){const q={x:x+Math.sin(yw)*dist,z:z+Math.cos(yw)*dist};col(q,.35);cam.position.set(q.x,y+1.9,q.z);cam.rotation.set(-.12,yw,0)}
const specList=()=>{const L=[];bots.forEach((b,i)=>{if(b.hp>0&&b.team==myTeam)L.push({k:'B'+i,x:b.x,y:b.y||0,z:b.z,yw:b.ry+Math.PI,hp:b.hp,w:BR&&!FFA?(b.gun||'knife'):'m4',pt:0,cr:!!b.sl})});
 for(const id in rp){const q=rp[id];if(q.hp>0&&!FFA&&q.team==myTeam)L.push({k:id=='h'?'H':'P'+id,x:q.x,y:q.y||0,z:q.z,yw:q.ry,hp:q.hp,w:q.w||'ak',pt:q.pt||0,cr:q.cr})}return L};
// first-person spectate: you see through your teammate's eyes, with his real weapon, like watching his stream
let spG=null,spGid='';
function clearSpG(){if(spG){cam.remove(spG);spG=null}spGid=''}
function spView(o,d,dt){const f=Math.min(1,12*dt);d.sp=lerpN(d.sp==null?o.pt:d.sp,o.pt,f);const eye=o.cr?.85:1.62;
 cam.position.set(d.sx-Math.sin(d.sw)*.15,d.sy+eye,d.sz-Math.cos(d.sw)*.15);cam.rotation.set(d.sp,d.sw,0);
 if(spGid!=o.w){clearSpG();spGid=o.w;if(GP[o.w]){spG=lobGunC(o.w);spG.position.set(.25,-.22,-.5);spG.rotation.y=0;cam.add(spG)}}}
{const r=$('kc')&&$('kc').querySelector('.r');if(r&&!$('kfp')){const b=document.createElement('button');b.id='kfp';b.className='h';b.textContent='🎥 View';b.onpointerdown=()=>{if(dth)dth.fp=!dth.fp};r.insertBefore(b,$('knx'))}}
function kcUi(){const kc=dth&&dth.mode=='kc',sp=dth&&dth.mode=='sp';$('kc').classList.toggle('h',!(kc||sp));const fb=$('kfp');if(fb)fb.classList.toggle('h',!sp);$('kxx').classList.toggle('h',!kc);$('kpv').classList.toggle('h',!sp);$('knx').classList.toggle('h',!sp)}
function endDeath(){if(dth&&dth.gm)bg.remove(dth.gm);clearSpG();dth=null;$('kc').classList.add('h')}
function skipKc(){if(!dth||dth.mode!='kc')return;if(dth.gm){bg.remove(dth.gm);dth.gm=null}dth.mode='sp';dth.tk=null;kcUi()}
function specNext(dir){if(!dth||dth.mode!='sp')return;const L=specList();if(!L.length)return;let i=L.findIndex(o=>o.k==dth.tk);i=i<0?0:(i+dir+L.length)%L.length;dth.tk=L[i].k;dth.snap=1}
function deathTick(dt){ // returns true when it controls the camera
 if(me.hp>0||buy||ph==1){if(dth)endDeath();return false}
 if(!dth)dth={t0:now,k:null,w:null,mode:'w',T:0,td:0,gm:null,tk:null,fp:true};
 const d=dth;
 if(!d.k&&myKiller&&myKiller.t>d.t0-1.5){d.k=myKiller.k;d.w=myKiller.w}
 if(d.mode=='w'&&me.fell&&now-me.fell.t<4){d.mode='fall';d.t1=now;d.px=me.x;d.py=me.y||0;d.pz=me.z}
 if(d.mode=='fall'){if(now-d.t1>4.5){me.fell=null;d.mode='sp';d.tk=null;kcUi()}
  else{$('kc').classList.remove('h');['kxx','kpv','knx'].forEach(i=>$(i).classList.add('h'));$('kt').textContent='☠ You fell '+me.fell.h+'m · you had no parachute open';chase(d.px,d.py,d.pz,now*.6,4);return true}}
 if(d.mode=='w'){
  if(!(d.k||now-d.t0>.7))return false;           // brief wait for the kill info
  const key=d.k&&pk(d.k);
  if(key&&key!='M'&&rec.length>2){
   const td=rec[rec.length-1].t,first=rec.find(s=>td-s.t<=6)||rec[0];d.T=first.t;d.td=td;d.key=key;
   if(ent(snapAt(d.T),key)){d.mode='kc';d.gm=soldier(myTeam,myHero,{})}else d.mode='sp'}
  else d.mode='sp';
  kcUi()}
 if(d.mode=='kc'){
  d.T+=dt;const T=Math.min(d.T,d.td),sn=applyRp(T),e=ent(sn,d.key);
  if(d.gm)d.gm.visible=d.T<d.td;
  if(!e||d.T>d.td+1){skipKc();return deathTick(0)}
  chase(e[0],e[1],e[2],e[3],2.6);
  $('kt').textContent='☠ '+nm(d.k)+(d.w?' ['+d.w+']':'')+' · KILLCAM '+Math.max(0,Math.ceil(d.td+1-d.T))+'s';
  return true}
 const L=specList();let o=L.find(x=>x.k==d.tk);if(!o&&L.length){o=L[0];d.tk=o.k;d.snap=1}
 if(!o){clearSpG();$('kt').textContent='No teammates alive';chase(me.x,0,me.z,now*.3,4);return true}
 if(d.snap){d.sx=o.x;d.sy=o.y;d.sz=o.z;d.sw=o.yw;d.snap=0}
 const f=Math.min(1,12*dt);d.sx=lerpN(d.sx,o.x,f);d.sy=lerpN(d.sy,o.y,f);d.sz=lerpN(d.sz,o.z,f);d.sw=lerpA(d.sw,o.yw,f);
 const fpv=d.fp&&!o.cr0;if(fpv)spView(o,d,dt);else{clearSpG();chase(d.sx,d.sy,d.sz,d.sw,3)}
 $('kt').textContent='👁 '+nm(o.k)+' · ❤ '+Math.max(0,Math.round(o.hp))+(WD[o.w]?' · 🔫 '+WD[o.w].n:'')+(fpv?'  (1st person)':'  (3rd person)');return true}

// ---------- sound: procedural WebAudio (no audio files needed) ----------
const AU={ctx:null,m:null,sg:null,mg:null,nb:null,sfx:1,mus:1,vs:.8,vm:.5};
try{const q=JSON.parse(localStorage.getItem('csf_snd'));if(q)Object.assign(AU,q)}catch(e){}
const saveSnd=()=>{try{localStorage.setItem('csf_snd',JSON.stringify({sfx:AU.sfx,mus:AU.mus,vs:AU.vs,vm:AU.vm}))}catch(e){}};
const applyVol=()=>{if(!AU.ctx)return;AU.sg.gain.value=AU.sfx?AU.vs:0;AU.mg.gain.value=AU.mus?AU.vm*.45:0};
function sndUi(){$('bsfx').textContent='🔊 Sound: '+(AU.sfx?'ON':'OFF');$('bmus').textContent='🎵 Music: '+(AU.mus?'ON':'OFF');$('vsfx').value=Math.round(AU.vs*100);$('vmus').value=Math.round(AU.vm*100)}
function togSnd(k){AU[k]=AU[k]?0:1;applyVol();saveSnd();sndUi();if(k=='sfx'&&AU.sfx)sfx('ak')}
function setVol(k,v){AU[k]=v/100;applyVol();saveSnd()}
function audioInit(){
 if(AU.ctx){if(AU.ctx.state=='suspended'&&!document.hidden)AU.ctx.resume();return}
 try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=AU.ctx=new C(),lim=c.createDynamicsCompressor();
  lim.connect(c.destination);AU.m=c.createGain();AU.m.connect(lim);AU.sg=c.createGain();AU.sg.connect(AU.m);AU.mg=c.createGain();AU.mg.connect(AU.m);
  AU.nb=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const d=AU.nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  applyVol();startMusic()}catch(e){AU.ctx=null}}
['pointerdown','touchstart','keydown'].forEach(ev=>addEventListener(ev,audioInit,{passive:true}));
document.addEventListener('visibilitychange',()=>{if(AU.ctx){if(document.hidden)AU.ctx.suspend();else AU.ctx.resume()}});
function nz(o,t,dur,p){const c=AU.ctx,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=AU.nb;s.loop=true;
 f.type=p.t||'lowpass';f.frequency.setValueAtTime(p.f0,t);if(p.f1)f.frequency.exponentialRampToValueAtTime(p.f1,t+dur);f.Q.value=p.q||1;
 g.gain.setValueAtTime(p.g,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f);f.connect(g);g.connect(o);s.start(t,Math.random());s.stop(t+dur+.03)}
function tn(o,t,dur,p){const c=AU.ctx,os=c.createOscillator(),g=c.createGain();os.type=p.w||'sine';os.frequency.setValueAtTime(p.f0,t);if(p.f1)os.frequency.exponentialRampToValueAtTime(p.f1,t+dur);
 g.gain.setValueAtTime(p.g,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);os.connect(g);g.connect(o);os.start(t);os.stop(t+dur+.03)}
function pad(o,t,dur,f,g){const c=AU.ctx,os=c.createOscillator(),gn=c.createGain();os.type='triangle';os.frequency.value=f;
 gn.gain.setValueAtTime(.0001,t);gn.gain.linearRampToValueAtTime(g,t+dur*.3);gn.gain.linearRampToValueAtTime(.0001,t+dur);os.connect(gn);gn.connect(o);os.start(t);os.stop(t+dur+.05)}
function outNode(x,z,vol){ // volume falls off with distance, panned left/right relative to where you look
 const c=AU.ctx;let v=vol,pan=0;
 if(x!=null){const dx=x-me.x,dz=z-me.z,d=Math.hypot(dx,dz);v=vol/(1+d/10);if(v<.03)return null;pan=Math.max(-1,Math.min(1,(dx*Math.cos(yaw)-dz*Math.sin(yaw))/(d||1)))*.8}
 const g=c.createGain();g.gain.value=v;if(c.createStereoPanner){const p=c.createStereoPanner();p.pan.value=pan;g.connect(p);p.connect(AU.sg)}else g.connect(AU.sg);return g}
const SND={
 usp:{v:.8,f:(o,t)=>{nz(o,t,.07,{t:'bandpass',f0:2500,q:.8,g:.55});tn(o,t,.09,{f0:200,f1:70,g:.75});nz(o,t+.02,.12,{f0:900,g:.15})}},                        // suppressed: soft "thup"
 glock:{v:.9,f:(o,t)=>{nz(o,t,.08,{t:'highpass',f0:2600,f1:1200,g:.9});tn(o,t,.07,{w:'sawtooth',f0:600,f1:150,g:.28});tn(o,t,.09,{f0:180,f1:70,g:.65})}},      // sharp crack
 mp5:{v:.8,f:(o,t)=>{nz(o,t,.05,{t:'bandpass',f0:3200,q:.7,g:.8});tn(o,t,.05,{w:'square',f0:520,f1:160,g:.25});tn(o,t,.06,{f0:150,f1:60,g:.6})}},         // light rattle
 ak:{v:1,f:(o,t)=>{nz(o,t,.16,{f0:5000,f1:600,g:.9});tn(o,t,.14,{w:'sawtooth',f0:230,f1:70,g:.4});tn(o,t,.18,{f0:110,f1:40,g:.85});nz(o,t+.05,.3,{f0:800,g:.12})}}, // heavy, bassy
 m4:{v:.95,f:(o,t)=>{nz(o,t,.11,{t:'highpass',f0:3600,f1:1300,g:.7});tn(o,t,.1,{w:'square',f0:390,f1:110,g:.26});tn(o,t,.12,{f0:130,f1:50,g:.55})}},        // crisp
 nova:{v:1.1,f:(o,t)=>{nz(o,t,.32,{f0:3500,f1:300,g:1});tn(o,t,.32,{f0:90,f1:30,g:.95});nz(o,t+.04,.2,{t:'highpass',f0:1500,g:.3});
   nz(o,t+.45,.04,{t:'bandpass',f0:1500,q:2,g:.4});nz(o,t+.6,.05,{t:'bandpass',f0:1100,q:2,g:.45})}},                                                  // boom + pump "chk-chk"
 scout:{v:1,f:(o,t)=>{nz(o,t,.12,{t:'highpass',f0:3200,f1:1000,g:.8});tn(o,t,.22,{f0:170,f1:50,g:.7});nz(o,t+.15,.35,{f0:1200,g:.16});nz(o,t+.55,.04,{t:'bandpass',f0:1800,q:3,g:.35})}},
 awp:{v:1.3,f:(o,t)=>{nz(o,t,.06,{t:'highpass',f0:2500,g:.9});nz(o,t,.5,{f0:6000,f1:200,g:1});tn(o,t,.55,{f0:75,f1:25,g:1.1});nz(o,t+.12,.9,{f0:700,g:.25});
   nz(o,t+.8,.05,{t:'bandpass',f0:1200,q:3,g:.4});nz(o,t+1,.06,{t:'bandpass',f0:1700,q:3,g:.45})}},                                                    // huge boom + echo + bolt
 knife:{v:.9,f:(o,t)=>{nz(o,t,.2,{t:'bandpass',f0:800,f1:2600,q:2,g:.9});tn(o,t,.1,{f0:1900,f1:2700,g:.1})}},
 dry:{v:.8,f:(o,t)=>{nz(o,t,.03,{t:'highpass',f0:3000,g:.8});tn(o,t,.03,{w:'square',f0:900,g:.2})}},
 reload:{v:.7,f:(o,t)=>{nz(o,t,.05,{t:'bandpass',f0:900,q:2,g:.4});tn(o,t,.05,{w:'square',f0:300,f1:200,g:.14});
   nz(o,t+.55,.06,{t:'bandpass',f0:1200,q:2,g:.5});tn(o,t+.55,.07,{f0:160,f1:80,g:.35});nz(o,t+1.1,.04,{t:'highpass',f0:2200,g:.4})}},
 swap:{v:.7,f:(o,t)=>{nz(o,t,.05,{t:'highpass',f0:2000,g:.7});tn(o,t,.05,{w:'square',f0:700,f1:500,g:.12})}},
 gl:{v:1,f:(o,t)=>{tn(o,t,.2,{f0:230,f1:50,g:.9});nz(o,t,.16,{f0:1500,f1:200,g:.6});tn(o,t+.03,.08,{w:'square',f0:900,f1:300,g:.08})}},       // launcher "thunk"
 throw:{v:.8,f:(o,t)=>{nz(o,t,.2,{t:'bandpass',f0:500,f1:1300,q:1.2,g:.9})}},
 boom:{v:1.5,f:(o,t)=>{tn(o,t,.95,{f0:115,f1:26,g:1.2});nz(o,t,1.1,{f0:2500,f1:120,g:1.1});nz(o,t+.05,.25,{t:'highpass',f0:3000,g:.5});nz(o,t+.1,.9,{f0:200,g:.4})}}, // explosion
 smoke:{v:.9,f:(o,t)=>{tn(o,t,.12,{f0:300,f1:120,g:.4});nz(o,t,.55,{t:'bandpass',f0:1200,f1:500,q:.7,g:.5});nz(o,t+.1,1.6,{t:'highpass',f0:3000,g:.1})}},     // pop + hiss
 hurt:{v:1,f:(o,t)=>{tn(o,t,.16,{f0:170,f1:60,g:.8});nz(o,t,.1,{f0:900,g:.4})}},
 hit:{v:.7,f:(o,t)=>{tn(o,t,.05,{w:'square',f0:1900,g:.25});tn(o,t+.045,.05,{w:'square',f0:2600,g:.2})}},
 slide:{v:.8,f:(o,t)=>{nz(o,t,.75,{t:'bandpass',f0:650,f1:280,q:.5,g:.9})}}};
function sfx(n,x,z){
 if(!AU.ctx||!AU.sfx||AU.ctx.state!='running')return;const R=SND[n];if(!R)return;
 try{const o=outNode(x,z,R.v);if(o)R.f(o,AU.ctx.currentTime+.005)}catch(e){}}
// ---- music: calm pad in the menu, driving beat in-game (Am - F - C - G) ----
const CH=[[110,[220,261.63,329.63]],[87.31,[174.61,220,261.63]],[130.81,[261.63,329.63,392]],[98,[196,246.94,293.66]]],MBPM=108,ARP=[0,1,2,1,0,2,1,2];
let muT=null,muStep=0,muNext=0;
function startMusic(){if(muT||!AU.ctx)return;muNext=AU.ctx.currentTime+.1;muStep=0;muT=setInterval(musicTick,120)}
function musicTick(){const c=AU.ctx;if(!c||c.state!='running')return;
 if(!AU.mus||muNext<c.currentTime-.3)muNext=c.currentTime+.05;if(!AU.mus)return;
 while(muNext<c.currentTime+.45){try{musicStep(muStep,muNext)}catch(e){}muNext+=60/MBPM/4;muStep++}}
function musicStep(i,t){
 const o=AU.mg,bar=(i>>4)&3,st=i&15,[root,tri]=CH[bar],act=running,sd=60/MBPM/4;
 if(act){
  if(st==0||st==8||(st==10&&bar&1))tn(o,t,.22,{f0:140,f1:40,g:.9});
  if(st==4||st==12){nz(o,t,.14,{t:'bandpass',f0:1800,q:.8,g:.4});tn(o,t,.08,{w:'triangle',f0:200,f1:120,g:.22})}
  if(st%2==0)nz(o,t,.04,{t:'highpass',f0:7000,g:st%4==2?.2:.1});
  if([0,3,6,8,11,14].includes(st))tn(o,t,.2,{w:'square',f0:root,g:.2});
  if(st%2==0)tn(o,t,.22,{w:'triangle',f0:tri[ARP[(st>>1)&7]%3]*2,g:.1});
  if(st==0)tri.forEach(f=>pad(o,t,sd*16,f,.05))
 }else{
  if(st==0){tri.forEach(f=>pad(o,t,sd*16,f,.09));tn(o,t,1.2,{f0:root,g:.28})}
  if(st==8)tn(o,t,.9,{f0:root,g:.18});
  if(st%4==0)tn(o,t,.7,{f0:tri[ARP[(st>>2)&7]%3]*2,g:.07})}}
sndUi();

// ---------- loop ----------
let last=performance.now(),acc=0;
function loop(t){
 requestAnimationFrame(loop);const dt=Math.min((t-last)/1000,.05);last=t;now=t/1000;
 if(running){
  if(!buy)move(dt);cheat3Tick(dt);brExtras(dt);fcd-=dt;gcd-=dt;updFx(dt);camH+=((me.pr?.55:me.sl?.95:1.6)-camH)*Math.min(1,10*dt);
  $('glc').textContent=inv.gl;$('smc').textContent=inv.sm;$('gl').classList.toggle('z',!inv.gl);$('sm').classList.toggle('z',!inv.sm);$('cr').classList.toggle('on',!!me.pr);$('sd').classList.toggle('on',!!me.sl);$('sd').classList.toggle('z',!me.sl&&(me.slc||0)>0);{const ok=me.hp>0&&inBase();$('sh').classList.toggle('z',!ok);if(liveShop&&!ok)closeShop()}{const W0=wp();if((W0.ads||W0.sn)&&AUTOSC&&fire&&!pFire&&me.hp>0&&!buy&&ph!=1&&rl<=0&&WA().m>0&&!scoped){scoped=true;autoSc=true}}if(fire&&!buy)shoot();gun.position.z+=(-.5-gun.position.z)*10*dt;gun.rotation.x*=Math.max(0,1-12*dt);vmMove(dt);
  if(rl>0){rl-=dt;if(rl<=0){const W=wp(),a=WA(),t=Math.min(W.mag-a.m,a.r);a.m+=t;a.r-=t}}
  {const F=gun.userData.fl;if(F){F.visible=flt>0;if(F.visible){F.rotation.z=Math.random()*6.28;const k=.75+Math.random()*.6;F.scale.set(k,k,k)}}mzL.intensity=flt>0?2.2:0}if(gun.userData.glow){const k=.65+.35*Math.sin(now*5);gun.userData.glow.forEach(m=>{if(m.emissiveIntensity!=null)m.emissiveIntensity=k})};flt-=dt;
  {const W=wp();if((W.ads||W.sn)&&AUTOSC&&me.hp>0&&!buy&&ph!=1&&!fire&&pFire&&autoSc)scoped=false;if(!scoped)autoSc=false; // auto-scope: hold fire = x4 scope, release = back to normal (only if the scope was opened by firing)
   pFire=fire;if(scoped&&(!(W.sn||W.ads)||me.hp<=0||buy||ph==1))scoped=false;const tf=scoped?21.7:75+(me.sl?7:0);if(cam.fov!=tf){cam.fov=scoped||Math.abs(cam.fov-tf)<.1?tf:cam.fov+(tf-cam.fov)*Math.min(1,12*dt);cam.updateProjectionMatrix()}
   $('sco').classList.toggle('h',!scoped);$('cx').classList.toggle('h',scoped||!!dth);if(!editing)$('sp').classList.toggle('h',!(touch&&(W.sn||W.ads)))}
  if(ph==1&&isHost){heroT-=dt;$('wt2').textContent=confirmed?'Waiting for others...':heroT>999?'':'⏱ '+Math.max(0,Math.ceil(heroT))+'s';if(heroT<=0)finalizeTeams()}
  if(ph==2&&isHost){buyT-=dt;$('wt').textContent='⏱ '+Math.max(0,Math.ceil(buyT))+'s';if(buyT<=0)endBuy()}
  else if(ph==2&&buy){buyT-=dt;$('wt').textContent='⏱ '+Math.max(0,Math.ceil(buyT))+'s'}
  if(ph==2&&buy&&!BR&&round>1&&$('s6').classList.contains('h'))$('rm').textContent='✅ Weapon ready · starting in '+Math.max(0,Math.ceil(buyT))+'s · tap 🛒 to change';
  if(isHost&&!buy)BR?brBots(dt):ubots(dt);
  bots.forEach(b=>{setPack(b.m,b.bag||0);b.m.position.set(b.x,b.y||0,b.z);b.m.rotation.y=b.ry;b.m.scale.set(1,b.sl?.4:1,b.sl?1.5:1);
   espSet(b.m,b.hp>0&&(FFA||b.team!=myTeam));
   if(BR){const ex=b.x-me.x,ez=b.z-me.z,nr=ex*ex+ez*ez<16900;b.m.visible=b.hp>0&&nr&&!b.pl&&!b.vh&&!b.vp;if(nr){plate(b.m,b.team==0?'Ally '+HERO[0][b.hero||0].n:'Bot '+(b.i+1),b.hp,0,b.team);walkAnim(b.m,b.x,b.z,dt)}}  // far bots are hidden = fewer draw calls
   else{b.m.visible=b.hp>0;plate(b.m,HERO[b.team][b.hero||0].n,b.hp,0,b.team);walkAnim(b.m,b.x,b.z,dt)}});
  if(ph!=1){updRemotes();for(const id in rm){walkAnim(rm[id],rm[id].position.x,rm[id].position.z,dt);const q=rp[id];espSet(rm[id],!!q&&q.hp>0&&!q.gh&&(FFA||q.team!=myTeam))}}
  acc+=dt;if(acc>.05){acc=0;net();renderKF();if(BR)updSc()}
  {const on=!TK&&!BR&&!FFA&&ph==0&&!buy&&!rend;if(on){roundT=Math.max(0,roundT-dt);const s=Math.ceil(roundT);$('tm').textContent='⏱ '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0');$('tm').style.color=s<=30?'#f55':'#fff';if(isHost&&roundT<=0)endRound(-1)}$('tm').classList.toggle('h',!(!TK&&!BR&&!FFA&&ph==0&&!buy))}
  if(isHost&&!buy){if(BR&&ph==0)sqPost(dt);trackKills();chk();svTick();if(BR&&ph==0)brTick(dt)}
  if(BR&&!isHost&&ph==0)brGuest(dt);
  ffaLoop(dt);tkTick(dt);
  if(me.hp>0&&!buy&&ph==0)recSnap(dt);
  if(!deathTick(dt)){if(me.vh)vehCam();else if(TP())tpCam();else{cam.position.set(me.x,camH+(me.y||0),me.z);cam.rotation.set(pitch,yaw,0)}}
  tpUpdate(dt);
  gun.visible=ph!=1&&!scoped&&!dth&&!me.pl&&!me.vh&&!TP()&&!(BR&&!FFA&&(me.chute||inAir()));
  if(ph==1){cam.position.set(0,1.4,93.3);cam.rotation.set(-.05,0,0);if(pv){pv.rotation.y=Math.sin(now*.8)*.7;const P=pv.userData.an;if(P){P.ph+=dt*5;P.a=.6;applyWalk(P)}}}
  flash=Math.max(0,flash-dt);$('fl').style.opacity=flash;sqMarkers();bagHud();bagTick();
  $('hp').textContent='❤ '+Math.max(0,Math.round(me.hp))+(inv.armor===2?' 🦺':inv.armor?' 🛡':'')+(cheat&&shield>0?' 🛡'+Math.ceil(shield):'')+' · '+wp().n+(wp().knife?'':' '+(rl>0?'🔄':(UNL()?'∞':WA().m+'/'+WA().r)))+(!touch&&inv.gl?' 💣'+inv.gl:'')+(!touch&&inv.sm?' 💨'+inv.sm:'')+(me.pr?' 🧎':'')+(me.sl?' 🛷':'');
  {const tx=BR?'🔴 '+brHud():(myTeam?'You: 🔴':'You: 🔵')+'  |  🔵 '+alive(0)+' vs 🔴 '+alive(1),i=BR?tx.indexOf('🔴'):tx.lastIndexOf('🔴'),hh=tx.slice(0,i)+'<span id="rc">🔴</span>'+tx.slice(i+2);if($('bl').innerHTML!==hh)$('bl').innerHTML=hh}
  $('dd').textContent='';
 }else if(lobOn){lobFrame(dt)}else if(mnOn){mnFrame(dt)}else{cam.position.set(0,12,0);cam.rotation.set(-.4,now*.2,0)}
 sky.position.copy(cam.position);sky.visible=!!scene.background&&!!scene.background.isColor&&scene.background.getHex()===sky.userData.hex;dl.target.position.copy(cam.position);dl.position.copy(cam.position).add(SUNOFF);updAim();ren.render(scene,cam);
}
// ---------- secret cheat: only the FIRST of the 3 stars is a real button (the other two are decoys) ----------
// ON  -> free KRISS Vector (500 in mag / 5000 reserve) + 200 shield. It is NOT in the shop; it only exists through this button.
// OFF -> everything is removed. State is NOT saved, so every new session starts with the cheat OFF.
let cheat=false,cheat2=false,shield=0;
let cheat3=false,ug=0,ugT=0,ugRel=true,jpT=null; // cheat 3 (7 taps): noclip, ground glitch, ESP, wall-pierce, unlimited ammo, no recoil
const GHOST=()=>cheat2||(cheat3&&ug>0); // enemies cannot see me
const UNL=()=>cheat||cheat2||cheat3; // both cheats = unlimited bullets on every weapon
const KSHIELD=200;
WD.kriss={id:'kriss',n:'KRISS Vector',ads:1,d:50.1,r:.05,s:.03,mag:500,res:5000,rt:2.2,kk:.006,k:1,hm:3};
GP.kriss={p:[[.07,.12,.38,0,0,-.2,0x1c1c1e],[.04,.02,.34,0,.07,-.2,0x111111],[.05,.06,.22,0,-.01,-.5,0x2a2a2d],[.03,.03,.1,0,0,-.65,0x111111],
 [.045,.2,.06,0,-.14,-.1,0x1a1a1a,.35],[.05,.16,.06,0,-.12,-.02,0x151515,.25],[.05,.07,.25,0,-.02,.2,0x222226],[.04,.04,.06,0,.095,-.2,0x222222]],mz:-.72,rh:-.02,lh:-.4};
GP.vector=GP.kriss;
// cheat pistol: 500 / 5000 bullets, 2 hits kill
WD.cpist={id:'cpist',n:'Cheat Pistol',d:50.1,r:.06,s:.012,mag:500,res:5000,rt:1.6,kk:.01,k:1,hm:3};
GP.cpist={p:[[.06,.09,.32,0,0,-.16,0x2a2a30],[.04,.04,.12,0,.01,-.34,0x111111],[.05,.13,.07,0,-.1,-.04,0x1a1a1a,.2],[.03,.03,.05,0,.06,-.02,0xff3030]],mz:-.42,rh:-.05,lh:-.08};
SND.cpist={v:.8,f:(o,t)=>{nz(o,t,.05,{t:'bandpass',f0:2800,q:.8,g:.7});tn(o,t,.07,{w:'square',f0:480,f1:150,g:.25});tn(o,t,.08,{f0:170,f1:60,g:.6})}};
SND.vector={v:.85,f:(o,t)=>{nz(o,t,.05,{t:'bandpass',f0:3400,q:.7,g:.8});tn(o,t,.05,{w:'square',f0:560,f1:170,g:.22});tn(o,t,.06,{f0:140,f1:55,g:.55})}};
SND.kriss={v:.85,f:(o,t)=>{nz(o,t,.05,{t:'bandpass',f0:3400,q:.7,g:.8});tn(o,t,.05,{w:'square',f0:560,f1:170,g:.22});tn(o,t,.06,{f0:140,f1:55,g:.55})}};
function cheatApply(){ // give / refill everything (also called at the start of every round while the cheat is ON)
 shield=KSHIELD;am.kriss={m:WD.kriss.mag,r:WD.kriss.res};am.cpist={m:WD.cpist.mag,r:WD.cpist.res};cur=3;rl=0;scoped=false;setGun()}
function setCheat(on){
 if(on&&!cheat){cheat=true;cheatApply();toast('⭐ ON')}
 else if(!on&&cheat){cheat=false;shield=0;delete am.kriss;delete am.cpist;cur=wm=='kn'?2:gunBack();rl=0;scoped=false;setGun();toast('⭐ OFF')}
 refCheat()}
function refCheat(){$('chon').className=cheat?'on':'';$('choff').className=cheat?'':'on';$('chi').textContent=cheat?'ON':'OFF'}
// secret: tap the ⚙ SETTINGS title -> 3 quick taps = cheat 1 panel, 5 quick taps = cheat 2 panel, 7 quick taps = cheat 3 panel (no visible button anywhere)
let stTaps=0,stT=0,stTm=0;
function openCheatPanel(id){$('s10').classList.add('h');panel=true;refCheat();refCheat2();refCheat3();$(id).classList.remove('h')}
$('s10').querySelector('h1').addEventListener('pointerdown',e=>{e.preventDefault();const t=performance.now();stTaps=t-stT<700?stTaps+1:1;stT=t;clearTimeout(stTm);
 if(stTaps>=7){stTaps=0;openCheatPanel('s30')}
 else if(stTaps>=3)stTm=setTimeout(()=>{const n=stTaps;stTaps=0;if(n==3)openCheatPanel('s13');else if(n==5)openCheatPanel('s16')},650)});
// ---------- cheat 2: bullets go through everything, enemies can't see you, you see enemies (ESP), unlimited bullets ----------
function setCheat2(on){
 if(on&&!cheat2){cheat2=true;toast('🌟 ON')}
 else if(!on&&cheat2){cheat2=false;toast('🌟 OFF')}
 refCheat2()}
function refCheat2(){$('chon2').className=cheat2?'on':'';$('choff2').className=cheat2?'':'on';$('chi2').textContent=cheat2?'ON':'OFF'}
function closeCheat2(){panel=false;$('s16').classList.add('h')}
function openCheat(){if(!running||editing||panel)return;closeLog();panel=true;releaseTouch();refCheat();$('s13').classList.remove('h');document.exitPointerLock&&document.exitPointerLock()}
function closeCheat(){panel=false;$('s13').classList.add('h')}

// ---------- cheat 3: walk through walls, hold JUMP 3 s = glitch into the ground (enemies can't see you), see every enemy, bullets pierce walls, unlimited ammo, zero recoil ----------
function ugOut(){ug=0;ugT=0;me.y=gh(me.x,me.z,0);me.vy=0;me.top=me.y;toast('⬆ You are visible again',1.6)}
function cheat3Tick(dt){
 if(!cheat3)return;
 if(me.hp<=0||me.vh||me.ps||me.pl){ug=0;ugT=0;return}
 if(!running||panel||buy||editing){ugT=0;return}
 const held=!!K.Space||jpT!=null;
 if(!held){ugRel=true;ugT=0;return}
 if(ug>0)return;
 ugT+=dt;
 if(ugT>=3){ug=1;ugT=0;ugRel=false;me.sl=null;me.am=null;toast('⬇ GLITCHED · enemies cannot see you · tap JUMP to come up',3)}
 else if(ugT>.4)toast('⬇ Glitching into the ground… '+Math.ceil(3-ugT)+'s',.3)}
function setCheat3(on){
 if(on&&!cheat3){cheat3=true;ug=0;ugT=0;toast('👑 ON')}
 else if(!on&&cheat3){if(ug>0)ugOut();cheat3=false;ug=0;ugT=0;toast('👑 OFF')}
 refCheat3()}
function refCheat3(){$('chon3').className=cheat3?'on':'';$('choff3').className=cheat3?'':'on';$('chi3').textContent=cheat3?'ON':'OFF'}
function closeCheat3(){panel=false;$('s30').classList.add('h')}

// ---------- setting: auto-scope when firing (sniper / KRISS). ON = hold fire zooms in, OFF = only the 🔭 button scopes ----------
let AUTOSC=true,autoSc=false;try{const q=localStorage.getItem('csf_autosc');if(q!==null)AUTOSC=q=='1'}catch(e){}
function ascUi(){const b=$('basc');b.textContent='🔭 Auto-scope when firing: '+(AUTOSC?'ON':'OFF');b.className=AUTOSC?'on':''}
function togAutoSc(){AUTOSC=!AUTOSC;try{localStorage.setItem('csf_autosc',AUTOSC?'1':'0')}catch(e){}if(autoSc)scoped=false;autoSc=false;ascUi()}
ascUi();

loadMap(0);requestAnimationFrame(loop);


// ================= INVENTORY / SKINS =================
// Points are earned by playing (kills, assists, round wins, finishing / winning a match) and saved on this phone.
// Plain skins are cheap, glowing "dragon" skins cost 10,000.
const PT_KILL=100,PT_ASSIST=25,PT_ROUND=150,PT_MATCH=300,PT_WIN=700,IK='csf_inv';
const dk2=(c,f)=>{const r=(c>>16&255)*f|0,g=(c>>8&255)*f|0,b=(c&255)*f|0;return r<<16|g<<8|b};
const SKINS=[
 {id:'forest',n:'Forest Camo',c:0x4f6b3a,p:800},{id:'desert',n:'Desert Sand',c:0xb99b62,p:800},{id:'arctic',n:'Arctic Grey',c:0xb8c2cc,p:1200},
 {id:'dr_red',n:'🐉 Dragon Red',c:0xff2a1a,p:10000,g:1},{id:'dr_blue',n:'🐉 Dragon Blue',c:0x2a7bff,p:10000,g:1},{id:'dr_white',n:'🐉 Dragon White',c:0xf4f8ff,p:10000,g:1}];
const SKD=Object.fromEntries(SKINS.map(s=>[s.id,s]));
const IW=[['vector','KRISS Vector'],['ak','AK-47'],['m4','M4A1'],['awp','AWP'],['scout','Scout'],['mp5','MP5'],['nova','Nova'],['usp','USP-S'],['glock','Glock-18'],['knife','Knife']];
let INV={pts:0,own:{},eq:{},bonus:0},sesPts=0,invW='vector';
const sig=s=>{let h=5381;const t='csf|'+s+'|k9';for(let i=0;i<t.length;i++)h=((h<<5)+h+t.charCodeAt(i))>>>0;return h.toString(36)};
const invStr=()=>{const s=JSON.stringify({pts:INV.pts,own:INV.own,eq:INV.eq,bonus:INV.bonus});return s+'~'+sig(s)};
function invParse(t){try{const i=t.lastIndexOf('~'),s=t.slice(0,i);if(i<0||sig(s)!==t.slice(i+1))return null;const q=JSON.parse(s);return{pts:Math.max(0,+q.pts||0),own:q.own||{},eq:q.eq||{},bonus:q.bonus?1:0}}catch(e){return null}}
const idb=(fn)=>{try{const r=indexedDB.open('csf_acc',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onsuccess=()=>{try{fn(r.result)}catch(e){}}}catch(e){}};
const saveInv=()=>{const t=invStr();try{localStorage.setItem(IK,t)}catch(e){}idb(d=>d.transaction('k','readwrite').objectStore('k').put(t,'inv'))};
{let t=null;try{t=localStorage.getItem(IK)}catch(e){}const q=t&&invParse(t);if(q)Object.assign(INV,q);
 else{ // old unsigned save (earlier version) or nothing -> try the phone's backup copy
  try{const o=JSON.parse(t);if(o&&typeof o=='object'){INV.pts=+o.pts||0;INV.own=o.own||{};INV.eq=o.eq||{}}}catch(e){}
  idb(d=>{const g=d.transaction('k').objectStore('k').get('inv');g.onsuccess=()=>{const b=g.result&&invParse(g.result);if(b&&!t){Object.assign(INV,b);saveInv();if($('s14')&&!$('s14').classList.contains('h'))renderInv()}}})}}
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
// welcome bonus: every account starts with 30,000 points (given once)
if(!INV.bonus){INV.bonus=1;INV.pts+=30000;saveInv();setTimeout(()=>alert('🎁 Welcome bonus: +30,000 points! Open 👤 Profile → 🎒 Inventory to buy skins.'),800)}
function backupInv(){prompt('Copy this backup code and keep it safe:',btoa(unescape(encodeURIComponent(invStr()))))}
function restoreInv(){const c=prompt('Paste your backup code:');if(!c)return;let q=null;try{q=invParse(decodeURIComponent(escape(atob(c.trim()))))}catch(e){}
 if(!q)return alert('❌ Invalid backup code');INV.pts=q.pts;INV.own=q.own;INV.eq=q.eq;INV.bonus=1;saveInv();showProfile();alert('✅ Account restored')}
function showProfile(){try{$('pfn').textContent='👤 '+(myName||'Player');$('pinv').textContent='🎒 Inventory · ⭐ '+INV.pts+' points';$('ppan').classList.add('h');$('pmenu').classList.remove('h');show('s15')}catch(e){alert('Profile error: '+e.message)}}
function addPts(n){INV.pts+=n;sesPts+=n;saveInv()}
const skKey=id=>id=='kriss'?'vector':id=='cpist'?'usp':id;
function curSkin(id){const e=INV.eq[skKey(id)];return e?SKD[e]:null}
function showInv(){try{renderInv();show('s14')}catch(e){alert('Inventory error: '+e.message)}}
function renderInv(){
 $('ipts').textContent='⭐ '+INV.pts+' points';
 $('iw').innerHTML='';IW.forEach(([id,n])=>{const b=document.createElement('button');b.textContent=n;b.className=id==invW?'on':'';b.onclick=()=>{invW=id;renderInv()};$('iw').appendChild(b)});
 const L=$('isk');L.innerHTML='';
 const mk=(t,sub,cls,fn,dis)=>{const b=document.createElement('button');b.innerHTML=t+'<br><small>'+sub+'</small>';b.className=cls||'';if(dis)b.disabled=true;b.onclick=fn;L.appendChild(b);return b};
 mk('Default','free'+(INV.eq[invW]?'':' · ✔ equipped'),INV.eq[invW]?'':'on',()=>{delete INV.eq[invW];saveInv();renderInv()});
 SKINS.forEach(s=>{const own=(INV.own[invW]||[]).includes(s.id),eq=INV.eq[invW]==s.id,hex='#'+s.c.toString(16).padStart(6,'0');
  const b=mk(s.n+(s.g?' ✨':''),eq?'✔ IN USE':own?'owned · tap to use':'🔒 '+s.p+' pts',eq?'on':'',()=>{
   if(own){INV.eq[invW]=s.id;saveInv();renderInv()}
   else if(INV.pts>=s.p){if(!confirm('Buy '+s.n+' for '+s.p+' points?'))return;INV.pts-=s.p;(INV.own[invW]=INV.own[invW]||[]).push(s.id);INV.eq[invW]=s.id;saveInv();renderInv()}
   else alert('Not enough points. You need '+(s.p-INV.pts)+' more. Keep playing!')});
  b.style.borderColor=hex;if(s.g)b.style.boxShadow='0 0 10px '+hex+',inset 0 0 8px '+hex+'55'})}


// ================= SQUAD: knock-down, heal, dog tags (Solo / Duo / Squad) =================
// You (and your bot squad mates) are KNOCKED DOWN for 3 minutes instead of dying. A mate heals you in 10 s.
// If you bleed out or are finished, a DOG TAG drops: stand next to it for 5 s (walking around is fine) to bring that player back.
const SQ_BLEED=180,SQ_HEAL=10,SQ_TAG=5,SQ_R=2.6;let DT=[],sqLast='';
const isSq=()=>BR&&!FFA&&brSq>1;
const friends=()=>bots.filter(b=>b.team==0);
function dropTag(key){const o=key=='H'?me:bots[+key.slice(1)];if(!o||DT.some(d=>d.key==key))return;
 const g=new T.Group(),tg=new T.Mesh(new T.BoxGeometry(.34,.48,.04),new T.MeshBasicMaterial({color:0xffd23a}));tg.position.y=.9;g.add(tg);
 const rg=new T.Mesh(new T.TorusGeometry(.075,.018,6,12),new T.MeshBasicMaterial({color:0xdddddd}));rg.position.y=1.2;g.add(rg);
 const bm=new T.Mesh(new T.CylinderGeometry(.05,.05,14,6,1,true),new T.MeshBasicMaterial({color:0xffd23a,transparent:true,opacity:.35,depthWrite:false}));bm.position.y=7;g.add(bm);
 g.position.set(o.x,o.y||0,o.z);bg.add(g);DT.push({key,x:o.x,z:o.z,m:g,hl:0})}
function sqRevive(key){
 if(key=='H'){me.hp=50;me.dn=0;me.dd=0;me.pr=0;me.hl=0;delete dead.H;delete lastHit.H;brDeadT=0;endDeath();flash=.3;toast('❤ You are back in the fight!',2.5)}
 else{const b=bots[+key.slice(1)];if(!b)return;b.hp=50;b.dn=0;b.dd=0;b.hl=0;b.sl=null;b.tg=null;b.rv=null;delete dead[key];delete lastHit[key];toast('❤ '+sqName(key)+' is back!',2)}}
const sqName=k=>k=='H'?'You':'Ally '+HERO[0][(bots[+k.slice(1)]||{}).hero||0].n;
function sqPost(dt){
 if(!isSq()||!brZ)return;
 const F=friends(),meUp=()=>me.hp>0&&!me.dn&&!me.pl&&!me.chute&&!inAir(),botUp=b=>b.hp>0&&!b.dn&&!b.dd&&!b.pl&&!b.air;
 const otherUp=ex=>(ex!='H'&&me.hp>0&&!me.dn)||F.some(o=>'B'+o.i!=ex&&o.hp>0&&!o.dn&&!o.dd);
 // --- you ---
 if(me.hp>0&&me.dn){me.dn-=dt;me.pr=1;me.sl=null;if(me.dn<=0){me.dn=0;me.dd=1;me.hp=0;me.pr=0;dropTag('H')}}
 else if(me.hp<=0&&me.dn){me.dn=0;me.dd=1;me.pr=0;dropTag('H')}
 else if(me.hp<=0&&!me.dd){if(!dead.H&&otherUp('H')){me.dn=SQ_BLEED;me.hp=30;me.hl=0;me.pr=1;me.sl=null;flash=.5;toast('🩸 You are knocked down! Your squad is coming to heal you.',3.5)}else{me.dd=1;dropTag('H')}}
 // --- bot squad mates ---
 for(const b of F){const k='B'+b.i;
  if(b.dn){b.dn-=dt;if(b.hp<=0||b.dn<=0){b.dn=0;b.dd=1;b.hp=0;b.sl=null;dropTag(k)}}
  else if(b.hp<=0&&!b.dd){if(!dead[k]&&otherUp(k)){b.hp=30;b.dn=SQ_BLEED;b.hl=0;b.sl=1}else{b.dd=1;dropTag(k)}}}
 // --- who needs help / who can help ---
 const N=[];if(me.dn)N.push({o:me,k:'H',x:me.x,z:me.z,t:SQ_HEAL});
 for(const b of F)if(b.dn)N.push({o:b,k:'B'+b.i,x:b.x,z:b.z,t:SQ_HEAL});
 for(const d of DT)N.push({o:d,k:d.key,x:d.x,z:d.z,t:SQ_TAG,tag:1});
 const H=[];if(meUp())H.push({k:'H',x:me.x,z:me.z});for(const b of F)if(botUp(b))H.push({k:'B'+b.i,x:b.x,z:b.z});
 const done=[];
 for(const q of N){if(H.some(h=>h.k!=q.k&&Math.hypot(h.x-q.x,h.z-q.z)<SQ_R)){q.o.hl=(q.o.hl||0)+dt;if(q.o.hl>=q.t)done.push(q)}else q.o.hl=Math.max(0,(q.o.hl||0)-dt*2)}
 for(const q of done){if(q.tag){bg.remove(q.o.m);DT=DT.filter(d=>d!==q.o)}sqRevive(q.k)}
 for(const b of F){b.rv=null;if(!botUp(b))continue;let bd=1e9;for(const q of N){if(q.k=='B'+b.i)continue;const d=Math.hypot(q.x-b.x,q.z-b.z);if(d<bd){bd=d;b.rv={x:q.x,z:q.z}}}}
 // --- message ---
 let m='';const pc=q=>Math.min(100,Math.round(q.o.hl/q.t*100));
 if(me.dn){const s=Math.ceil(me.dn),q=N.find(x=>x.k=='H');m='🩸 KNOCKED DOWN<br>Bleeding out in '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+'<br>'+(q&&q.o.hl>0?'Teammate healing… '+pc(q)+'%':'Waiting for a teammate to heal you')}
 else if(me.hp>0){const q=N.filter(x=>x.k!='H').sort((a,b)=>Math.hypot(a.x-me.x,a.z-me.z)-Math.hypot(b.x-me.x,b.z-me.z))[0];
  if(q){const d=Math.hypot(q.x-me.x,q.z-me.z);m=d<SQ_R?(q.tag?'🏷 Reviving '+sqName(q.k)+' · '+pc(q)+'%':'❤ Healing '+sqName(q.k)+' · '+pc(q)+'%'):(q.tag?'🏷 '+sqName(q.k)+' dog tag · '+Math.round(d)+' m':'🩸 '+sqName(q.k)+' is down · '+Math.round(d)+' m')}}
 else if(me.dd){const q=N.find(x=>x.k=='H');m='🏷 You are down for good<br>'+(otherUp('H')?'A teammate can pick up your dog tag'+(q&&q.o.hl>0?' · '+pc(q)+'%':''):'')}
 if(m!==sqLast){sqLast=m;$('dnm').innerHTML=m;$('dnm').classList.toggle('h',!m)}}


// ================= BR squad lobby (Duo / Squad) =================
// Host creates a room -> friends join with the 4-digit code -> empty slots are filled with bots
// (automatically after 45 s, or right away with the "Fill with bots" button) -> START BR -> pick character -> play.
let lobT0=0,lobBots=false,lobTick=null;
const LOB_WAIT=45;
function lobFill(){lobBots=true;lobBrUi()}
function lobInit(){clearInterval(lobTick);const sq=gmode=='br'&&brSq>1;
 $('lwt').classList.toggle('h',!sq);
 if(!sq){$('hs').classList.remove('h');$('hbot').classList.add('h');$('hs').textContent='▶ START';return}
 lobT0=Date.now();lobBots=false;lobTick=setInterval(lobBrUi,500);lobBrUi()}
function lobBrUi(){if(gmode!='br'||brSq<2)return;
 const need=brSq-1,have=Math.min(need,conns.length),left=Math.max(0,LOB_WAIT-Math.floor((Date.now()-lobT0)/1000)),full=have>=need;
 if(!full&&left<=0)lobBots=true;
 const ready=full||lobBots,miss=need-have;
 $('lwt').innerHTML=full?'✅ Squad complete · '+(have+1)+'/'+brSq+' players':ready?'🤖 '+miss+' bot'+(miss>1?'s':'')+' will take the empty slot'+(miss>1?'s':'')+' · '+(have+1)+'/'+brSq+' players':'⏳ Waiting for squad mates… '+(have+1)+'/'+brSq+'<br><small>Empty slots become bots in '+left+'s</small>';
 $('hs').classList.toggle('h',!ready);$('hbot').classList.toggle('h',ready);
 $('hs').textContent='▶ START BR'+(full?'':' ('+miss+' bot'+(miss>1?'s':'')+')')}


// ================= Look sensitivity (Settings slider, saved on this phone) =================
let SENS=1;const SK_SENS='csf_sens';
try{const v=parseFloat(localStorage.getItem(SK_SENS));if(v>=.2&&v<=2.5)SENS=v}catch(e){}
function setSens(v){SENS=Math.max(.2,Math.min(2.5,v/100));$('vsl').textContent=SENS.toFixed(2)+'x';try{localStorage.setItem(SK_SENS,SENS)}catch(e){}}
{const s=$('vsens');if(s){s.value=Math.round(SENS*100);$('vsl').textContent=SENS.toFixed(2)+'x'}}

// ================= On-screen markers: dog tags + downed teammates with distance in metres =================
const WPE={};
function sqMarkers(){
 const box=$('wps');if(!box)return;const W=innerWidth,H=innerHeight,seen={};
 if(isSq()&&running&&!buy&&ph==0&&me.hp>0&&!me.dn&&!scoped){
  const L=[];for(const d of DT)L.push({id:'t'+d.key,x:d.x,y:1.3,z:d.z,ic:'🏷',nm:sqName(d.key),c:'#ffd23a'});
  for(const b of friends())if(b.dn)L.push({id:'d'+b.i,x:b.x,y:.8,z:b.z,ic:'🩸',nm:sqName('B'+b.i)+' (down)',c:'#ff7b7b'});
  const V=new T.Vector3();
  for(const o of L){V.set(o.x,o.y,o.z);const dist=Math.hypot(o.x-me.x,o.z-me.z);V.project(cam);
   let sx=(V.x*.5+.5)*W,sy=(-V.y*.5+.5)*H;const behind=V.z>1;if(behind){sx=W-sx;sy=H-sy}
   const on=!behind&&sx>30&&sx<W-30&&sy>60&&sy<H-90;
   const cx=Math.max(34,Math.min(W-34,sx)),cy=Math.max(70,Math.min(H-110,sy));
   let e=WPE[o.id];if(!e){e=WPE[o.id]=document.createElement('div');e.className='wp';box.appendChild(e)}
   const ang=Math.atan2(cy-H/2,cx-W/2);
   e.style.left=cx+'px';e.style.top=cy+'px';e.style.color=o.c;
   e.innerHTML=(on?'':'<span style="display:inline-block;transform:rotate('+ang+'rad)">➤</span> ')+o.ic+' '+o.nm+'<br>'+Math.round(dist)+' m';
   e.style.display='block';seen[o.id]=1}}
 for(const k in WPE)if(!seen[k]){WPE[k].remove();delete WPE[k]}}


// ================= BR / Free For All lobby (3D) =================
// Tap Battle Royale or Free For All -> your character stands on a stage, READY / START on the right side.
// "Add friend" makes a room code; only people who type that code can join, and their character appears too.
// START (host) only works when everybody in the lobby is READY. The host can kick players. Everyone can send emotes.
// Free For All = everybody vs everybody (friends are enemies). BR: friends are squad mates, empty squad slots become bots.
const LX=3000,LZ=3000,esc=v=>String(v).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';'),myKey=()=>isHost?'H':(peer&&peer.id);
const LEM=['👍','😂','🔥','😎','GG','Go!','Hulat ko!','Ready!','🕺 APT.','🍎 Apple','💃 Nasty','🎶 Call Back','🗺 Maps'],LEM0=8; // index >= LEM0 = dance
function lobSkin(){for(const [id] of IW){const e=INV.eq[id];if(e&&SKD[e])return{w:id,s:e}}return{w:'',s:''}}
const lobMsg=()=>Object.assign({t:'lr',r:lobRdy,h:lobHero},lobSkin());
function brLobbyOpen(){isHost=true;NM={H:myName};lobRdy=false;lobHero=prefHero|0;lobOn=true;lobP=[];lobBub={};show('s17');if(gmode=='ffa'&&!peer)openPeer(Math.floor(1000+Math.random()*9000));lobSync()}
function lobGuestOpen(f){gmode=f?'ffa':'br';lobOn=true;lobRdy=false;lobHero=prefHero|0;lobP=[];lobBub={};show('s17');lobRender();if(hostConn&&hostConn.open)hostConn.send(lobMsg())}
function lobClear(){lobMs.forEach(m=>bg&&bg.remove(m));lobMs=[];lobSig='';if(lobG){scene.remove(lobG);lobG=null}const L=$('llab');if(L)L.innerHTML='';const E=$('lemp');if(E)E.classList.add('h')}
function lobSync(){ // host: build the player list, send it to the friends, redraw
 if(!lobOn||!isHost)return;
 lobP=[Object.assign({k:'H',n:myName,h:lobHero,r:lobRdy},lobSkin())];
 conns.forEach(c=>{const r=rp[c.peer];if(r)lobP.push({k:c.peer,n:NM['P'+c.peer]||'P'+String(c.peer).slice(-3),h:r.lh||0,r:!!r.lr,w:r.lw||'',s:r.ls||'',f:r.foe?1:0})});
 conns.forEach(c=>c.open&&c.send({t:'lob',p:lobP}));lobRender()}
function lobMine(){const m=lobP.find(p=>p.k==myKey());if(m){m.r=lobRdy;m.h=lobHero;Object.assign(m,lobSkin())}lobRender()}
function lobRender(){
 if(!lobOn)return;
 if(!lobG){lobG=new T.Group();const f=new T.Mesh(new T.CylinderGeometry(6,6,.2,40),new T.MeshLambertMaterial({color:0x2b303a}));f.position.set(LX,-.1,LZ+.5);
  const r=new T.Mesh(new T.RingGeometry(5.2,5.5,48),new T.MeshBasicMaterial({color:0xffb300,side:T.DoubleSide}));r.rotation.x=-Math.PI/2;r.position.set(LX,.02,LZ+.5);lobG.add(f,r);scene.add(lobG)}
 const sig=lobP.map(p=>p.k+':'+p.h+':'+p.w+':'+p.s).join('|');
 if(sig!==lobSig){lobSig=sig;lobMs.forEach(m=>bg.remove(m));lobMs=lobP.map((p,i)=>{const m=soldier(0,p.h||0,{},true);m.position.set(LX+(i-(lobP.length-1)/2)*1.9,0,LZ);rigChar(m,p.w,p.s);return m})}
 const L=$('llab');if(L.children.length!=lobP.length){L.innerHTML='';lobP.forEach(()=>{const d=document.createElement('div');d.style.cssText='position:absolute;transform:translate(-50%,-100%);text-align:center;font-weight:bold;font-size:14px;text-shadow:0 0 4px #000,0 0 4px #000;white-space:nowrap';
  d.innerHTML='<div class="bb" style="font-size:22px;min-height:28px"></div><div class="nm"></div>';L.appendChild(d)})}
 const mf=(lobP.find(q=>q.k==myKey())||{}).f|0,ffa=gmode=='ffa';
 const rel=(p,i)=>{const foe=ffa||(p.f|0)!=mf,t=foe?'⚔ ENEMY':'🤝 TEAMMATE',c=foe?'#ff7b7b':'#7dff8a';
  return isHost&&!ffa?'<button onclick="lobTeam('+i+')" style="font-size:12px;padding:3px 9px;pointer-events:auto;color:'+c+'">'+t+' ⟲</button>':'<span style="color:'+c+'">'+t+'</span>'};
 lobP.forEach((p,i)=>{const sk=p.w&&SKD[p.s]?'<br><span style="font-size:11px;opacity:.9">🔫 '+esc((IW.find(q=>q[0]==p.w)||[0,p.w])[1])+' · '+esc(SKD[p.s].n)+'</span>':'';
  L.children[i].querySelector('.nm').innerHTML=esc(p.n)+(p.k==myKey()?' (you)':'')+'<br>'+(p.r?'<span style="color:#7dff8a">✅ READY</span>':'<span style="color:#ffd54a">⏳ not ready</span>')+sk+(p.k==myKey()?'':'<br>'+rel(p,i))+(isHost&&p.k!='H'?'<br><button onclick="lobKick('+i+')" style="font-size:11px;padding:2px 8px;pointer-events:auto">❌ Kick</button>':'')});
 const all=lobP.length>0&&lobP.every(p=>p.r),wait=lobP.filter(p=>!p.r).length,ff=gmode=='ffa';
 $('ltt').textContent=ff?'🔫 FREE FOR ALL · everyone vs everyone':'🪂 BATTLE ROYALE';
 $('lrdy').textContent=lobRdy?'⏳ CANCEL READY':'✅ READY';$('lrdy').className=lobRdy?'':'go';
 $('lgo').classList.toggle('h',!isHost);$('lgo').disabled=!all;$('ladd').classList.toggle('h',!isHost);$('lcw').classList.toggle('h',!(isHost&&peer));{const pb=$('lpub');pb.classList.toggle('h',!(MM_URL&&isHost&&peer));pb.textContent=mmPub?'🌐 Public: ON':'🌐 Public: OFF'}
 $('lst').textContent=(isHost?'':'Joined · ')+lobP.length+' player'+(lobP.length>1?'s':'')+(isHost&&!ff&&brSq>1?' / '+brSq+' (empty slots = bots)':'')+(ff&&lobP.length>1?' · ⚔ friends are enemies':'')+(all?' · everyone is READY'+(isHost?' → press START':' · waiting for the host'):' · waiting for '+wait+' to be READY');}
function lobFrame(dt){
 if(cam.fov!=75){cam.fov=75;cam.updateProjectionMatrix()}
 const n=Math.max(1,lobP.length);cam.position.set(LX,1.5,LZ+4.6+n*.55);cam.rotation.set(-.07,0,0);
 lobMs.forEach((m,i)=>{const p=lobP[i],rg=m.userData.rig,b=p&&lobBub[p.k];if(rg&&b&&b.e>=LEM0&&rg.lb!==b.t){rg.lb=b.t;rigDance(m,b.e-LEM0,7)}
  rigTick(m,{x:LX+(i-(lobP.length-1)/2)*1.9,y:0,z:LZ,ry:Math.sin(now*.7+i*1.7)*.3+.35})});
 const L=$('llab');lobP.forEach((p,i)=>{const d=L.children[i],m=lobMs[i];if(!d||!m)return;const v=new T.Vector3(m.position.x,2.15,m.position.z).project(cam);d.style.left=((v.x+1)/2*innerWidth)+'px';d.style.top=((1-v.y)/2*innerHeight)+'px';
  const b=lobBub[p.k],bb=d.querySelector('.bb'),tx=b&&b.t>now?LEM[b.e]||'':'';if(bb.textContent!==tx)bb.textContent=tx})}
function lobReady(){lobRdy=!lobRdy;if(isHost)lobSync();else{if(hostConn&&hostConn.open)hostConn.send(lobMsg());lobMine()}}
function lobHeroSw(d){const n=HERO[0].length;lobHero=(lobHero+d+n)%n;if(isHost)lobSync();else{if(hostConn&&hostConn.open)hostConn.send(lobMsg());lobMine()}}
function lobOpenRoom(){if(gmode=='br'&&brSq<2)brSq=2;if(!peer)openPeer(Math.floor(1000+Math.random()*9000))}
function lobAdd(){if(!isHost)return;lobOpenRoom();lobRender()}
function lobStart(){if(!isHost||!lobP.length||!lobP.every(p=>p.r))return;hostStart()}
function lobLeave(){mmStop();lobOn=false;lobClear();leaveRoom();show('s1')}
function lobTeam(i){const p=lobP[i];if(!isHost||gmode!='br'||!p||p.k=='H')return;const r=rp[p.k];if(!r)return;r.foe=!r.foe;lobSync()}
function lobKick(i){const p=lobP[i];if(!isHost||!p||p.k=='H')return;const c=conns.find(x=>x.peer==p.k);if(!c)return;try{c.send({t:'kick'})}catch(e){}setTimeout(()=>{try{c.close()}catch(e){}},150)}
function lobEmoteAll(k,e){lobBub[k]={e,t:now+3};conns.forEach(c=>c.open&&c.send({t:'lem',k,e}))}
function lobEmote(e){$('lemp').classList.add('h');if(isHost)lobEmoteAll('H',e);else if(hostConn&&hostConn.open)hostConn.send({t:'le',e})}
function lobEmBtns(){const E=$('lemp');if(E.children.length)return;LEM.forEach((t,i)=>{const b=document.createElement('button');b.textContent=t;b.onclick=()=>lobEmote(i);E.appendChild(b)})}
function lobEmToggle(){lobEmBtns();$('lemp').classList.toggle('h')}


// ================= New menu: Home -> Play -> Choose mode -> options -> Start. Profile = Characters / Skins / Weapons =================
// A 3D background (dusk sky, floor, crates) with your character holding your weapon (with its skin) is behind all the menus.
// ================= CHARACTER RIG v2: exact weapon grip (2-bone IK arms) + trending dances =================
// The old menu soldier had a rifle baked into its mesh and a second gun floating next to it. Now the soldier is built WITHOUT arms/rifle
// (soldier(...,true)), real arms are added that follow the weapon's grip + handguard, and the arms can also dance.
const DN=[['APT.','🕺'],['Apple','🍎'],['Nasty','💃'],['Call Back','🎶'],['Maps','🗺']]; // 2026 trending dances (stylised versions, not the exact choreography)
const UPV=new T.Vector3(0,-1,0),_s=Math.sin,_c=Math.cos,_ab=Math.abs;
function mkArm(par,sx,ka){
 const a=.33,b=.31,sh=new T.Group(),el=new T.Group();
 sh.position.set(sx*ka.SX,1.48,0);el.position.y=-a;sh.add(el);par.add(sh);
 const M=(g,mt,y,s)=>{const o=new T.Mesh(g,mt);o.position.y=y;if(s)o.scale.set(s[0],s[1],s[2]);o.castShadow=true;return o};
 sh.add(M(new T.CylinderGeometry(.072,.064,a,10),ka.jm,-a/2),M(new T.SphereGeometry(.07,10,8),ka.jm,0));
 el.add(M(new T.SphereGeometry(.066,10,8),ka.jm,0),M(new T.CylinderGeometry(.062,.052,b,10),ka.jm,-b/2),M(new T.CylinderGeometry(.058,.058,b*.2,10),ka.cuff,-b*.86),M(new T.SphereGeometry(.052,10,8),ka.hand,-b-.012,[1,.85,1.25]));
 return{sh,el,a,b,sx}}
// 2-bone IK: put the hand on H (character space); pole = which way the elbow points
function armIK(A,H,pole){
 const S=A.sh.position,d=H.clone().sub(S),L=Math.max(.05,d.length()),dir=d.clone().divideScalar(L),a=A.a,b=A.b,Lc=Math.max(.2,Math.min(L,a+b-.004));
 const x=(Lc*Lc+a*a-b*b)/(2*Lc),h=Math.sqrt(Math.max(0,a*a-x*x)),pd=pole.clone();pd.sub(dir.clone().multiplyScalar(pd.dot(dir)));if(pd.lengthSq()<1e-6)pd.set(0,-1,0);pd.normalize();
 const E=S.clone().add(dir.clone().multiplyScalar(x)).add(pd.multiplyScalar(h));
 A.sh.quaternion.setFromUnitVectors(UPV,E.clone().sub(S).normalize());
 const fw=H.clone().sub(E).normalize().applyQuaternion(A.sh.quaternion.clone().invert());
 A.el.quaternion.setFromUnitVectors(UPV,fw)}
// free pose for dances: upper-arm direction (x = outward) + elbow bend (radians)
function armDir(A,ox,oy,oz,bend){A.sh.quaternion.setFromUnitVectors(UPV,new T.Vector3(A.sx*ox,oy,oz).normalize());A.el.quaternion.setFromAxisAngle(new T.Vector3(1,0,0),-bend)}
const GCL=id=>id=='knife'?'kn':(id=='usp'||id=='glock')?'pi':'ri';
function rigGrip(m){
 const rg=m.userData.rig;if(!rg||!rg.gun)return;const G=GP[rg.wid]||GP.ak,cl=GCL(rg.wid),g=rg.gun;
 const Rt=cl=='kn'?[-.13,1.1,.3]:cl=='pi'?[-.05,1.3,.42]:[.02,1.22,.2],pitch=cl=='kn'?.55:cl=='pi'?.04:.06,sc=cl=='kn'?1:cl=='pi'?.9:.72,ry=cl=='kn'?-.01:-.105;
 g.rotation.order='YXZ';g.rotation.set(pitch,Math.PI,0);g.scale.setScalar(sc);g.position.set(0,0,0);g.updateMatrix();
 const hp=(x,y,z)=>new T.Vector3(x,y,z).applyMatrix4(g.matrix); // gun-local point -> character space
 const r0=hp(0,ry,G.rh);g.position.set(Rt[0]-r0.x,Rt[1]-r0.y,Rt[2]-r0.z);g.updateMatrix();
 armIK(rg.B,hp(0,ry,G.rh),new T.Vector3(-.6,-.8,-.25));                       // right hand = pistol grip
 if(cl=='kn')armDir(rg.A,.15,-1,.1,.3);                                          // knife: free hand relaxed
 else armIK(rg.A,cl=='pi'?hp(-.05,-.1,G.lh):hp(-.004,-.068,Math.max(G.lh,-.5)),new T.Vector3(.6,-.8,-.25)); // left hand = handguard / supports the pistol
}
function rigStow(m,on){const rg=m.userData.rig;if(!rg||!rg.gun)return;if(on){const g=rg.gun;g.rotation.order='YXZ';g.rotation.set(1.25,0,.2);g.scale.setScalar(.72);g.position.set(.08,1.0,-.22)}else rigGrip(m)} // dancing: weapon slung on the back
function rigChar(m,wid,skid){
 const ka=m.userData.ka;if(!ka)return null;
 const rg={A:mkArm(m,1,ka),B:mkArm(m,-1,ka),gun:null,wid:GP[wid]?wid:'ak',dn:null};m.userData.rig=rg;
 const gn=lobGun(rg.wid,skid);if(gn){m.add(gn);rg.gun=gn}
 rigGrip(m);return rg}
function rigDance(m,i,dur){const rg=m.userData.rig;if(!rg||i<0||i>=DNF.length)return;rg.dn={i,t0:now,dur:dur||8};rigStow(m,true)}
function rigStop(m){const rg=m&&m.userData.rig;if(rg&&rg.dn){rg.dn=null;rigStow(m,false)}}
function rigTick(m,b){
 const rg=m.userData.rig,P=m.userData.an;
 if(rg&&rg.dn){const t=now-rg.dn.t0;if(t<rg.dn.dur){m.position.z=b.z;m.rotation.x=0;DNF[rg.dn.i](m,rg,t,b);return}rg.dn=null;rigStow(m,false)}
 m.position.set(b.x,b.y,b.z);m.rotation.set(0,b.ry,0);if(P){P.a=.04;applyWalk(P)}}
// squat/bounce that keeps both feet planted (hip -k, knee +2k, body drops 0.9*(1-cos k))
function dSq(m,b,k){const P=m.userData.an;P.L[0].rotation.x=P.R[0].rotation.x=-k;P.L[1].rotation.x=P.R[1].rotation.x=2*k;m.position.y=b.y-.9*(1-_c(k))}
const DNF=[
 // 0 APT. - one arm up and pumping, other hand at the hip, side-step bounce
 (m,rg,t,b)=>{const w=t*12.566,sw=_s(w/4)>0?1:-1,up=sw>0?rg.A:rg.B,lo=sw>0?rg.B:rg.A;
  dSq(m,b,.16+.14*_ab(_s(w/2)));armDir(up,.25+.2*_s(w),1,.15,.5+.35*_ab(_s(w/2)));armDir(lo,.5,-.35,.55,1.7);
  m.position.x=b.x+_s(w/4)*.2;m.rotation.y=b.ry+_s(w/4)*.45;m.rotation.z=_s(w/2)*.05},
 // 1 Apple - arms swing side to side at the chest, alternating foot taps, hip sway
 (m,rg,t,b)=>{const w=t*12.566,hs=_s(w/2),P=m.userData.an;dSq(m,b,.12+.06*_ab(hs));
  P.L[0].rotation.x=-.12-.35*Math.max(0,hs);P.R[0].rotation.x=-.12-.35*Math.max(0,-hs);
  armDir(rg.A,.15+.55*hs,-.25,.85,1.6);armDir(rg.B,.15-.55*hs,-.25,.85,1.6);
  m.rotation.y=b.ry+hs*.4;m.rotation.z=hs*.06;m.position.x=b.x},
 // 2 Nasty - low groove, hands on hips, big hip roll
 (m,rg,t,b)=>{const w=t*12.566,hs=_s(w/2);dSq(m,b,.32+.24*hs);
  armDir(rg.A,.8+.1*hs,-.55,-.1,1.9);armDir(rg.B,.8-.1*hs,-.55,-.1,1.9);
  m.rotation.y=b.ry+_s(w/2+1.2)*.55;m.rotation.z=hs*.1;m.position.x=b.x},
 // 3 Call Back - swagger bounce, pointing arm forward/up, other arm swings back, switches every beat
 (m,rg,t,b)=>{const w=t*12.566,sg=_s(w/2)>0?1:-1,f=sg>0?rg.A:rg.B,o=sg>0?rg.B:rg.A,P=m.userData.an;dSq(m,b,.2+.12*_ab(_s(w/2)));
  P.L[0].rotation.x-=.25*Math.max(0,sg);P.R[0].rotation.x-=.25*Math.max(0,-sg);
  armDir(f,.15,.35+.4*_ab(_s(w/2)),.95,.25);armDir(o,.45,-.8,-.35,.7);
  m.rotation.y=b.ry+.3*sg;m.rotation.z=.08*sg;m.position.x=b.x},
 // 4 Maps - hands draw circles in the air, side shuffle
 (m,rg,t,b)=>{const a=t*6.283,hs=_s(a),P=m.userData.an;dSq(m,b,.14+.1*_ab(hs));
  P.L[0].rotation.x=-.2-.35*Math.max(0,hs);P.R[0].rotation.x=-.2-.35*Math.max(0,-hs);
  armDir(rg.A,.7+.25*_c(a),.15+.55*_s(a),.55+.3*_s(a+1.6),.5);armDir(rg.B,.7+.25*_c(a+3.14),.15+.55*_s(a+3.14),.55+.3*_s(a+4.7),.5);
  m.position.x=b.x+hs*.25;m.rotation.y=b.ry+hs*.3;m.rotation.z=0}
];
// weapon model for menu / lobby: real round barrels, scopes, metal shading, skin colour
const LENS=new T.MeshStandardMaterial({color:0x1b3f8a,metalness:.9,roughness:.05,envMap:GENV,emissive:0x0a2260,emissiveIntensity:.8});
function gunDetail(id,add){
 const bx=(w,h,d)=>new T.BoxGeometry(w,h,d),cy=(r,l,n)=>new T.CylinderGeometry(r,r,l,n||12),CZ=Math.PI/2;
 const DK=gm(0x18181a,.85,.32),RL=gm(0x2a2a2e,.8,.4),BK=gm(0x060606,.4,.6,.3),STL=gm(0x8a8e95,.95,.26,1.1),POL=gm(0x141518,.12,.72,.35),WDM=woodMat(0x7a4a20);
 const B=(w,h,d,x,y,z,m,rx)=>add(bx(w,h,d),m,x,y,z,rx),C=(r,l,x,y,z,m)=>add(cy(r,l),m,x,y,z,CZ),V=(r,l,x,y,z,m)=>add(cy(r,l),m,x,y,z,0),
  SD=(w,h,d,y,z,m)=>{B(w,h,d,.0+.0,y,z,m)};
 const both=(w,h,d,x,y,z,m)=>{B(w,h,d,x,y,z,m);B(w,h,d,-x,y,z,m)};
 const snp=(zs,zb,zt)=>{ // bolt-action sniper: mounts, turrets, bolt handle, muzzle brake, cheek rest, butt pad
  B(.022,.03,.022,0,.062,zs+.1,DK);B(.022,.03,.022,0,.062,zs-.1,DK);
  V(.012,.032,0,.135,zs,DK);add(cy(.011,.032),DK,.045,.095,zs).rotation.z=CZ;
  add(cy(.007,.085),STL,.05,.025,-.02).rotation.z=CZ;add(new T.SphereGeometry(.015,10,8),STL,.096,.02,-.02);
  C(.024,.09,0,.02,zb,DK);both(.052,.006,.014,0,.02,zb-.02,BK);both(.006,.03,.014,.026,.02,zb+.02,BK);
  B(.05,.03,.22,0,.075,.22,POL);B(.064,.12,.014,0,-.01,zt,DK);B(.05,.07,.1,0,-.1,-.1,DK)};
 const D={
  usp(){both(.004,.03,.09,.031,.012,-.1,BK);B(.045,.016,.07,0,-.045,-.2,DK);B(.012,.022,.016,0,.02,.012,STL);B(.052,.012,.075,0,-.152,-.02,DK);for(let k=0;k<4;k++)both(.004,.012,.05,.026,-.09-k*.0,-.02,BK)},
  glock(){both(.004,.03,.09,.031,.012,-.1,BK);B(.045,.016,.07,0,-.045,-.19,DK);B(.052,.012,.075,0,-.152,-.02,DK);for(let k=0;k<3;k++)B(.054,.004,.05,0,-.07-k*.02,-.03,BK);both(.062,.006,.035,0,.015,-.22,BK)},
  mp5(){B(.045,.12,.055,0,-.1,.0,POL,.25);for(let k=0;k<4;k++)both(.004,.02,.03,.031,-.07,-.32-k*.04,BK);C(.028,.02,0,.012,-.63,DK);B(.006,.03,.006,0,.045,-.63,DK);V(.02,.03,0,.065,-.05,DK);
   B(.01,.01,.3,.025,.03,.25,STL);B(.01,.01,.3,-.025,.03,.25,STL);B(.05,.07,.012,0,.0,.4,DK);B(.04,.09,.06,0,-.25,-.19,POL,-.15);B(.044,.012,.07,0,-.285,-.18,DK,-.15);B(.012,.018,.04,.043,.02,-.25,STL)},
  nova(){C(.017,.62,0,-.03,-.7,STL);for(let k=0;k<7;k++)B(.064,.066,.01,0,-.05,-.38-k*.04,DK);C(.022,.025,0,-.03,-1.0,DK);B(.008,.012,.008,0,.052,-1.0,STL);both(.004,.04,.12,.036,.02,-.12,BK);B(.062,.11,.014,0,-.02,.335,DK);B(.05,.03,.1,0,.05,.2,WDM)},
  ak(){V(.014,.34,0,.062,-.5,STL).rotation.x=CZ;B(.06,.03,.3,0,.04,-.48,WDM);B(.03,.02,.04,0,.03,-.84,DK);B(.01,.05,.012,0,.058,-.84,DK);B(.04,.018,.05,0,.058,-.35,DK);
   B(.05,.13,.06,0,-.09,.0,WDM,.25);both(.004,.07,.02,.037,.0,-.12,STL);B(.065,.11,.012,0,-.04,.355,DK);
   B(.06,.07,.085,0,-.215,-.165,POL,.45);B(.062,.016,.095,0,-.255,-.19,DK,.5);for(let k=0;k<3;k++)B(.074,.006,.4,0,.05-k*.0,-.2,DK)},
  m4(){for(let k=0;k<6;k++)B(.03,.014,.012,0,.04,-.4-k*.05,DK);for(let k=0;k<5;k++)both(.004,.03,.014,.034,0,-.4-k*.05,BK);B(.03,.06,.03,0,.045,-.7,DK);B(.006,.035,.006,0,.085,-.7,DK);
   B(.045,.11,.055,0,-.1,.04,POL,.3);B(.054,.014,.08,0,-.252,-.12,DK);B(.03,.03,.02,0,.1,-.12,DK);both(.004,.035,.1,.036,.015,-.05,BK);B(.035,.014,.04,0,.065,.07,DK);B(.06,.1,.012,0,-.01,.355,DK)},
  vector(){for(let k=0;k<8;k++)B(.042,.008,.01,0,.084,-.06-k*.04,DK);B(.03,.09,.04,0,-.08,-.56,POL,.15);for(let k=0;k<4;k++)both(.004,.03,.05,.036,.02,-.12-k*.07,BK);
   C(.022,.07,0,.12,-.2,DK);C(.017,.004,0,.12,-.238,LENS);C(.02,.05,0,0,-.71,DK);B(.05,.012,.07,0,-.238,-.134,DK,.35);B(.05,.07,.01,0,-.02,.33,DK);B(.012,.012,.25,.03,.03,.22,STL)},
  awp(){snp(-.3,-1.3,.4)},scout(){snp(-.28,-1.17,.37)}};
 D.kriss=D.vector;if(D[id])D[id]()}
function lobGunC(id){return(LGC[id]||(LGC[id]=lobGun(id))).clone()}const LGC={};
function lobGun(wid,skid){
 const G=GP[wid];if(!G)return null;const SK=skid&&SKD[skid],g=new T.Group();
 const DK=new T.MeshStandardMaterial({color:0x17171a,metalness:.8,roughness:.4,envMap:GENV,envMapIntensity:.9});
 const mk=(c,i)=>{if(!SK)return gunMat(c);let col=c,gl=0;if(SK&&(wid!='knife'||i==0)){col=i==0||SK.g?SK.c:dk2(SK.c,.55);gl=SK.g}
  const m=new T.MeshStandardMaterial({color:col,metalness:.62,roughness:.38,envMap:GENV,envMapIntensity:.9});if(gl){m.emissive=new T.Color(SK.c);m.emissiveIntensity=.7}return m};
 G.p.forEach(([w,h,d,x,y,z,c,rx],i)=>{const mt=mk(c,i);let o;
  if(c==0x111111&&d>=.2&&w<=.036){o=new T.Mesh(new T.CylinderGeometry(w*.46,w*.5,d,14),mt);o.rotation.x=Math.PI/2;
   const mz=new T.Mesh(new T.CylinderGeometry(w*.68,w*.68,.07,12),DK);mz.rotation.x=Math.PI/2;mz.position.set(x,y,z-d/2+.005);g.add(mz)}
  else if(c==0x111111&&w>=.05&&d>=.25){o=new T.Mesh(new T.CylinderGeometry(.025,.029,d,16),mt);o.rotation.x=Math.PI/2}
  else{o=new T.Mesh(new T.BoxGeometry(w,h,d),mt);if(rx)o.rotation.x=rx}
  o.position.set(x,y,z);o.castShadow=true;g.add(o)});
 if(wid!='knife'){const [w,h,d,x,y,z]=G.p[0],r=new T.Mesh(new T.BoxGeometry(w*.5,.012,d*.9),DK);r.position.set(x,y+h/2+.006,z);g.add(r); // top rail
  const add=(geo,mt,px,py,pz,rx)=>{const o=new T.Mesh(geo,mt);o.position.set(px,py,pz);if(rx)o.rotation.x=rx;o.castShadow=true;g.add(o);return o};
  const pist=wid=='usp'||wid=='glock',n=Math.min(9,Math.floor(d/.05));if(!pist)for(let k=0;k<n;k++)add(new T.BoxGeometry(w*.5,.016,.013),DK,x,y+h/2+.008,z-d*.44+k*(d*.88/Math.max(1,n-1)));
  const gz=(GP[wid].rh||-.03)-.06,gy=y-h/2-.04;add(new T.BoxGeometry(.01,.012,.085),DK,x,gy,gz);add(new T.BoxGeometry(.01,.04,.01),DK,x,gy+.02,gz-.043);add(new T.BoxGeometry(.008,.026,.01),DK,x,gy+.022,gz);
  gunDetail(wid,add)}
 return g}
// ---------- emote buttons on the main menu ----------
function mnEmoteToggle(){const P=$('mne');if(!P.children.length){DN.forEach(([n,ic],i)=>{const b=document.createElement('button');b.textContent=ic+' '+n;b.onclick=()=>{if(mnC)rigDance(mnC,i,8)};P.appendChild(b)});
 const s=document.createElement('button');s.textContent='✖ Stop';s.onclick=()=>rigStop(mnC);P.appendChild(s)}P.classList.toggle('h')}

const MX=-3000,MZ=-3000;
let mnOn=false,mnG=null,mnC=null,mnView='home',mnSig='',prefHero=0;
try{const v=+localStorage.getItem('csf_hero');if(v>=0&&v<20)prefHero=v|0}catch(e){}
function setPrefHero(i){prefHero=i;try{localStorage.setItem('csf_hero',i)}catch(e){}}
function cvTex(w,h,fn,rep){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.anisotropy=Math.min(8,ren.capabilities.getMaxAnisotropy());if(rep){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rep[0],rep[1])}return t}
function mnBuild(){
 if(mnG)return;mnG=new T.Group();scene.add(mnG);const U=mnG.userData,rnd=Math.random;
 const S=(c,r,m,map)=>{const o={color:c,roughness:r==null?.7:r,metalness:m||0,envMap:GENV,envMapIntensity:.5};if(map)o.map=map;return new T.MeshStandardMaterial(o)};
 const put=(o,x,y,z,ry,cs,rc)=>{o.position.set(MX+x,y,MZ+z);if(ry)o.rotation.y=ry;o.castShadow=cs!==false;o.receiveShadow=rc!==false;mnG.add(o);return o};
 // ---- sky: stars, glowing moon, 3 layers of city skyline with lit windows (hi-res) ----
 const sky=cvTex(2048,1024,(x,W,H)=>{
  const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#04061a');g.addColorStop(.34,'#1b1850');g.addColorStop(.6,'#6a2b78');g.addColorStop(.8,'#d2557a');g.addColorStop(1,'#ff9a5a');x.fillStyle=g;x.fillRect(0,0,W,H);
  for(let i=0;i<460;i++){x.fillStyle='rgba(255,255,255,'+(.2+rnd()*.7)+')';const s=rnd()<.08?2.6:1.3;x.fillRect(rnd()*W,rnd()*H*.52,s,s)}
  const mx=1500,my=470,mr=120,gr=x.createRadialGradient(mx,my,mr*.7,mx,my,mr*3.4);gr.addColorStop(0,'rgba(255,230,190,.5)');gr.addColorStop(1,'rgba(255,230,190,0)');x.fillStyle=gr;x.fillRect(mx-mr*4,my-mr*4,mr*8,mr*8);
  x.fillStyle='#ffe9c4';x.beginPath();x.arc(mx,my,mr,0,7);x.fill();x.fillStyle='rgba(190,160,130,.35)';[[-34,-22,30],[38,26,22],[-12,54,16],[48,-42,14],[-52,30,12]].forEach(([dx,dy,r])=>{x.beginPath();x.arc(mx+dx,my+dy,r,0,7);x.fill()});
  [['#3a2160',.80,.2,0],['#241547',.84,.26,1],['#0d0b22',.9,.34,2]].forEach(([col,gy,hm,L])=>{x.fillStyle=col;let px=-20;const base=H*gy;
   while(px<W){const w=70+rnd()*130,h=H*(.06+rnd()*hm);x.fillRect(px,base-h,w,h+H);
    if(L>0)for(let wy=base-h+14;wy<base-6;wy+=18)for(let wx=px+9;wx<px+w-12;wx+=16)if(rnd()<.34){x.fillStyle=rnd()<.8?'rgba(255,214,120,.85)':'rgba(120,220,255,.8)';x.fillRect(wx,wy,6,9);}
    x.fillStyle=col;px+=w+rnd()*10}})});
 const wall=new T.Mesh(new T.PlaneGeometry(60,30),new T.MeshBasicMaterial({map:sky,fog:false}));wall.position.set(MX,11,MZ-14);mnG.add(wall);
 // ---- floor: dark metal plates with neon grid ----
 const ft=cvTex(512,512,(x,W,H)=>{x.fillStyle='#262b38';x.fillRect(0,0,W,H);for(let i=0;i<2600;i++){const g=40+rnd()*40|0;x.fillStyle='rgba('+g+','+g+','+(g+8)+',.35)';x.fillRect(rnd()*W,rnd()*H,2,2)}
  x.strokeStyle='rgba(8,10,18,.95)';x.lineWidth=5;x.strokeRect(2,2,W-4,H-4);x.strokeStyle='rgba(120,150,210,.2)';x.lineWidth=2;x.strokeRect(7,7,W-14,H-14);x.fillStyle='rgba(130,150,200,.28)';[[24,24],[W-24,24],[24,H-24],[W-24,H-24]].forEach(([a,c])=>{x.beginPath();x.arc(a,c,5,0,7);x.fill()})},[16,16]);
 const fl=new T.Mesh(new T.CircleGeometry(40,64),S(0xffffff,.5,.35,ft));fl.rotation.x=-Math.PI/2;put(fl,0,0,0,0,false,true);
 const gr=new T.GridHelper(80,40,0x3b6cff,0x1d2a55);gr.position.set(MX,.03,MZ);gr.material.transparent=true;gr.material.opacity=.45;mnG.add(gr);
 // ---- platform with glowing yellow ring ----
 const pf=new T.Mesh(new T.CylinderGeometry(2.3,2.45,.2,64),S(0x303848,.35,.7));put(pf,0,.1,0);
 const top=new T.Mesh(new T.CylinderGeometry(2.0,2.0,.02,64),S(0x8a94b0,.45,.5));put(top,0,.205,0,0,false,true);
 const rg=new T.Mesh(new T.RingGeometry(2.0,2.3,64),new T.MeshBasicMaterial({color:0xffc400,side:T.DoubleSide,transparent:true,opacity:.9,fog:false}));rg.rotation.x=-Math.PI/2;rg.position.set(MX,.215,MZ);mnG.add(rg);U.ring=rg;
 const gl=new T.Mesh(new T.RingGeometry(2.3,2.9,64),new T.MeshBasicMaterial({color:0xffb300,side:T.DoubleSide,transparent:true,opacity:.18,blending:T.AdditiveBlending,depthWrite:false,fog:false}));gl.rotation.x=-Math.PI/2;gl.position.set(MX,.22,MZ);mnG.add(gl);
 // ---- props: wooden crates, striped barrels, sandbags ----
 const wt=cvTex(256,256,(x,W,H)=>{x.fillStyle='#8a6338';x.fillRect(0,0,W,H);for(let i=0;i<8;i++){x.fillStyle=i%2?'#7d5832':'#94693c';x.fillRect(0,i*32,W,32);x.strokeStyle='rgba(40,25,10,.6)';x.lineWidth=2;x.strokeRect(0,i*32,W,32)}
  for(let i=0;i<260;i++){x.strokeStyle='rgba(60,35,15,'+rnd()*.25+')';x.beginPath();const y=rnd()*H;x.moveTo(0,y);x.lineTo(W,y+(rnd()-.5)*6);x.stroke()}
  x.strokeStyle='#3a2813';x.lineWidth=18;x.strokeRect(9,9,W-18,H-18);x.strokeStyle='rgba(20,12,4,.85)';x.lineWidth=14;x.beginPath();x.moveTo(14,14);x.lineTo(W-14,H-14);x.stroke();x.fillStyle='#c9b27a';[[18,18],[W-18,18],[18,H-18],[W-18,H-18]].forEach(([a,c])=>{x.beginPath();x.arc(a,c,5,0,7);x.fill()})});
 const crate=(s,x,y,z,ry,tint)=>{const m=S(tint||0xffffff,.8,0,wt);put(new T.Mesh(new T.BoxGeometry(s,s,s),m),x,y,z,ry)};
 crate(1.3,-4.2,.65,-3.2,.3);crate(1.3,-5.6,.65,-2,-.2,0xd9c3a0);crate(1.1,-4.8,1.85,-2.8,.5);crate(1.4,4.6,.7,-4,-.4,0xd9c3a0);crate(1.2,5.9,.6,-2.4,.2);
 const bt=col=>cvTex(256,128,(x,W,H)=>{x.fillStyle=col;x.fillRect(0,0,W,H);for(let i=0;i<500;i++){x.fillStyle='rgba(0,0,0,'+rnd()*.08+')';x.fillRect(rnd()*W,rnd()*H,2,2)}x.fillStyle='rgba(0,0,0,.32)';[.1,.5,.9].forEach(f=>x.fillRect(0,H*f-5,W,10));x.fillStyle='#ffd23f';for(let i=0;i<8;i++)x.fillRect(i*32,H*.58,16,H*.2)});
 [[3.4,-2.6,'#b03a2e'],[5.1,-1.2,'#2e6db0']].forEach(([bx,bz,bc])=>{put(new T.Mesh(new T.CylinderGeometry(.45,.45,1.1,28),S(0xffffff,.45,.35,bt(bc))),bx,.55,bz);
  [.02,1.08].forEach(y=>put(new T.Mesh(new T.TorusGeometry(.455,.03,8,28),S(0x555a66,.4,.8)),bx,y,bz,0,false,false).rotation.x=Math.PI/2)});
 const sb=S(0x8a7c5a,.95,0);for(let r=0;r<3;r++)for(let c=0;c<3-r;c++){const o=new T.Mesh(new T.SphereGeometry(.5,14,10),sb);o.scale.set(1.25,.46,.72);put(o,-1.6+c*1.3+r*.65,.23+r*.42,-6,(c%2?.06:-.05))}
 // ---- lights: warm key, cool + magenta rims, soft light cones, floating dust ----
 const k=new T.PointLight(0xffc27a,1.2,22);k.position.set(MX+2.5,3.2,MZ+3.5);mnG.add(k);
 const r1=new T.PointLight(0x4f8cff,1.1,20);r1.position.set(MX-3.5,2.6,MZ-2.2);mnG.add(r1);
 const r2=new T.PointLight(0xff3da6,.9,18);r2.position.set(MX+3.6,2.4,MZ-2.6);mnG.add(r2);
 U.beams=[[-1.8,0xbcd4ff],[1.8,0xffd98a]].map(([bx,col])=>{const b=new T.Mesh(new T.ConeGeometry(2.1,9,28,1,true),new T.MeshBasicMaterial({color:col,transparent:true,opacity:.06,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,fog:false}));b.position.set(MX+bx,4.5,MZ-2);mnG.add(b);return b});
 const N=110,pa=new Float32Array(N*3);for(let i=0;i<N;i++){pa[i*3]=(rnd()-.5)*12;pa[i*3+1]=rnd()*6;pa[i*3+2]=(rnd()-.5)*9}
 const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(pa,3));const dust=new T.Points(pg,new T.PointsMaterial({color:0xfff0c0,size:.055,transparent:true,opacity:.65,depthWrite:false,fog:false}));dust.position.set(MX,0,MZ);mnG.add(dust);U.dust=dust}
function mnChar(){
 const sk=lobSkin(),w=sk.w||'ak',sig=prefHero+':'+w+':'+sk.s;if(sig===mnSig&&mnC)return;mnSig=sig;if(mnC)mnG.remove(mnC);
 const m=soldier(0,Math.min(prefHero,HERO[0].length-1),{},true);m.position.set(MX,.17,MZ);mnG.add(m);rigChar(m,w,sk.s);mnC=m}
function mnFrame(dt){
 if(!mnG)return;if(cam.fov!=58){cam.fov=58;cam.updateProjectionMatrix()}mnChar();
 const left=mnView=='left';cam.position.set(MX+(left?1.35:0),1.35,MZ+4.5);cam.rotation.set(-.05,0,0);
 rigTick(mnC,{x:MX,y:.17,z:MZ,ry:(left?.75:.5)+_s(now*.6)*.12});
 const U=mnG.userData;if(U.ring)U.ring.material.opacity=.75+.25*_s(now*3);
 if(U.dust){const p=U.dust.geometry.attributes.position,a=p.array;for(let i=0;i<a.length;i+=3){a[i+1]+=dt*.12;a[i]+=_s(now*.5+i)*dt*.04;if(a[i+1]>6)a[i+1]=0}p.needsUpdate=true}
 if(U.beams)U.beams.forEach((b,i)=>b.material.opacity=.05+.025*_s(now*1.3+i*2))}

function mnSet(id){
 const LF=['s14','s15','s21','s22','s23'],HM=['s1','s2','s3','s8','s11','s12'];
 mnOn=!running&&(LF.includes(id)||HM.includes(id));mnView=LF.includes(id)?'left':'home';
 if(mnOn){mnBuild();mnG.visible=true;scene.background=new T.Color(0x0b1024);scene.fog=new T.Fog(0x0b1024,14,48)}else if(mnG)mnG.visible=false;
 if(id=='s1')$('hwho').textContent=(myName?'👤 '+myName+' · ':'')+'⭐ '+INV.pts+' points'}
function mnHide(){mnOn=false;if(mnG)mnG.visible=false}
function goPlay(){if(!myName){pendNext=()=>show('s23');show('s11')}else show('s23')}
function goJoin(){if(!myName){pendNext=()=>show('s2');show('s11')}else show('s2')}
function classicSolo(){isHost=true;NM={H:myName};conns=[];hostStart()}
function optStart(){const go=()=>{if(gmode=='classic')classicSolo();else brLobbyOpen()};if(!myName){pendNext=go;show('s11')}else go()}
function optFriends(){const go=()=>mkRoom();if(!myName){pendNext=go;show('s11')}else go()}
function pfName(){pendNext=showProfile;show('s11')}
function pfTab(t){
 const P=$('ppan');P.innerHTML='';const hd=document.createElement('div');hd.style.fontWeight='bold';hd.textContent=t=='c'?'🧍 Characters':'🔫 Weapons';P.appendChild(hd);
 if(t=='c')HERO[0].forEach((h,i)=>{const b=document.createElement('button');b.textContent=h.n;b.className=prefHero==i?'on':'';b.onclick=()=>{setPrefHero(i);[...P.querySelectorAll('button')].forEach(q=>q.classList.remove('on'));b.className='on'};P.appendChild(b)});
 else IW.forEach(([id,n])=>{const o=(INV.own[id]||[]).length,e=INV.eq[id]&&SKD[INV.eq[id]]?SKD[INV.eq[id]].n:'Default',b=document.createElement('button');b.innerHTML='🔫 <b>'+esc(n)+'</b> · '+esc(e)+(o?' ('+o+')':'');b.onclick=()=>{invW=id;showInv()};P.appendChild(b)});
 const bk=document.createElement('button');bk.textContent='◀ Back';bk.onclick=()=>{P.classList.add('h');$('pmenu').classList.remove('h')};P.appendChild(bk);
 $('pmenu').classList.add('h');P.classList.remove('h')}
btns('ltc',[[0,'🔵 BLUE · SWAT'],[1,'🔴 RED · REBELS']],()=>lobbyTeam,k=>lobbyTeam=k);
window.mnReady=true;mnSet('s1');


// ================= Online matchmaking (optional) =================
// The game itself stays peer-to-peer. A tiny server (server.js) only keeps the list of OPEN rooms so strangers can find each other.
// 1) host server.js somewhere (Render / Railway / Glitch...)  2) paste its https address below.  Empty = matchmaking is hidden.
const MM_URL='';
let mmPub=false,mmTm=0,mmQ=null,mmTo=0,curCode='';
function mmPost(){if(!MM_URL||!isHost||!lobOn||!peer||!curCode||!mmPub)return;
 fetch(MM_URL+'/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:curCode,mode:gmode,n:lobP.length||1,cap:1+roomCap(),name:myName})}).catch(()=>{})}
function mmStart(){mmPub=true;clearInterval(mmTm);mmPost();mmTm=setInterval(mmPost,8000);lobRender()}
function mmStop(){clearInterval(mmTm);const was=mmPub;mmPub=false;if(MM_URL&&curCode&&was)fetch(MM_URL+'/rooms/'+curCode,{method:'DELETE'}).catch(()=>{})}
function lobPub(){if(mmPub)mmStop();else mmStart();lobRender()}
async function mmQuick(){
 const go=async()=>{
  if(gmode=='classic'){gmode='ffa';brUi()}
  $('mmst').textContent='🔎 Searching for a match...';
  let list=[];try{const r=await fetch(MM_URL+'/rooms?mode='+gmode);list=(await r.json()).rooms||[]}catch(e){}
  mmQ={list,i:0};mmNext()};
 if(!MM_URL){$('mmst').textContent='No matchmaking server (MM_URL)';return}
 if(!myName){pendNext=go;show('s11')}else go()}
function mmNext(){
 if(!mmQ)return;clearTimeout(mmTo);
 if(mmQ.i<mmQ.list.length){const r=mmQ.list[mmQ.i++];$('mmst').textContent='🔌 Connecting to '+esc(r.name||'room')+'...';$('ci').value=r.code;leaveRoom();joinRoom();
  mmTo=setTimeout(()=>{if(mmQ&&!(hostConn&&hostConn.open))mmNext()},9000)}
 else{mmQ=null;$('mmst').textContent='';leaveRoom();if(gmode=='br')brSq=Math.max(brSq,4);brLobbyOpen();lobOpenRoom();mmStart()} // nobody found -> you host a public room and others find you
}
if(MM_URL)$('mmb').classList.remove('h');


// ================= Third-person view (📷 button, or V on keyboard) =================
// The camera floats behind your shoulder, your own character is visible and holds the weapon you are using (with its skin).
// Bullets and grenades still start at your head and fly to the crosshair. Sniper scope and the plane use first person.
let tpv=false,tpM=null,tpK='',tpG=null,tpGK='';const tpRc=new T.Raycaster();
try{tpv=localStorage.getItem('csf_tp')=='1'}catch(e){}
const TP=()=>(tpv||me.chute)&&running&&!scoped&&!dth&&!me.pl&&ph!=1;
const eye=()=>TP()?new T.Vector3(me.x,camH+(me.y||0),me.z):cam.position;
function toggleTP(){tpv=!tpv;try{localStorage.setItem('csf_tp',tpv?'1':'0')}catch(e){}$('tp').classList.toggle('on',tpv);if(typeof toast=='function')toast(tpv?'📷 Third person':'👁 First person')}
function tpCam(){
 if(me.chute){const cp=Math.cos(pitch),o=new T.Vector3(me.x,(me.y||0)+2.8,me.z),d=new T.Vector3(Math.sin(yaw)*cp,-Math.sin(pitch),Math.cos(yaw)*cp).normalize();
  cam.position.copy(o).addScaledVector(d,8.5);if(cam.position.y<.5)cam.position.y=.5;cam.rotation.set(pitch,yaw,0);return}
 const hy=camH+(me.y||0),cp=Math.cos(pitch),spn=Math.sin(pitch);
 const o=new T.Vector3(me.x+Math.cos(yaw)*.55,hy+.25,me.z-Math.sin(yaw)*.55),d=new T.Vector3(Math.sin(yaw)*cp,-spn,Math.cos(yaw)*cp).normalize();
 let L=3.4;tpRc.set(o,d);tpRc.far=L+.3;const h=tpRc.intersectObjects(WN(me.x-5,me.z-5,me.x+5,me.z+5))[0];if(h)L=Math.max(.5,h.distance-.3);
 cam.position.copy(o).addScaledVector(d,L);if(cam.position.y<.3)cam.position.y=.3;cam.rotation.set(pitch,yaw,0)}
function tpAim(){ // bullets leave the head and go to the point under the crosshair
 const o=rc.ray.origin.clone(),d=rc.ray.direction.clone();tpRc.set(o,d);tpRc.far=80;const h=tpRc.intersectObjects(WN(me.x-82,me.z-82,me.x+82,me.z+82))[0],L=h?h.distance:60,he=new T.Vector3(me.x,camH+(me.y||0),me.z);
 rc.set(he,o.addScaledVector(d,L).sub(he).normalize())}
function tpUpdate(dt){
 if(!running||!bg)return;
 if(!tpM||tpM.parent!==bg||tpK!=myTeam+':'+myHero){if(tpM&&tpM.parent)tpM.parent.remove(tpM);tpM=soldier(myTeam,Math.min(myHero|0,HERO[myTeam].length-1),{});tpK=myTeam+':'+myHero;tpG=null;tpGK=''}
 const on=TP()&&!me.vh&&!me.ps;tpM.visible=on;if(!on)return;
 setPack(tpM,me.bag||0);const lo=lowP();tpM.position.set(me.x,me.y||0,me.z);tpM.rotation.y=yaw+Math.PI;tpM.scale.set(1,lo?.4:1,lo?1.5:1);walkAnim(tpM,me.x,me.z,dt);
 const W=wp(),fly=BR&&!FFA&&(me.pl||me.chute||inAir()),k=fly?'chute':W.id+':'+(INV.eq[W.id]||'');
 if(k!==tpGK){tpGK=k;if(tpG)tpM.remove(tpG);tpG=fly?null:GP[W.id]?lobGun(W.id,INV.eq[W.id]||''):null;if(tpG){tpG.position.set(-.28,1.1,.45);tpG.rotation.y=Math.PI;tpM.add(tpG)}}}
$('tp').classList.toggle('on',tpv);


// ================= LOADING SCREEN + OPENING VOICE (MLBB style) =================
// The game menu stays hidden behind a loading screen. The loading bar at the bottom fills while the voice
// "Now open!! Ano jay?!!! Hahaha!!! Arayyyy kooooo!!!!!" plays, and the app opens ONLY after the voice has finished.
// Put your own recording named  open-voice.mp3  next to index.html to use it instead of the phone's text-to-speech.
// Browsers need one tap before any sound, so if it is blocked the screen shows "TAP TO START".
// Sound OFF in Settings = no voice, the bar just fills quickly.
const OPEN_LINES=[['Now open!',1.15,1.25],['Ano jay?!',1.4,1.35],['Hahaha! Hahaha!',1.5,1.5],['Arayyyy kooooo!!!',1.7,1.0]]; // [text, pitch, rate]
const LDTIPS=['Tip: Hold the fire button to auto-scope with the sniper','Tip: Slide 🛷 to dodge bullets','Tip: Find weapons on the ground in Battle Royale','Tip: Add friends with a 4-digit room code','Tip: Customize your buttons in Settings → Edit Controls'];
let ovDone=false,ovBusy=false,ovBlocked=false,ldP=0,ldS=0,ldDur=5500,ldGone=false,ldT0=performance.now();
const ovDuck=on=>{if(!AU.ctx||!AU.mg)return;if(on)AU.mg.gain.value=AU.mus?AU.vm*.1:0;else applyVol()};
function ovStarted(d){ldS=performance.now();if(d)ldDur=d;ovBlocked=false}
function ovFinish(ok){ovBusy=false;ovDuck(false);if(ok)ovDone=true;else ovBlocked=true}
function ovSpeak(){
 const S=window.speechSynthesis;if(!S||!window.SpeechSynthesisUtterance)return ovFinish(true);
 const vs=S.getVoices(),v=vs.find(x=>/^(fil|tl)/i.test(x.lang))||vs.find(x=>/^en/i.test(x.lang))||null;
 let blocked=false,n=0,st=0;S.cancel();
 OPEN_LINES.forEach(([t,p,r])=>{const u=new SpeechSynthesisUtterance(t);if(v){u.voice=v;u.lang=v.lang}else u.lang='fil-PH';
  u.pitch=p;u.rate=r;u.volume=Math.min(1,AU.vs);
  u.onstart=()=>{if(!st){st=1;ovStarted(5500);ovDuck(true)}};
  u.onerror=e=>{if(e.error=='not-allowed')blocked=true;if(++n==OPEN_LINES.length)ovFinish(!blocked)};
  u.onend=()=>{if(++n==OPEN_LINES.length)ovFinish(!blocked)};
  S.speak(u)});
 setTimeout(()=>{if(!st&&ovBusy&&!blocked)ovFinish(true)},4000)} // voice never started -> do not get stuck
function openVoice(){
 if(ovDone||ovBusy||document.hidden)return;
 if(!AU.sfx){ovDone=true;return}
 ovBusy=true;const a=new Audio('open-voice.mp3');a.volume=Math.min(1,AU.vs);
 a.onloadedmetadata=()=>{if(isFinite(a.duration))ldDur=a.duration*1000};
 a.onended=()=>ovFinish(true);
 a.play().then(()=>{ovStarted(isFinite(a.duration)?a.duration*1000:6000);ovDuck(true)}).catch(e=>{
  if(e&&e.name=='NotAllowedError')ovFinish(false);else ovSpeak()})}
// zing sounds timed with the title flashes; browsers may hold sound until the first tap
{let done=false;const zing=()=>{if(done||ldGone)return;try{const A=new(window.AudioContext||window.webkitAudioContext)();if(A.state!='running'){A.resume().catch(()=>{});if(A.state!='running'){A.close();return}}done=true;
  [0,.35,.7].forEach((d,i)=>{const o=A.createOscillator(),g=A.createGain(),t=A.currentTime+d;o.type='sawtooth';o.frequency.setValueAtTime(500+i*200,t);o.frequency.exponentialRampToValueAtTime(3200+i*500,t+.18);g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+(i==2?.9:.3));o.connect(g).connect(A.destination);o.start(t);o.stop(t+1)})}catch(e){}};
 setTimeout(zing,900);addEventListener('pointerdown',zing)}
function ldClose(){if(ldGone)return;ldGone=true;const L=$('ld');L.classList.add('out');setTimeout(()=>L.remove(),600)}
function ldTick(){
 if(ldGone)return;const now_=performance.now();let tg;
 if(ovDone)tg=100;
 else if(ldS)tg=Math.min(92,8+(now_-ldS)/ldDur*84);
 else tg=Math.min(ovBlocked?20:35,(now_-ldT0)/60);
 if(now_-ldT0>30000&&!ovBusy)ovDone=true; // safety: never stay stuck on the loading screen
 ldP+=(tg-ldP)*(ovDone?.25:.08);if(ldP>99.5)ldP=100;
 $('ldb').style.width=ldP+'%';$('ldp').textContent=Math.floor(ldP)+'%';
 $('ldh').classList.toggle('h',!(ovBlocked&&!ovDone));
 $('ldt').textContent=ovDone?'Ready!':ovBlocked?'Waiting for you...':'Loading resources...';
 if(ldP>=100)setTimeout(ldClose,350);else setTimeout(ldTick,40)}
{const t=$('ldx');if(t)t.textContent=LDTIPS[Math.floor(Math.random()*LDTIPS.length)];ldTick();
 addEventListener('load',()=>setTimeout(openVoice,250));
 ['pointerdown','touchstart','keydown'].forEach(ev=>addEventListener(ev,()=>{if(!ovDone&&!ovBusy)openVoice()},{passive:true}))}


// ---------- LOADING SCREEN: electric lights (lightning bolts + sparks around the title) ----------
(function(){try{
 const cv=document.getElementById('ldfx');if(!cv)return;const c=cv.getContext('2d');let W=0,H=0,bolts=[],sparks=[],nextB=200,last=performance.now();
 const fit=()=>{const d=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*d;cv.height=H*d;c.setTransform(d,0,0,d,0,0)};fit();addEventListener('resize',fit);
 function jag(x1,y1,x2,y2,off,out){if(off<2.5){out.push([x2,y2]);return}const mx=(x1+x2)/2+(Math.random()-.5)*off,my=(y1+y2)/2+(Math.random()-.5)*off;jag(x1,y1,mx,my,off/2,out);jag(mx,my,x2,y2,off/2,out)}
 function mk(x1,y1,x2,y2,life,w){const p=[[x1,y1]];jag(x1,y1,x2,y2,Math.hypot(x2-x1,y2-y1)*.35,p);const br=[];
  for(let i=3;i<p.length-2;i+=4+Math.floor(Math.random()*4)){if(Math.random()<.7){const a=Math.atan2(p[i+1][1]-p[i][1],p[i+1][0]-p[i][0])+(Math.random()-.5)*1.6,l=30+Math.random()*90,q=[p[i]];jag(p[i][0],p[i][1],p[i][0]+Math.cos(a)*l,p[i][1]+Math.sin(a)*l,l*.4,q);br.push(q)}}
  return{p,br,t:0,life,w}}
 function spawn(){const cx=W/2,cy=H*.4,top=Math.random()<.6;
  if(top){const x=Math.random()*W;bolts.push(mk(x,-10,cx+(Math.random()-.5)*W*.55,cy+(Math.random()-.5)*H*.18,.22+Math.random()*.2,2.5+Math.random()*2))}
  else{const l=Math.random()<.5,y=cy+(Math.random()-.5)*H*.22;bolts.push(mk(l?-10:W+10,y+(Math.random()-.5)*H*.3,cx+(l?-1:1)*W*(.12+Math.random()*.16),y,.18+Math.random()*.18,2+Math.random()*1.5))}
  if(Math.random()<.4)spawn();
  for(let i=0;i<14;i++){const a=Math.random()*6.283,v=60+Math.random()*220;sparks.push({x:cx+(Math.random()-.5)*W*.5,y:cy+(Math.random()-.5)*H*.15,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:0,life:.25+Math.random()*.4})}}
 function stroke(p,w,a){c.beginPath();c.moveTo(p[0][0],p[0][1]);for(let i=1;i<p.length;i++)c.lineTo(p[i][0],p[i][1]);c.lineWidth=w;c.strokeStyle='rgba(255,230,60,'+a*.55+')';c.shadowColor='#fd0';c.shadowBlur=22;c.stroke();c.lineWidth=Math.max(1,w*.4);c.strokeStyle='rgba(255,255,235,'+a+')';c.shadowBlur=8;c.stroke()}
 function frame(t){if(!document.getElementById('ldfx'))return;const dt=Math.min(.05,(t-last)/1000);last=t;c.clearRect(0,0,W,H);
  nextB-=dt*1000;if(nextB<=0){spawn();nextB=350+Math.random()*900}
  c.lineJoin='round';c.lineCap='round';
  bolts=bolts.filter(b=>(b.t+=dt)<b.life);
  for(const b of bolts){const f=1-b.t/b.life,a=Math.random()<.35?.35*f:f;if(Math.random()<.2){c.fillStyle='rgba(255,240,120,'+.12*f+')';c.fillRect(0,0,W,H)}stroke(b.p,b.w,a);for(const q of b.br)stroke(q,b.w*.5,a*.8)}
  sparks=sparks.filter(s=>(s.t+=dt)<s.life);c.shadowBlur=10;c.shadowColor='#fd0';
  for(const s of sparks){s.x+=s.vx*dt;s.y+=s.vy*dt;s.vy+=200*dt;c.fillStyle='rgba(255,235,120,'+(1-s.t/s.life)+')';c.fillRect(s.x,s.y,2.2,2.2)}
  c.shadowBlur=0;requestAnimationFrame(frame)}
 requestAnimationFrame(frame)}catch(e){}})();
