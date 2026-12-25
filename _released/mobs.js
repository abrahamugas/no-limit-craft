// Creatures, movement, projectiles, particles.
const box=new TH.BoxGeometry(1,1,1),soft=(()=>{const g=new TH.SphereGeometry(.5,18,14),p=g.attributes.position;for(let i=0;i<p.count;i++){const v=[p.getX(i),p.getY(i),p.getZ(i)].map(a=>Math.sign(a)*Math.pow(Math.abs(a)*2,.55)/2);p.setXYZ(i,...v)}g.computeVertexNormals();return g})();
const lm={};const lam=c=>lm[c]||(lm[c]=new TH.MeshLambertMaterial({color:new TH.Color(c).convertSRGBToLinear()}));
const parts=new Set();
function bit(g,c,w,h,d,x,y,z){const m=new TH.Mesh(gfx?soft:box,lam(c));m.scale.set(w,h,d);m.position.set(x,y,z);m.castShadow=true;g.add(m);parts.add(m);return m}
function drop(g){scene.remove(g);g.traverse(o=>parts.delete(o))}
function model(k){const t=MK[k],g=new TH.Group(),legs=[],c=t.c,a=t.c2,eye=(y,z,s=.1,e=.13)=>{for(const x of[-e,e]){bit(g,'#fff',s*1.3,s*1.5,.05,x,y,z);bit(g,'#1c102a',s*.7,s*.9,.05,x,y-.01,z+.03)}};
  const leg=(x,z,h,w,col,y=h)=>{const p=new TH.Group();p.position.set(x,y,z);bit(p,col,w,h,w,0,-h/2,0);g.add(p);legs.push(p)};
  if(t.look==='biped'){leg(-.15,0,.6,.22,a);leg(.15,0,.6,.22,a);bit(g,c,.62,.6,.36,0,.88,0);bit(g,a,.64,.14,.38,0,.74,0);bit(g,c,.5,.44,.46,0,1.42,0);eye(1.46,.24);bit(g,a,.24,.06,.05,0,1.28,.24);leg(-.42,0,.6,.18,c,1.15);leg(.42,0,.6,.18,c,1.15);
    if(k==='zombie'){bit(g,a,.6,.1,.56,0,1.68,0);bit(g,a,.2,.2,.2,0,1.8,0)}if(k==='robot'){bit(g,a,.05,.3,.05,0,1.8,0);bit(g,'#ffe98a',.14,.14,.14,0,1.98,0)}if(k==='gloomcap'){bit(g,a,1,.3,1,0,1.75,0);bit(g,a,.6,.2,.6,0,1.95,0);bit(g,'#fff',.2,.1,.2,.3,1.9,.25);bit(g,'#fff',.2,.1,.2,-.3,1.9,-.1)}if(k==='frostimp')for(const x of[-.35,.35])bit(g,c,.35,.14,.08,x,1.5,0);if(k==='ogre'){bit(g,c,.8,.5,.6,0,.85,.12);for(const x of[-.12,.12])bit(g,'#fff4e6',.07,.16,.07,x,1.34,.27)}if(k==='stoneling'){bit(g,a,.5,.4,.12,0,1.12,.26);bit(g,a,.3,.2,.3,0,1.72,0)}if(k==='golem')bit(g,a,.7,.3,.5,0,1.2,-.1);if(k==='skeleton')bit(g,'#7a4a2c',.1,.6,.1,.42,.9,.3)}
  if(t.look==='quad'){for(const x of[-.2,.2])for(const z of[-.3,.3])leg(x,z,.4,.16,a);bit(g,c,.62,.55,1,0,.66,0);bit(g,c,.42,.42,.4,0,1,.6);eye(1.05,.81,.08,.11);bit(g,a,.24,.14,.12,0,.88,.84);bit(g,c,.1,.2,.08,-.16,1.28,.56);bit(g,c,.1,.2,.08,.16,1.28,.56);bit(g,a,.1,.1,.35,0,.8,-.62);
    if(k==='cow'){bit(g,a,.3,.3,.4,.2,.75,.1);bit(g,a,.25,.2,.3,-.22,.6,-.25)}if(k==='sheep')bit(g,c,.8,.7,1.05,0,.75,-.05);if(k==='horse')bit(g,a,.1,.5,.5,0,1.2,.35)}
  if(k==='bear'){bit(g,a,.64,.12,.3,0,.7,.15);bit(g,a,.64,.12,.3,0,.7,-.3)}if(k==='goat')for(const x of[-.2,.2]){bit(g,a,.1,.35,.1,x,1.35,.5);bit(g,a,.1,.1,.3,x,1.5,.36)}if(k==='boar')for(const x of[-.15,.15])bit(g,a,.07,.2,.07,x,.92,.9);if(k==='rabbit')for(const x of[-.12,.12])bit(g,c,.12,.5,.08,x,1.42,.55);if(k==='deer')for(const x of[-.18,.18]){bit(g,a,.06,.5,.06,x,1.45,.55);bit(g,a,.3,.06,.06,x*1.7,1.55,.55)}if(k==='turtle'){bit(g,a,.95,.55,1.05,0,.8,-.1);bit(g,'#ff8a75',.2,.2,.2,.1,1.1,-.1)}if(k==='thornback')for(let i=0;i<4;i++)bit(g,a,.12,.35,.12,i%2?.12:-.12,1.05,.3-i*.22);if(k==='cinderpup')for(let i=0;i<3;i++)bit(g,i%2?'#ffd83d':a,.2,.25,.2,0,1.02,.2-i*.28);if(k==='panda'){bit(g,a,.65,.57,.3,0,.67,.25)}
  if(t.look==='bug'){for(const x of[-.35,.35])for(const z of[-.25,0,.25])leg(x,z,.35,.09,c);bit(g,c,.6,.34,.6,0,.45,-.1);bit(g,c,.4,.3,.3,0,.45,.32);eye(.56,.48,.09);bit(g,a,.3,.05,.3,0,.63,-.1);if(k==='snapper'){for(const x of[-.45,.45])bit(g,a,.22,.2,.35,x,.45,.5);for(let i=0;i<3;i++)bit(g,i>1?a:c,.18,.25,.18,0,.65+i*.22,-.45+(i>1?.12:0))}if(k==='crab'){bit(g,c,.25,.2,.3,-.5,.5,.45);bit(g,c,.25,.2,.3,.5,.5,.45)}}
  if(t.look==='blob'){bit(g,c,1,.8,1,0,.42,0);bit(g,shade2(c),.7,.3,.7,0,.9,0);eye(.55,.51,.13,.2);bit(g,a,.3,.07,.05,0,.3,.51)}
  if(t.look==='float'){bit(g,c,.7,.8,.6,0,1,0);bit(g,c,.5,.3,.4,0,.5,-.1);bit(g,c,.25,.25,.2,0,.28,-.2);eye(1.08,.31,.12,.15);bit(g,a,.16,.16,.05,0,.85,.31);if(k==='lanternjaw'){bit(g,c,.06,.4,.06,0,1.55,.1);bit(g,a,.18,.18,.18,0,1.75,.25);bit(g,'#fff',.5,.08,.05,0,.75,.31)}if(k==='jelly')for(const x of[-.2,0,.2])bit(g,a,.07,.6,.07,x,.2,0)}
  if(t.look==='bird'){leg(-.12,0,.3,.08,a);leg(.12,0,.3,.08,a);bit(g,c,.55,.5,.7,0,.55,0);bit(g,c,.36,.36,.34,0,.98,.3);eye(1.03,.48,.08,.1);bit(g,a,.16,.1,.2,0,.92,.54);bit(g,'#d8383f',.08,.16,.2,0,1.22,.28)}
  if(t.look==='fly'){bit(g,c,.5,.45,.9,0,.8,0);bit(g,c,.4,.38,.4,0,1,.6);eye(1.08,.81,.09,.11);bit(g,a,.52,.15,.2,0,.8,.1);bit(g,a,.52,.15,.2,0,.8,-.25);bit(g,c,.16,.16,.7,0,.75,-.7);for(const x of[-1,1]){const p=new TH.Group();p.position.set(x*.25,1,0);p.userData.w=x;bit(p,k==='bee'?'#e6fbff':a,.9,.06,.5,x*.45,0,0);g.add(p);legs.push(p)}}
  if(t.look==='tickler'){leg(-.16,0,.6,.2,'#ffd83d');leg(.16,0,.6,.2,'#8d4fd1');bit(g,c,.75,.7,.45,0,.95,0);bit(g,a,.8,.12,.5,0,.95,0);bit(g,'#fff4e6',.6,.5,.5,0,1.55,0);eye(1.62,.27,.13,.15);bit(g,'#d8383f',.4,.1,.05,0,1.4,.27);bit(g,a,.7,.1,.6,0,1.84,0);bit(g,c,.3,.35,.3,-.18,2.02,0);bit(g,'#ffd83d',.3,.3,.3,.2,2,0);
    for(const x of[-.5,.5])for(const y of[1.2,.95]){const p=new TH.Group();p.position.set(x,y,0);bit(p,c,.14,.14,.7,0,0,.35);bit(p,'#fff',.1,.3,.25,0,.05,.8);p.userData.arm=1;g.add(p);legs.push(p)}}
  g.userData.legs=legs;g.scale.setScalar(t.s);scene.add(g);return g}
const shade2=h=>'#'+[1,3,5].map(i=>Math.min(255,parseInt(h.slice(i,i+2),16)+30).toString(16).padStart(2,'0')).join('');
function person(col,s){const g=new TH.Group(),legs=[];const leg=(x,y,c)=>{const p=new TH.Group();p.position.set(x,y,0);bit(p,c,.2,.65,.22,0,-.32,0);g.add(p);legs.push(p)};leg(-.13,.7,'#3a3460');leg(.13,.7,'#3a3460');bit(g,col,.55,.62,.32,0,1,0);bit(g,'#e8b48c',.42,.42,.42,0,1.52,0);bit(g,'#ff7a66',.46,.16,.46,0,1.74,0);bit(g,'#ff7a66',.2,.08,.2,0,1.8,-.25);leg(-.37,1.28,col);leg(.37,1.28,col);for(const x of[-.1,.1])bit(g,'#1c102a',.07,.1,.04,x,1.55,.22);g.userData.legs=legs;if(s){const a=s.c2||'#ffffff';for(let i=0;i<2;i++){legs[i].children[0].material=lam(col);bit(legs[i],a,.24,.2,.28,0,-.56,.02)}for(let i=2;i<4;i++)bit(legs[i],a,.24,.2,.26,0,-.52,0);bit(g,col,.46,.46,.46,0,1.53,0);bit(g,col,.48,.18,.48,0,1.74,0);bit(g,s.vis||'#fff',.36,.1,.05,0,1.55,.24);bit(g,a,.57,.08,.34,0,.76,0);bit(g,a,.1,.5,.34,.16,1.02,0);
  if(s.trim==='fins')for(const x of[-.27,.27])bit(g,a,.05,.2,.4,x,1.72,-.08);if(s.trim==='pads')for(const x of[-.4,.4])bit(g,a,.3,.16,.36,x,1.32,0);if(s.trim==='crest')bit(g,a,.08,.26,.5,0,1.92,-.02);if(s.trim==='scarf'){bit(g,a,.5,.12,.42,0,1.32,0);bit(g,a,.16,.6,.06,.14,1.05,-.22)}if(s.trim==='wings')for(const x of[-1,1]){bit(g,a,.6,.12,.05,x*.5,1.3,-.24);bit(g,a,.4,.12,.05,x*.42,1.15,-.24);bit(g,a,.22,.12,.05,x*.34,1,-.24)}}scene.add(g);return g}
function label(txt){const c=mkc(256,64),x=c.getContext('2d');x.font='800 30px Nunito,sans-serif';x.textAlign='center';x.lineWidth=7;x.strokeStyle='#1c102a';x.strokeText(txt,128,42);x.fillStyle='#fff';x.fillText(txt,128,42);const t=new TH.CanvasTexture(c),s=new TH.Sprite(new TH.SpriteMaterial({map:t,depthTest:false,transparent:true}));s.scale.set(2,.5,1);return s}

/* movement shared by the player and creatures */
function hits(p,w,h){for(let x=Math.floor(p.x-w);x<=Math.floor(p.x+w);x++)for(let y=Math.floor(p.y);y<=Math.floor(p.y+h);y++)for(let z=Math.floor(p.z-w);z<=Math.floor(p.z+w);z++)if(solid(x,y,z))return true;return false}
function slide(o,dt,w,h){const p=o.p,v=o.v;o.wall=false;const n=Math.max(1,Math.ceil(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))*dt/.4));o.ground=false;
  for(let i=0;i<n;i++)for(const a of['x','z','y']){const d=v[a]*dt/n;if(!d)continue;p[a]+=d;if(hits(p,w,h)){p[a]-=d;if(a==='y'){if(d<0)o.ground=true;v.y=0}else{o.wall=true;v[a]=0}}}}
const at=(p,dy=0)=>getB(Math.floor(p.x),Math.floor(p.y+dy),Math.floor(p.z));
const touching=p=>{const s=new Set();for(const d of[-.08,.1,.9])(BL[at(p,d)]?.fx||[]).forEach(f=>s.add(f));return s};

/* particles + floating words */
const PN=260,pm=new TH.InstancedMesh(box,new TH.MeshBasicMaterial(),PN),pt=[];let pi=0;pm.frustumCulled=false;scene.add(pm);const M4=new TH.Matrix4(),colr=new TH.Color();for(let i=0;i<PN;i++){pt.push({l:0,p:new TH.Vector3(),v:new TH.Vector3()});pm.setMatrixAt(i,M4.makeScale(0,0,0));pm.setColorAt(i,colr.set('#fff'))}
function burst(p,cols,n=14,s=4){for(let i=0;i<n;i++){const q=pt[pi];q.l=rnd(.4,.9);q.p.set(p.x+rnd(-.3,.3),p.y+rnd(0,.8),p.z+rnd(-.3,.3));q.v.set(rnd(-s,s),rnd(1,s*1.4),rnd(-s,s));pm.setColorAt(pi,colr.set(pick(cols)));pi=(pi+1)%PN}pm.instanceColor.needsUpdate=true}
const CONF=['#ff5f7a','#ffd83d','#74e3c5','#3f8cff','#b46bff'],words=[];
function word(p,t){if(words.length>24)return;const s=label(t);s.position.set(p.x+rnd(-.4,.4),p.y+2,p.z+rnd(-.4,.4));scene.add(s);words.push({s,l:1})}
function particles(dt){let any=false;for(let i=0;i<PN;i++){const q=pt[i];if(q.l<=0)continue;any=true;q.l-=dt;q.v.y-=12*dt;q.p.addScaledVector(q.v,dt);const s=q.l>0?.12:0;M4.makeScale(s,s,s).setPosition(q.p);pm.setMatrixAt(i,M4)}if(any)pm.instanceMatrix.needsUpdate=true;
  for(let i=words.length;i--;){const w=words[i];w.l-=dt;w.s.position.y+=dt;w.s.material.opacity=Math.max(0,w.l*2);if(w.l<=0){scene.remove(w.s);w.s.material.map.dispose();w.s.material.dispose();words.splice(i,1)}}}

/* creatures */
let mobs=[],mid=1;
function spawn(k,x,y,z,o={}){if(mobs.length>=70||!MK[k])return null;const t=MK[k],m={id:o.id||mid++,k,t,p:new TH.Vector3(x,y,z),v:new TH.Vector3(),yaw:rnd(0,6),hp:o.hp||t.hp,s:o.s||1,g:model(k),cd:0,wt:0,st:{},order:null,walk:0};m.g.position.copy(m.p);mobs.push(m);return m}
function removeMob(m,pop){if(pop)burst(m.p,CONF,18);drop(m.g);mobs=mobs.filter(o=>o!==m)}
function clearMobs(){for(const m of[...mobs])removeMob(m)}
function affect(m,fx,dir){const s=m.st;if(fx==='tickle'){if(!(s.tickle>0))word(m.p,pick(['ha ha!','hee hee!','stop it!','hoo hoo!']));s.tickle=1.2}
  if(fx==='launch'){m.v.y=15;if(dir){m.v.x+=dir.x*7;m.v.z+=dir.z*7}word(m.p,'wheee!')}if(fx==='fan')m.v.y=Math.max(m.v.y,6);if(fx==='bounce')m.v.y=9;if(fx==='spin')s.spin=2;if(fx==='freeze'){if(!(s.freeze>0))word(m.p,'brrr!');s.freeze=3}
  if(fx==='shrink')m.s=Math.max(.35,m.s*.7);if(fx==='grow')m.s=Math.min(4,m.s*1.35);if(fx==='dance')s.dance=2;if(fx==='fire'){s.fire=2.5;word(m.p,'hot hot!')}if(fx==='pie'){s.pie=1.5;word(m.p,'splat!')}}
function hurtMob(m,d,fx,dir,by){if(!m)return;if(m.k==='tickler'&&G.set.tickSafe){if(fx!=='tickle'&&d>0)word(m.p,'can\u2019t hurt me!')}else{m.hp-=d;if(d>0)m.st.hit=.2}
  if(dir&&d>0){m.v.x+=dir.x*5;m.v.z+=dir.z*5;m.v.y=Math.max(m.v.y,4)}if(fx&&fx!=='boom')affect(m,fx,dir);if(m.t.hos&&by&&!m.order)m.mad=8;if(m.hp<=0)removeMob(m,true)}
const near=(p,list,f)=>{let b=null,bd=1e9;for(const o of list){if(f&&!f(o))continue;const d=o.p.distanceTo(p);if(d<bd){bd=d;b=o}}return b};
function boom(p,r,dmg){burst(p,CONF,40,8);tone(90,.35,'sawtooth',40);const d=P.p.distanceTo(p);if(d<r+1){const k=P.p.clone().sub(p).normalize();P.v.add(k.multiplyScalar(9));P.v.y=9;hurtMe(dmg*.4,'a confetti bomb')}
  if(NET.client)return;for(const m of[...mobs])if(m.p.distanceTo(p)<r){hurtMob(m,dmg,'launch',m.p.clone().sub(p).normalize())}}
const angry=m=>m.t.hos&&(m.mad>0||m.t.hos!==3&&(G.night()||m.k==='slime'));
function stepMob(m,dt){const s=m.st,t=m.t,fly=t.look==='fly'||t.look==='float';for(const k in s)if(s[k]>0)s[k]-=dt;m.cd-=dt;m.wt-=dt;if(m.mad>0)m.mad-=dt;let goal=null,sp=t.sp*(m.fast||1),stop=.6;
  const players=G.everyone(),o=m.order;
  if(o){const who=o.who==='me'?players.find(p=>p.id===o.by)||players[0]:null;
    if(o.do==='come'||o.do==='follow'){goal=who?.p;stop=2;sp*=1.6;if(o.do==='come'&&goal&&m.p.distanceTo(goal)<2.6)m.order=null}
    if(o.do==='away'){const w=who?.p||P.p;goal=m.p.clone().multiplyScalar(2).sub(w);sp*=1.7;if(m.p.distanceTo(w)>26)m.order=null}
    if(o.do==='stay')sp=0;if(o.do==='dance')s.dance=.5;if(o.do==='fight'){const e=near(m.p,mobs,q=>q!==m&&(o.kind?q.k===o.kind:q.k!==m.k)&&q.k!=='tickler');if(e){goal=e.p;stop=1;sp*=1.5;if(m.p.distanceTo(e.p)<1.9&&m.cd<0){m.cd=.8;hurtMob(e,3,null,e.p.clone().sub(m.p).normalize())}}else m.order=null}
  }else if(m.k==='tickler'){if(!G.set.tickRoam)sp=0;else{const e=near(m.p,mobs,q=>q!==m&&q.k!=='tickler'&&!(q.st.rest>0));if(e){goal=e.p;stop=1;sp*=1.5;if(m.p.distanceTo(e.p)<2.2&&m.cd<0){m.cd=1.1;affect(e,pick(['tickle','tickle','spin','launch','dance','pie']));e.st.rest=6}}}}
  else if(angry(m)&&G.set.mobsBite){const e=near(m.p,players,p=>p.target);if(e&&m.p.distanceTo(e.p)<16){goal=e.p;stop=t.hos===2?7:.9;if(t.hos===2&&m.cd<0&&m.p.distanceTo(e.p)<13){m.cd=2;const d=e.p.clone();d.y+=1.2;const f=m.p.clone();f.y+=1.4;shoot(f,d.sub(f).normalize(),15,{dmg:3,col:'#efe6d2',mob:1})}}}
  if(!goal&&sp&&!o){if(m.wt<0){m.wt=rnd(2,6);m.gp=Math.random()<.6?m.p.clone().add(new TH.Vector3(rnd(-7,7),0,rnd(-7,7))):null}goal=m.gp;sp*=.6}
  if(s.freeze>0||s.tickle>0||s.dance>0||s.spin>0)sp=0;
  let mx=0,mz=0;if(goal&&sp){const dx=goal.x-m.p.x,dz=goal.z-m.p.z,l=Math.hypot(dx,dz);if(l>stop){mx=dx/l;mz=dz/l;const a=Math.atan2(mx,mz);m.yaw+=Math.atan2(Math.sin(a-m.yaw),Math.cos(a-m.yaw))*Math.min(1,dt*8)}else if(m.gp===goal)m.gp=null}
  const T=touching(m.p),f=Math.min(1,dt*(m.ground||fly?8:2));for(const x of T){if(['launch','bounce','fan','spin','freeze','dance'].includes(x))affect(m,x);if(x==='tickle')affect(m,'tickle');if(x==='shrink'&&!(s.sh>0)){affect(m,x);s.sh=1}if(x==='hurt'&&!(s.hb>0)){s.hb=.7;hurtMob(m,2)}if(x==='boom'){const i=ix(Math.floor(m.p.x),Math.floor(m.p.y-.08),Math.floor(m.p.z));if(BL[vox[i]]?.fx.includes('boom')){setBlocks([[i,0]]);const q=m.p.clone();NET.send({k:'boom',p:q.toArray().map(v=>+v.toFixed(1))});boom(q,5,6)}}if(x==='tele'&&!(s.tp>0)){s.tp=2;const a=rnd(8,88),b=rnd(8,88);m.p.set(a,groundY(a,b)+1,b)}if(x==='heal')m.hp=Math.min(t.hp,m.hp+dt*3)}
  if(m.hp<=0)return;if(s.fire>0){if(!(s.fb>0)){s.fb=.6;hurtMob(m,1.5);burst(m.p,['#ff6a1f','#ffd83d'],4,2)}sp*=1.6}if(m.hp<=0)return;if(T.has('goo')){sp*=.12;m.v.y*=.7}if(T.has('speed'))sp*=2.4;
  m.v.x+=(mx*sp-m.v.x)*f;m.v.z+=(mz*sp-m.v.z)*f;const wet=BL[at(m.p,.3)]?.liquid;
  if(fly){const gy=groundY(m.p.x,m.p.z)+(t.look==='fly'?2.5:.6);m.v.y+=((gy-m.p.y)*1.5-m.v.y)*Math.min(1,dt*2)}else m.v.y-=(wet?-6:24)*G.grav()*dt;if(wet&&!fly)m.v.y=clamp(m.v.y,-2,2.5);
  if((s.dance>0||m.k==='slime'&&(mx||mz))&&m.ground)m.v.y=5;const w=Math.min(.45,.32*t.s*m.s),h=Math.min(2.6,(t.look==='biped'||t.look==='tickler'?1.6:.9)*t.s*m.s);slide(m,dt,w,h);if(m.wall&&m.ground&&(mx||mz))m.v.y=8.4*Math.sqrt(G.grav());
  if(m.p.y<-6)m.p.set(m.p.x,WY-2,m.p.z);m.walk+=Math.hypot(m.v.x,m.v.z)*dt*5;m.flags=(s.tickle>0?1:0)|(s.spin>0?2:0)|(s.freeze>0?4:0)|(s.dance>0?8:0)|(s.pie>0?16:0)}
function drawMob(m,dt,t){const g=m.g,f=m.flags||0;g.position.copy(m.p);let y=m.yaw;if(f&2)y=t*14;if(f&8)y+=Math.sin(t*9)*.9;g.rotation.set(0,y,f&1?Math.sin(t*34)*.16:0);const k=m.t.s*m.s,b=m.t.look==='blob'?1+Math.sin(t*6+m.id)*.08:1;g.scale.set(k/b,k*b*(f&16?.8:1),k/b);if(m.t.look==='float')g.position.y+=Math.sin(t*2+m.id)*.15;if(f&4)g.rotation.z=0;
  g.userData.legs.forEach((l,i)=>{if(l.userData.w)l.rotation.z=Math.sin(t*(m.k==='bee'?40:11))*.6*l.userData.w;else if(l.userData.arm)l.rotation.x=Math.sin(t*10+i*2)*.5;else l.rotation.x=(f&4)?0:Math.sin(m.walk+(i%2?Math.PI:0)+(i>1&&m.t.look==='quad'?1.5:0))*Math.min(.8,Math.hypot(m.v.x,m.v.z)*.5)*(m.t.look==='biped'&&i>1?-1:1)})}

/* projectiles */
let shots=[];const ball=new TH.SphereGeometry(.16,8,6);
function shoot(p,d,sp,o){const m=new TH.Mesh(ball,new TH.MeshBasicMaterial({color:o.col}));m.position.copy(p);scene.add(m);shots.push({m,p:p.clone(),v:d.clone().multiplyScalar(sp),l:3,...o})}
function stepShots(dt){for(let i=shots.length;i--;){const s=shots[i];s.l-=dt;s.v.y-=(s.fx==='fan'?1:7)*dt;const n=Math.ceil(s.v.length()*dt/.35);let end=s.l<=0;for(let k=0;k<n&&!end;k++){s.p.addScaledVector(s.v,dt/n);
      if(s.mob){if(G.target()&&Math.hypot(s.p.x-P.p.x,s.p.z-P.p.z)<.6&&s.p.y>P.p.y&&s.p.y<P.p.y+1.9){hurtMe(s.dmg,'a Rattler');end=true}}
      else if(!s.ghost)for(const m of mobs){const r=.55*m.t.s*m.s+.25,c=m.p.y+.8*m.t.s*m.s;if(Math.hypot(s.p.x-m.p.x,s.p.z-m.p.z)<r&&Math.abs(s.p.y-c)<r+.5){if(s.fx!=='boom')G.hitMob(m,s.dmg,s.fx,s.v.clone().normalize());end=true;break}}
      if(!end&&solid(Math.floor(s.p.x),Math.floor(s.p.y),Math.floor(s.p.z)))end=true}
    s.m.position.copy(s.p);if(end){burst(s.p,[s.col,'#fff'],6,2);if(s.fx==='boom'&&!s.ghost){if(NET.client)NET.send({k:'bomb',p:s.p.toArray().map(v=>+v.toFixed(1)),d:s.dmg});else{NET.send({k:'boom',p:s.p.toArray().map(v=>+v.toFixed(1))})}boom(s.p,4.5,s.dmg)}scene.remove(s.m);s.m.material.dispose();shots.splice(i,1)}}}
