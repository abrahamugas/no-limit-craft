// Terrain, block storage, textures and chunk meshes.
const WX=96,WY=48,WZ=96,CS=16,SEA=12,TH=THREE;
let vox=new Uint8Array(WX*WY*WZ),edits=new Map(),seed=1,terrain='isles',customs=[],special=new Set();
const ix=(x,y,z)=>x+z*WX+y*WX*WZ,inW=(x,y,z)=>x>=0&&y>=0&&z>=0&&x<WX&&y<WY&&z<WZ;
const getB=(x,y,z)=>inW(x,y,z)?vox[ix(x,y,z)]:0;
const solid=(x,y,z)=>{if(x<0||z<0||x>=WX||z>=WZ)return true;if(y<0||y>=WY)return false;const b=vox[ix(x,y,z)];return b>0&&!!BL[b]&&!BL[b].soft};
const h2=(x,z,s=0)=>{let n=Math.imul(x*374761393^z*668265263^(seed+s)*1274126177,1103515245);n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
const sm=t=>t*t*(3-2*t);
function noise(x,z,s){const a=Math.floor(x),b=Math.floor(z),u=sm(x-a),v=sm(z-b);return(h2(a,b,s)*(1-u)+h2(a+1,b,s)*u)*(1-v)+(h2(a,b+1,s)*(1-u)+h2(a+1,b+1,s)*u)*v}
const fbm=(x,z,s)=>noise(x,z,s)*.6+noise(x*2.1,z*2.1,s+7)*.28+noise(x*4.3,z*4.3,s+13)*.12;
function generate(){
  vox.fill(0);const put=(x,y,z,b)=>{if(inW(x,y,z))vox[ix(x,y,z)]=b},T=terrain;
  const tops={isles:[TURF,SOIL],dunes:[SAND,SAND],frost:[SNOW,SOIL],ember:[NIGHT,NIGHT],candy:[CANDY,WHITE],flat:[TURF,SOIL],dream:[TURF,CLOUD]}[T],liq=T==='ember'?LAVA:T==='frost'?ICE:WATER;
  for(let x=0;x<WX;x++)for(let z=0;z<WZ;z++){
    if(T==='dream'){for(let l=0;l<2;l++){const n=fbm(x/17+l*50,z/17,l*31),k=n-.5+(l?0:.1*Math.max(0,1-Math.hypot(x-48,z-48)/20)*4);if(k>0){const y=13+l*14+Math.floor(k*9),d=Math.floor(k*26)+1;for(let i=0;i<=d;i++)put(x,y-i,z,i?i<3?SOIL:i%4===3?CRYSTAL:CLOUD:TURF)}}continue}
    let h;const e=Math.min(x,z,WX-1-x,WZ-1-z),edge=clamp(e/14,0,1);
    if(T==='flat')h=14;else{const n=fbm(x/26,z/26,1),amp=T==='frost'?34:T==='dunes'?14:22;h=Math.floor(3+edge*(4+n*amp+(T==='frost'?Math.max(0,n-.55)*30:0)))}h=clamp(h,2,WY-12);
    for(let y=0;y<=h;y++)put(x,y,z,y===h?(h<=SEA&&T!=='ember'&&T!=='flat'?SAND:tops[0]):y>h-3?tops[1]:h2(x+y*131,z,5)<.02?GOLD:h2(x,z+y*97,6)<.02?CRYSTAL:STONE);
    for(let y=h+1;y<=SEA;y++)put(x,y,z,liq===ICE&&y<SEA?WATER:liq);
  }
  for(let x=4;x<WX-4;x++)for(let z=4;z<WZ-4;z++){const r=h2(x,z,9);let y=topY(x,z);const g=getB(x,y,z);if(g!==tops[0])continue;
    if(r<(T==='flat'?.002:.012)&&T!=='dunes'&&T!=='ember')tree(x,y+1,z,put);
    else if(r>.997)for(let i=1;i<3+r*1000%3;i++)put(x,y+i,z,T==='candy'?RAINBOW:CRYSTAL)}
  // A starter hut with a door and a treasure chest near the middle
  const hx=54,hz=50,hy=topY(hx+2,hz+2);
  if(hy>SEA||T==='dream'||T==='flat')hut(hx,Math.max(hy,1),hz,put,PLANK);
}
function hut(X,Y,Z,put,wall){for(let x=0;x<6;x++)for(let z=0;z<6;z++){for(let y=-3;y<=0;y++)put(X+x,Y+y,Z+z,wall);for(let y=1;y<5;y++){const e=x===0||z===0||x===5||z===5;put(X+x,Y+y,Z+z,y===4?BRICK:e?((x===2||x===3)&&z===5&&y===2||z===3&&y===2?GLASS:wall):0)}}
  put(X+2,Y+1,Z,DOOR);put(X+2,Y+2,Z,DOOR);put(X+4,Y+1,Z+4,CHEST);put(X+1,Y+3,Z+4,LAMP);for(let x=0;x<6;x++)for(let y=1;y<4;y++)for(let z=-2;z<0;z++)put(X+x,Y+y,Z+z,0);for(let x=1;x<4;x++)for(let z=-2;z<0;z++)put(X+x,Y,Z+z,wall)}
function tree(x,y,z,put){const h=4+Math.floor(h2(x,z,3)*3);for(let i=0;i<h;i++)put(x,y+i,z,LOG);for(let a=-2;a<3;a++)for(let b=-2;b<3;b++)for(let c=-1;c<2;c++){const d=Math.abs(a)+Math.abs(b)+Math.abs(c)*1.4;if(d<3.2&&(a||b||c>0)&&inW(x+a,y+h+c,z+b)&&!vox[ix(x+a,y+h+c,z+b)])put(x+a,y+h+c,z+b,LEAF)}}
function topY(x,z){x=clamp(Math.floor(x),0,WX-1);z=clamp(Math.floor(z),0,WZ-1);for(let y=WY-1;y>=0;y--){const b=vox[ix(x,y,z)];if(b&&b!==LEAF&&b!==LOG)return y}return -1}
function groundY(x,z){x=clamp(Math.floor(x),0,WX-1);z=clamp(Math.floor(z),0,WZ-1);for(let y=WY-1;y>=0;y--)if(vox[ix(x,y,z)])return y+1;return -1}

/* ---- textures: one atlas in pixel style, one painted ---- */
const mkc=(w,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const shade=(hex,k)=>{const n=parseInt(hex.slice(1),16),f=v=>clamp(Math.round(k<0?v*(1+k):v+(255-v)*k),0,255);return`rgb(${f(n>>16)},${f(n>>8&255)},${f(n&255)})`};
const atlas=[mkc(256),mkc(1024)],atex=atlas.map((c,i)=>{const t=new TH.CanvasTexture(c);t.magFilter=i?TH.LinearFilter:TH.NearestFilter;t.minFilter=i?TH.LinearFilter:TH.NearestFilter;t.generateMipmaps=false;t.encoding=TH.sRGBEncoding;return t});
function tile(c,px,b,face){
  const col=face===1&&b.top?b.top:b.c,s=px/16,R=(x,y,w,h,f)=>{c.fillStyle=f;c.fillRect(x*s,y*s,w*s,h*s)};c.save();c.beginPath();c.rect(0,0,px,px);c.clip();c.clearRect(0,0,px,px);const story=px>16,p=face===1&&b.pat==='turf'?'speck':b.pat;
  if(b.cut){for(let i=1;i<16;i+=4)R(i,0,2,16,b.c);R(0,0,16,2,shade(b.c,-.3));R(0,14,16,2,shade(b.c,-.3));c.restore();return}
  if(story){const g=c.createLinearGradient(0,0,px*.4,px);g.addColorStop(0,shade(col,.12));g.addColorStop(1,shade(col,-.1));c.fillStyle=g;c.fillRect(0,0,px,px);if(p!=='plain')for(let i=0;i<26;i++){c.globalAlpha=.16;c.fillStyle=shade(col,i%2?.35:-.35);c.beginPath();c.ellipse(rnd(0,px),rnd(0,px),rnd(3,11),rnd(2,6),rnd(0,3),0,7);c.fill()}c.globalAlpha=1}
  else for(let x=0;x<16;x++)for(let y=0;y<16;y++)R(x,y,1,1,shade(col,(p==='plain'?.05:.13)*(Math.random()*2-1)));
  const D=shade(col,-.32),L=shade(col,.4);
  if(p==='turf'){for(let x=0;x<16;x++)R(x,0,1,3+Math.random()*4|0,shade(b.tint,(Math.random()-.5)*.25))}
  if(p==='crack')for(let i=0;i<4;i++){let x=Math.random()*13|0,y=Math.random()*13|0;R(x,y,3,1,D);R(x+2,y+1,1,2,D)}
  if(p==='leaf')for(let i=0;i<22;i++)R(Math.random()*15|0,Math.random()*15|0,2,1,i%2?D:L);
  if(p==='plank')for(let y=3;y<16;y+=4){R(0,y,16,1,D);R(y*3%14,y-3,1,3,D)}
  if(p==='brick')for(let y=3;y<16;y+=4){R(0,y,16,1,L);for(let x=y%8===3?3:11;x<16;x+=16)R(x,y-3,1,3,L);R(y%8===3?11:3,y-3,1,3,L)}
  if(p==='log')if(face===1){c.lineWidth=s;c.strokeStyle=shade(col,-.3);for(const r of[2,4.5,7]){c.strokeRect((8-r)*s,(8-r)*s,r*2*s,r*2*s)}}else for(let x=1;x<16;x+=4)R(x,0,1,16,D);
  if(p==='frame'){R(0,0,16,1,L);R(0,0,1,16,L);R(0,15,16,1,D);R(15,0,1,16,D);R(3,3,3,1,'#fff9')}
  if(p==='stripe')for(let i=-16;i<16;i+=6)for(let y=0;y<16;y++)R(i+y,y,3,1,'#fff');
  if(p==='rainbow')['#ff5f7a','#ff9436','#ffd83d','#3fc46a','#3f8cff','#a05cff'].forEach((k,i)=>R(0,i*2.67,16,2.7,k));
  if(p==='chest'){R(0,6,16,1,D);R(0,0,16,1,D);R(0,15,16,1,D);R(6,5,4,4,'#7a4a2c');R(7,6,2,2,'#fff4b0')}
  if(p==='door'){R(0,0,1,16,D);R(15,0,1,16,D);R(3,2,10,5,D);R(3,9,10,5,D);R(12,7,2,2,'#7a3f2c')}
  if(p==='up'){for(let i=0;i<5;i++){R(7-i,3+i,2+i*2,1,'#fff');}R(6,8,4,5,'#fff')}
  if(p==='face'){R(3,4,3,3,'#4a2450');R(10,4,3,3,'#4a2450');R(3,9,10,2,'#4a2450');R(5,11,6,2,'#ff5f7a')}
  if(p==='cross'){R(6,2,4,12,b.tint||'#fff');R(2,6,12,4,b.tint||'#fff')}
  if(p==='swirl'){R(2,2,12,2,'#d8383f');R(12,2,2,12,'#d8383f');R(4,12,10,2,'#d8383f');R(4,6,2,8,'#d8383f');R(4,6,6,2,'#d8383f')}
  if(p==='ring'){R(3,3,10,10,'#26222b');R(5,5,6,6,L)}
  c.restore();
}
function paintBlock(id){const b=BL[id];b.t=[(id*2)%256,(id*2+1)%256];atlas.forEach((a,k)=>{const px=k?64:16,g=a.getContext('2d');for(let f=0;f<2;f++){const t=b.t[f];g.save();g.translate(t%16*px,Math.floor(t/16)*px);tile(g,px,b,f);g.restore()}atex[k].needsUpdate=true})}
for(let i=1;i<BL.length;i++)paintBlock(i);
function addCustom(d){ // {n,c,fx,glow,glass,ghost}
  if(BL.length>125)return 0;const c=/^#[0-9a-f]{6}$/i.test(d.c)?d.c:'#ff86b8',fx=(Array.isArray(d.fx)?d.fx:[]).filter(f=>FXTEXT[f]).slice(0,6);
  const id=B(String(d.n).slice(0,28),c,{pat:fx.includes('launch')?'up':fx.length?'ring':'frame',fx,glow:d.glow?1:0,alpha:d.glass?.45:undefined,soft:d.ghost?1:0,custom:1});customs.push({n:BL[id].n,c,fx,glow:!!d.glow,glass:!!d.glass,ghost:!!d.ghost});paintBlock(id);return id}
function clearCustom(){BL.length=CUSTOM0;customs=[]}

/* ---- meshes ---- */
const scene=new TH.Scene(),mats=[0,1].map(k=>({o:new TH.MeshLambertMaterial({map:atex[k],vertexColors:true}),a:new TH.MeshLambertMaterial({map:atex[k],vertexColors:true,transparent:true,opacity:.72,alphaTest:.05,side:TH.DoubleSide,depthWrite:false}),g:new TH.MeshBasicMaterial({map:atex[k],vertexColors:true}),c:new TH.MeshLambertMaterial({map:atex[k],vertexColors:true,alphaTest:.5,side:TH.DoubleSide})}));
let gfx=0;const chunks=new Map(),dirty=new Set();
const FACES=[[[1,0,0],[[1,0,1],[1,0,0],[1,1,0],[1,1,1]],.86],[[-1,0,0],[[0,0,0],[0,0,1],[0,1,1],[0,1,0]],.86],[[0,1,0],[[0,1,1],[1,1,1],[1,1,0],[0,1,0]],1],[[0,-1,0],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],.6],[[0,0,1],[[0,0,1],[1,0,1],[1,1,1],[0,1,1]],.94],[[0,0,-1],[[1,0,0],[0,0,0],[0,1,0],[1,1,0]],.94]];
const opaque=b=>b&&BL[b]&&!BL[b].alpha&&!BL[b].box;
function buildChunk(cx,cz){const key=cx+','+cz,old=chunks.get(key);if(old)for(const m of old){scene.remove(m);m.geometry.dispose()}
  const G={o:[[],[],[],[],[]],a:[[],[],[],[],[]],g:[[],[],[],[],[]],c:[[],[],[],[],[]]};
  for(let y=0;y<WY;y++)for(let z=cz*CS;z<cz*CS+CS;z++)for(let x=cx*CS;x<cx*CS+CS;x++){const id=vox[ix(x,y,z)];if(!id)continue;const b=BL[id];if(!b)continue;const q=G[b.cut?'c':b.alpha?'a':b.glow?'g':'o'],bx=b.box;
    for(const[n,vs,sh]of FACES){const nb=getB(x+n[0],y+n[1],z+n[2]);if(!bx&&(opaque(nb)||nb===id&&b.alpha))continue;if(y===0&&n[1]<0)continue;
      const t=b.t[n[1]?1:0],u0=(t%16+.02)/16,v0=1-(Math.floor(t/16)+.98)/16,d=.96/16,k=q[0].length/3,top=b.liquid&&getB(x,y+1,z)!==id?.86:1;
      let ao=1;if(!b.glow&&n[1]===1)for(const[a,c]of[[1,0],[-1,0],[0,1],[0,-1]])if(opaque(getB(x+a,y+1,z+c)))ao-=.05;
      vs.forEach((v,i)=>{const p=bx?[v[0]?bx[3]:bx[0],v[1]?bx[4]:bx[1],v[2]?bx[5]:bx[2]]:v;q[0].push(x+p[0],y+p[1]*top,z+p[2]);q[1].push(...n);q[2].push(u0+(i===1||i===2?d:0),v0+(i>1?d:0));const s=sh*ao;q[3].push(s,s,s)});q[4].push(k,k+1,k+2,k,k+2,k+3)}}
  const out=[];for(const k in G){const q=G[k];if(!q[4].length)continue;const g=new TH.BufferGeometry();g.setAttribute('position',new TH.Float32BufferAttribute(q[0],3));g.setAttribute('normal',new TH.Float32BufferAttribute(q[1],3));g.setAttribute('uv',new TH.Float32BufferAttribute(q[2],2));g.setAttribute('color',new TH.Float32BufferAttribute(q[3],3));g.setIndex(q[4]);const m=new TH.Mesh(g,mats[gfx][k]);m.userData.k=k;m.castShadow=k==='o'||k==='c';m.receiveShadow=k!=='g';scene.add(m);out.push(m)}
  chunks.set(key,out)}
const mark=(x,z)=>{const a=Math.floor(x/CS),b=Math.floor(z/CS);for(const[p,q]of[[a,b],[Math.floor((x-1)/CS),b],[Math.floor((x+1)/CS),b],[a,Math.floor((z-1)/CS)],[a,Math.floor((z+1)/CS)]])if(p>=0&&q>=0&&p<WX/CS&&q<WZ/CS)dirty.add(p+','+q)};
function markAll(){for(let a=0;a<WX/CS;a++)for(let b=0;b<WZ/CS;b++)dirty.add(a+','+b)}
function rebuild(max){let n=0;for(const k of dirty){dirty.delete(k);buildChunk(...k.split(',').map(Number));if(++n>=max)break}}
const isSpecial=b=>BL[b]&&BL[b].fx.includes('pie');
function rawSet(i,b){const o=vox[i];vox[i]=b;edits.set(i,b);const x=i%WX,z=Math.floor(i/WX)%WZ;mark(x,z);if(isSpecial(b))special.add(i);else if(isSpecial(o))special.delete(i)}
function loadWorld(s,t,ed,cu){seed=s;terrain=TERR[t]?t:'isles';clearCustom();(cu||[]).forEach(addCustom);generate();edits=new Map();special=new Set();for(const[i,b]of ed||[])if(i>=0&&i<vox.length&&b<BL.length){vox[i]=b;edits.set(i,b);if(isSpecial(b))special.add(i)}markAll()}
