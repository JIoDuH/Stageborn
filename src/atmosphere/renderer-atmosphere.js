/* Spatial index keeps wet-glass collision checks local instead of scanning every prior drop. */
function createDropCollisionGrid() {
  const cellSize = 16;
  const buckets = new Map();

  function cellKey(x, y) {
    return Math.floor(x / cellSize) + ',' + Math.floor(y / cellSize);
  }

  function clear() {
    for (const bucket of buckets.values()) bucket.length = 0;
  }

  function add(drop, index) {
    drop.collisionIndex = index;
    const key = cellKey(drop.x, drop.y);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = [];
      buckets.set(key, bucket);
    }
    bucket.push(drop);
  }

  function find(drop) {
    const cellX = Math.floor(drop.x / cellSize);
    const cellY = Math.floor(drop.y / cellSize);
    let match = null;
    let matchIndex = Infinity;

    for (let y = cellY - 1; y <= cellY + 1; y++) {
      for (let x = cellX - 1; x <= cellX + 1; x++) {
        const bucket = buckets.get(x + ',' + y);
        if (!bucket) continue;

        for (const candidate of bucket) {
          if (candidate.collisionIndex >= matchIndex) continue;
          const dx = candidate.x - drop.x;
          const dy = candidate.y - drop.y;
          const limit = (candidate.r + drop.r) * 0.75;
          if (dx * dx + dy * dy < limit * limit) {
            match = candidate;
            matchIndex = candidate.collisionIndex;
          }
        }
      }
    }
    return match;
  }

  return {clear, add, find};
}

let visualSettings={transition:'fade',duration:3,brightness:100,contrast:100,saturation:100,atmosphere:'none',atmosphereIntensity:50,atmosphereSpeed:100,atmosphereSound:false,atmosphereVolume:40};
let visualGeneration=0;
let transitionLayer=null;
let initialVisual=true;let fadeComposition=null;
let pendingMedia=null;
// Независимый атмосферный слой. Не перехватывает контекстное меню Chromecast.
let atmosphereCanvas=null, atmosphereRAF=0, atmosphereMode='none', particles=[], lastAtmosphere=0, stormNext=0, flash=0;
let thunderAudio=null, ambientAudio=null, thunderTimer=0;
function atmosphereStatus(text){channel.postMessage({type:'ATMOSPHERE_STATUS',screenId,text});}
let ambientDecks=[], ambientGains=new WeakMap(), ambientTick=0, ambientEpoch=0, ambientLast=-1, ambientFade=null, ambientBusy=false;
function gain(a,g){ambientGains.set(a,g);mediaGain(a);}
async function startAtmosphereAudio(audio){
 if(!audio||!visualSettings.atmosphereSound)return false;
 try{await routeMedia(audio);if(!visualSettings.atmosphereSound||(!ambientDecks.includes(audio)&&audio!==thunderAudio))return false;await audio.play();atmosphereStatus(audio.muted?'Атмосфера: звук отключён':'Атмосфера воспроизводится');return true;}
 catch(e){atmosphereStatus('Ошибка звука: '+e.message);return false;}
}
function prepareDeck(a){let k;do{k=Math.floor(Math.random()*3);}while(k===ambientLast);ambientLast=k;a.src=`assets/audio/${atmosphereMode}-${k}.ogg`;a.load();}
function stopAmbient(){ambientEpoch++;clearInterval(ambientTick);ambientTick=0;ambientFade=null;ambientBusy=false;for(const a of ambientDecks){a.pause();detachMedia(a);a.removeAttribute('src');a.load();}ambientDecks=[];ambientAudio=null;ambientLast=-1;}
function syncAmbient(){
 if(!visualSettings.atmosphereSound||atmosphereMode==='none'){stopAmbient();thunderAudio?.pause();clearTimeout(thunderTimer);atmosphereStatus('Звуки атмосферы отключены');return;}
 if(!ambientDecks.length){ambientDecks=[new Audio(),new Audio()];for(const a of ambientDecks){a.preload='auto';a.addEventListener('error',()=>{if(ambientDecks.includes(a))atmosphereStatus('Ошибка загрузки: '+a.src);});}ambientAudio=ambientDecks[0];gain(ambientAudio,1);gain(ambientDecks[1],0);prepareDeck(ambientAudio);prepareDeck(ambientDecks[1]);startAtmosphereAudio(ambientAudio);ambientTick=setInterval(tickAmbient,40);}
 else {ambientDecks.forEach(routeMedia);if(ambientAudio.paused&&!ambientBusy&&!ambientFade)startAtmosphereAudio(ambientAudio);}routeMedia(thunderAudio);
}
async function tickAmbient(){
 if(!ambientAudio||ambientBusy)return;
 if(ambientFade){const {from,to,start}=ambientFade;const f=Math.min(1,(performance.now()-start)/4000);gain(from,Math.cos(f*Math.PI/2));gain(to,Math.sin(f*Math.PI/2));if(f>=1){from.pause();gain(from,0);ambientAudio=to;ambientFade=null;prepareDeck(from);}return;}
 const from=ambientAudio;if(!Number.isFinite(from.duration)||from.duration-from.currentTime>4.3||from.paused&&!from.ended)return;
 const to=ambientDecks.find(a=>a!==from);const epoch=ambientEpoch;ambientBusy=true;gain(to,0);const ok=await startAtmosphereAudio(to);if(epoch!==ambientEpoch)return;ambientBusy=false;if(ok)ambientFade={from,to,start:performance.now()};
}
function playThunder(){if(!thunderAudio||atmosphereMode!=='storm'||!visualSettings.atmosphereSound)return;const audio=thunderAudio;audio.pause();audio.src=`assets/audio/thunder-${Math.floor(Math.random()*3)}.ogg`;startAtmosphereAudio(audio);}
window.addEventListener('pointerdown',()=>{if(ambientAudio?.paused&&visualSettings.atmosphereSound)startAtmosphereAudio(ambientAudio);});
let atmosphereWorker=null, atmosphereVisibility=null;
function stopAtmosphere(){
  if(atmosphereVisibility){document.removeEventListener('visibilitychange',atmosphereVisibility);atmosphereVisibility=null;}
  atmosphereWorker?.terminate();atmosphereWorker=null;clearTimeout(thunderTimer);stopAmbient();if(thunderAudio){thunderAudio.pause();detachMedia(thunderAudio);thunderAudio.removeAttribute('src');thunderAudio.load();thunderAudio=null;}cancelAnimationFrame(atmosphereRAF);atmosphereRAF=0;atmosphereCanvas?.remove();atmosphereCanvas=null;particles=[];atmosphereMode='none';}
function syncAtmosphere(){
  const mode=visualSettings.atmosphere;
  if(!currentMedia||currentMedia.tagName==='CANVAS'||!['rain','storm','snow','fog','fireflies','embers','leaves','magic'].includes(mode)||Number(visualSettings.atmosphereIntensity)<=0){stopAtmosphere();atmosphereStatus('Ожидание изображения или активной атмосферы');return;}
  if(atmosphereCanvas&&mode===atmosphereMode){syncAmbient();return;}
  stopAtmosphere();atmosphereMode=mode;
  if(mode==='storm'){thunderAudio=new Audio();thunderAudio.preload='auto';routeMedia(thunderAudio);ambientDecks.forEach(routeMedia);}
  syncAmbient();const c=document.createElement('canvas');atmosphereCanvas=c;const low=!!window.stagebornNetwork?.token&&new URLSearchParams(location.search).get('quality')!=='max';c.width=low?480:960;c.height=low?270:540;c.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none';stage.append(c);
  const ctx=c.getContext('2d');const W=c.width,H=c.height;const remoteQuality=window.stagebornNetwork?.token? (new URLSearchParams(location.search).get("quality")||"auto"):"max";let quality=remoteQuality==="performance"?.4:remoteQuality==="auto"?.65:1;let fpsStart=performance.now(),frames=0;
  particles=Array.from({length:mode==='storm'?520:240},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random(),phase:Math.random()*Math.PI*2}));
  lastAtmosphere=0;stormNext=performance.now()+9000+Math.random()*11000;flash=0;
  let bolt=null;let thunderNext=performance.now()+25000+Math.random()*25000;
  // Rain depth and optical foreground water, independent of other effects.
  const wet=mode==='rain'||mode==='storm', storm=mode==='storm';
  const rand=(a,b)=>a+Math.random()*(b-a);
  const wrap=(x,n)=>((x%n)+n)%n;
  const rain=wet?Array.from({length:storm?700:340},(_,i)=>({x:rand(0,W),y:rand(0,H),z:i%3,r:Math.random(),phase:rand(0,6.28)})):[];
  const scene=document.createElement('canvas');scene.width=W;scene.height=H;
  const sc=scene.getContext('2d');
  let sceneMedia=null,sceneFilter='',lastSample=-Infinity,sceneReady=false;
  function sampleScene(t){
    const el=currentMedia;if(!el)return false;
    const f=el.style.filter||'none';
    if(el===sceneMedia&&f===sceneFilter&&(el.tagName==='IMG'||t-lastSample<.083))return sceneReady;
    const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight;if(!w||!h)return false;
    try{sc.fillStyle='#000';sc.fillRect(0,0,W,H);const k=el.tagName==='IMG'?Math.max(W/w,H/h):Math.min(W/w,H/h);sc.filter=f;sc.drawImage(el,(W-w*k)/2,(H-h*k)/2,w*k,h*k);sc.filter='none';sceneMedia=el;sceneFilter=f;lastSample=t;sceneReady=true;return true;}catch{return false;}
  }
  function newDrop(initial=false){
    const r=storm?rand(.7,6.5):rand(1.1,5.2);return {x:rand(8,W-8),y:initial?rand(0,H):rand(-15,H*.65),r,phase:rand(0,6.28),v:0,wait:rand(.3,4),age:initial?2:0,trail:[],last:0,shape:rand(.8,1.2)};
  }
  const drops=wet?Array.from({length:storm?240:32},()=>newDrop(true)):[];
  const dropCollisionGrid=wet?createDropCollisionGrid():null;
  const RAIN_SPEED=[240,470,760];
  const RAIN_WIND=[.55,1,1.45];
  const RAIN_EXPOSURE=[.018,.027,.036];
  const RAIN_WIDTH=[.48,.85,1.65];
  const RAIN_OPACITY=[.13,.26,.22];
  function drawRain(dt,speed,intensity,t){
    const wind=(storm?145:65)+Math.sin(t*.38)*35+Math.sin(t*.91)*16;
    for(let i=0;i<Math.ceil(rain.length*intensity);i++){
      const p=rain[i],z=p.z,r=p.r;
      const vy=RAIN_SPEED[z]*(.65+r*.65)*(storm?1.22:1);
      const vx=-wind*RAIN_WIND[z]+Math.sin(t*1.2+p.phase)*18;
      p.x=wrap(p.x+vx*dt*speed,W);p.y=wrap(p.y+vy*dt*speed,H);
      const exposure=RAIN_EXPOSURE[z]*(.65+r*.7), dx=vx*exposure,dy=vy*exposure;
      ctx.lineWidth=RAIN_WIDTH[z]*(.65+r*.65);ctx.lineCap='round';
      ctx.strokeStyle=`rgba(205,222,238,${RAIN_OPACITY[z]*(.5+r*.8)})`;
      ctx.beginPath();for(const ox of [-W,0,W])for(const oy of [-H,0,H]){const x=p.x+ox,y=p.y+oy;if(x<-60||x>W+60||y<-90||y>H+90)continue;ctx.moveTo(x-dx,y-dy);ctx.lineTo(x,y);}ctx.stroke();
    }
  }
  function drawWetGlass(dt,speed,intensity,t){
    const n=Math.ceil(drops.length*intensity), optical=quality>=.55&&sampleScene(t), step=dt*speed;
    ctx.save();
    dropCollisionGrid.clear();
    for(let i=0;i<n;i++){
      let d=drops[i];d.age+=step;d.wait-=step;
      if(d.wait<=0){d.v=Math.min(110,d.v+step*(12+d.r*8));if(d.v>20&&Math.random()<step*.7){d.wait=rand(.3,2.4);}}
      else d.v*=Math.exp(-step*5);
      d.y+=d.v*step;d.x+=Math.sin(d.y*.07+d.phase)*d.v*step*.065;
      d.last+=step;if(d.last>.07&&d.v>3){d.trail.push({x:d.x,y:d.y,age:0});d.last=0;}
      const lifetime=storm?8:4;let kept=0;for(const q of d.trail){q.age+=step;if(q.age<lifetime)d.trail[kept++]=q;}d.trail.length=kept;if(kept>110)d.trail.splice(0,kept-110);
      if(d.y>H+12){
        d=newDrop();
        drops[i]=d;
        dropCollisionGrid.add(d,i);
        continue;
      }
      const collision=dropCollisionGrid.find(d);
      if(collision){
        collision.r=Math.min(storm?10:7,Math.hypot(collision.r,d.r));
        collision.v=Math.max(collision.v,d.v);
        d=newDrop();
        drops[i]=d;
        dropCollisionGrid.add(d,i);
        continue;
      }
      dropCollisionGrid.add(d,i);
      const r=d.r,x=d.x,y=d.y,stretch=1.05+Math.min(.9,d.v/100),ry=r*stretch;
      ctx.globalAlpha=Math.min(1,d.age)*(.7+.3*intensity);
      for(let j=1;j<d.trail.length;j++){const q=d.trail[j],prev=d.trail[j-1];ctx.strokeStyle=`rgba(210,230,245,${.16*Math.max(0,1-q.age/(storm?8:4))})`;ctx.lineWidth=r*.35;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(prev.x,prev.y);ctx.lineTo(q.x,q.y);ctx.stroke();}
      ctx.save();ctx.translate(x,y);ctx.scale(d.shape,1);
      ctx.beginPath();ctx.moveTo(0,-ry);ctx.bezierCurveTo(-r*.45,-ry,-r*1.15,-ry*.25,-r*.94,ry*.4);ctx.bezierCurveTo(-r*.7,ry*1.1,r*.8,ry*1.15,r,ry*.35);ctx.bezierCurveTo(r*1.1,-ry*.3,r*.35,-ry*.9,0,-ry);ctx.closePath();
      ctx.save();ctx.clip();
      if(optical){const sw=Math.min(W,r*5),sh=Math.min(H,ry*5),sx=Math.max(0,Math.min(W-sw,x-sw/2)),sy=Math.max(0,Math.min(H-sh,y-sh/2));ctx.save();ctx.scale(-1,-1);ctx.drawImage(scene,sx,sy,sw,sh,-r*1.2,-ry*1.2,r*2.4,ry*2.4);ctx.restore();}
      const g=ctx.createLinearGradient(-r,-ry,r,ry);g.addColorStop(0,'rgba(12,24,36,.48)');g.addColorStop(.4,'rgba(170,205,230,.04)');g.addColorStop(.75,'rgba(20,35,50,.12)');g.addColorStop(1,'rgba(245,252,255,.72)');ctx.fillStyle=g;ctx.fillRect(-r*1.3,-ry*1.3,r*2.6,ry*2.6);ctx.restore();
      ctx.strokeStyle='rgba(15,28,40,.32)';ctx.lineWidth=.55;ctx.stroke();ctx.strokeStyle='rgba(250,253,255,.76)';ctx.lineWidth=.65;ctx.beginPath();ctx.ellipse(-r*.15,ry*.18,r*.72,ry*.68,0,.2,1.65);ctx.stroke();ctx.restore();
    }ctx.restore();
  }
  // Seamless, advected fractal density field; three independent depth layers.
  const fogField=document.createElement('canvas');fogField.width=low?80:240;fogField.height=low?45:135;
  const fc=fogField.getContext('2d'), fw=fogField.width,fh=fogField.height;
  const fogImage=fc.createImageData(fw,fh);let fogTime=0,fogLast=-1;
  const grids=Array.from({length:3},()=>Array.from({length:4},()=>Float32Array.from({length:256},()=>Math.random())));
  function computeFog(data,fw,fh,grids,fogTime){
  function fogNoise(g,x,y){const ix=Math.floor(x),iy=Math.floor(y);let a=x-ix,b=y-iy;a=a*a*(3-2*a);b=b*b*(3-2*b);const x0=ix&15,x1=(ix+1)&15,y0=(iy&15)*16,y1=((iy+1)&15)*16;return (g[y0+x0]*(1-a)+g[y0+x1]*a)*(1-b)+(g[y1+x0]*(1-a)+g[y1+x1]*a)*b;}
      for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){
        const u=x/fw,v=y/fh;let opacity=0;
        for(let l=0;l<3;l++){
          const g=grids[l], t=fogTime, px=u*(4+l*1.5)-t*(.045+l*.025),py=v*(5+l*1.5)+Math.sin(t*.13+l)*.25;
          const warp=fogNoise(g[3],px*.8+t*.018,py*.8)*1.6;
          const f=.57*fogNoise(g[0],px+warp,py)+.29*fogNoise(g[1],px*2,py*2+warp)+.14*fogNoise(g[2],px*4,py*4);
          const height=Math.max(0,Math.min(1,(v-(.24+l*.13)+.12*Math.sin(u*8+t*.09+l))/.48));
          const a=Math.max(0,Math.min(.72,(f-.22)*1.45))*height*[.66,.72,.85][l];opacity=1-(1-opacity)*(1-a);
        }
        const i=(y*fw+x)*4;data[i]=205;data[i+1]=215;data[i+2]=224;data[i+3]=Math.round(255*opacity);
      }
}

  let fogWorker=null,fogBusy=false;
  if(mode==='fog'&&typeof Worker==='function'){
    let url;
    try{
      const workerSource='const computeFog=('+computeFog.toString()+');let fw,fh,grids;self.onmessage=({data:m})=>{if(m.type==="init"){({fw,fh,grids}=m);return;}const pixels=new Uint8ClampedArray(fw*fh*4);computeFog(pixels,fw,fh,grids,m.time);self.postMessage(pixels,[pixels.buffer]);};';
      url=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'}));
      fogWorker=new Worker(url);
      atmosphereWorker=fogWorker;
      fogWorker.onmessage=({data})=>{fogBusy=false;if(atmosphereCanvas!==c)return;fogImage.data.set(data);fc.putImageData(fogImage,0,0);};
      fogWorker.onerror=()=>{fogWorker?.terminate();if(atmosphereWorker===fogWorker)atmosphereWorker=null;fogWorker=null;fogBusy=false;fogLast=-1;};
      fogWorker.postMessage({type:'init',fw,fh,grids});
    }catch(e){fogWorker?.terminate();fogWorker=null;console.warn('Fog worker unavailable',e);}
    finally{if(url)URL.revokeObjectURL(url);}
  }
  function drawFog(dt,speed,intensity){
    fogTime+=dt*speed;
    if(!fogBusy&&(fogTime-fogLast>=.065||fogLast<0)){
      fogLast=fogTime;
      if(fogWorker){fogBusy=true;try{fogWorker.postMessage({time:fogTime});}catch(e){fogWorker.terminate();if(atmosphereWorker===fogWorker)atmosphereWorker=null;fogWorker=null;fogBusy=false;}}
      if(!fogWorker){computeFog(fogImage.data,fw,fh,grids,fogTime);fc.putImageData(fogImage,0,0);}
    }
    ctx.save();ctx.globalAlpha=Math.min(1,intensity*1.5);ctx.imageSmoothingEnabled=true;ctx.drawImage(fogField,0,0,W,H);ctx.restore();
  }
  function draw(now){
    if(atmosphereCanvas!==c)return;
    if(remoteQuality!=="max"&&lastAtmosphere&&now-lastAtmosphere<28){atmosphereRAF=requestAnimationFrame(draw);return;}
    frames++;if(now-fpsStart>=2000){const fps=frames*1000/(now-fpsStart);window.stagebornEffectFPS=fps;if(remoteQuality==="auto")quality=Math.max(.25,Math.min(.8,quality+(fps<24?-.1:fps>29?.05:0)));frames=0;fpsStart=now;}
    const dt=lastAtmosphere?Math.min(.2,(now-lastAtmosphere)/1000):0;lastAtmosphere=now;
    const intensity=Math.max(0,Math.min(1,Number(visualSettings.atmosphereIntensity)/100))*quality;const speed=Math.max(.25,Math.min(2,Number(visualSettings.atmosphereSpeed)/100));
    ctx.clearRect(0,0,W,H);const t=now/1000;const n=Math.ceil((mode==='fog'?32:mode==='storm'?520:mode==='rain'?240:mode==='snow'?210:90)*intensity);
    if(wet)drawRain(dt,speed,intensity,t);
    if(mode==='fog')drawFog(dt,speed,intensity);
    for(let i=0;i<(wet||mode==='fog'?0:n);i++){
      const p=particles[i],r=p.r;let vx=0,vy=0;ctx.globalAlpha=1;
      if(mode==='snow'){
        const depth=i%3;const size=[.65,1.7,4.2][depth]*(.65+r*.7);vx=(8+Math.sin(t*(.5+depth*.3)+p.phase)*18)*(1+depth*.7);vy=[16,48,110][depth]*(.65+r*.8);ctx.fillStyle=`rgba(245,250,255,${[.32,.75,.6][depth]})`;if(depth===2){const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,size*2);g.addColorStop(0,'rgba(255,255,255,.75)');g.addColorStop(.45,'rgba(245,250,255,.4)');g.addColorStop(1,'rgba(245,250,255,0)');ctx.fillStyle=g;}ctx.beginPath();ctx.arc(p.x,p.y,size*(depth===2?2:1),0,Math.PI*2);ctx.fill();
       }else if(mode==='embers'){
        vx=Math.sin(t*2+p.phase)*85+Math.cos(p.phase)*65;vy=-160-r*360;
        const a=.35+.65*(.5+.5*Math.sin(t*(3+r*5)+p.phase));const len=8+r*23;const mag=Math.hypot(vx,vy);const dx=vx/mag*len,dy=vy/mag*len;
        ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(dy,dx));ctx.shadowColor='#ff7010';ctx.shadowBlur=low?0:5+r*5;
        const g=ctx.createLinearGradient(-len,0,2,0);g.addColorStop(0,'rgba(255,65,0,0)');g.addColorStop(.55,`rgba(255,105,15,${a})`);g.addColorStop(1,`rgba(255,248,180,${a})`);ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(-len,0);ctx.lineTo(-2,-(.6+r*1.4));ctx.lineTo(2,0);ctx.lineTo(-3,.6+r*1.4);ctx.closePath();ctx.fill();ctx.restore();
      }else if(mode==='leaves'){
        vx=25+Math.sin(t+p.phase)*40;vy=25+r*45;
        const flip=Math.cos(t*(1.5+r*2)+p.phase), length=3+r*5;
        ctx.save();ctx.translate(p.x,p.y);ctx.rotate(t*(.4+r)+p.phase);ctx.scale(1,Math.max(.06,Math.abs(flip)));
        ctx.fillStyle=(flip>0?['#c38b32','#a34b27','#d8b44e']:['#986126','#74351d','#a88b3c'])[i%3];ctx.globalAlpha=.75;
        ctx.beginPath();ctx.moveTo(-length,0);ctx.quadraticCurveTo(0,-length*.65,length,0);ctx.quadraticCurveTo(0,length*.65,-length,0);ctx.fill();ctx.strokeStyle='#795126';ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(-length,0);ctx.lineTo(length,0);ctx.stroke();ctx.restore();
      }else if(mode==='magic'){
        if(p.birth===undefined){p.birth=now-Math.random()*3000;p.life=1200+Math.random()*2800;}
        let age=(now-p.birth)*speed/p.life;
        if(age>=1){p.x=Math.random()*W;p.y=Math.random()*H;p.birth=now;p.life=1200+Math.random()*2800;age=0;}
        const envelope=Math.pow(Math.sin(Math.PI*Math.max(0,age)),2), a=envelope*(.65+.35*Math.sin(t*13+p.phase)**2), radius=5+r*12;
        const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);g.addColorStop(0,`rgba(255,255,255,${a})`);g.addColorStop(.13,`rgba(235,220,255,${a})`);g.addColorStop(.35,`rgba(170,110,255,${a*.55})`);g.addColorStop(1,'rgba(125,70,255,0)');ctx.fillStyle=g;ctx.fillRect(p.x-radius,p.y-radius,radius*2,radius*2);
        ctx.strokeStyle=`rgba(245,230,255,${a*.85})`;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(p.x-radius*.55,p.y);ctx.lineTo(p.x+radius*.55,p.y);ctx.moveTo(p.x,p.y-radius*.85);ctx.lineTo(p.x,p.y+radius*.85);ctx.stroke();
      }else{
        vx=Math.sin(t*.8+p.phase)*20;vy=mode==='embers'?-25-r*50:Math.cos(t*.6+p.phase)*12;
        const a=.25+.65*(.5+.5*Math.sin(t*(1+r)+p.phase));const color=mode==='embers'?'255,132,40':mode==='magic'?'166,128,255':'225,255,130';const radius=3+r*8;const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);g.addColorStop(0,`rgba(${color},${a})`);g.addColorStop(1,`rgba(${color},0)`);ctx.fillStyle=g;ctx.fillRect(p.x-radius,p.y-radius,radius*2,radius*2);
      }
      if(mode==='storm'){p.x=((p.x+vx*dt*speed)%W+W)%W;p.y=((p.y+vy*dt*speed)%H+H)%H;continue;}
      p.x=((p.x+vx*dt*speed+260)%(W+520)+(W+520))%(W+520)-260;p.y=((p.y+vy*dt*speed+30)%(H+60)+(H+60))%(H+60)-30;
    }
    if(wet&&!low)drawWetGlass(dt,speed,intensity,t);
    if(mode==='storm'){
      if(now>=stormNext){bolt={start:now,x:rand(0,W),y:rand(-H*.3,H*.35),power:rand(.45,.85),second:rand(100,220),third:Math.random()<.35?rand(300,420):9999};stormNext=now+9000+Math.random()*11000;if(now>=thunderNext){thunderTimer=setTimeout(playThunder,rand(700,2400));thunderNext=now+25000+Math.random()*25000;}}
      if(bolt){const age=now-bolt.start;const pulse=(offset,width)=>age>=offset?Math.exp(-(age-offset)/width):0;const strength=Math.min(1,pulse(0,48)+.65*pulse(bolt.second,85)+.4*pulse(bolt.third,65))*bolt.power*intensity; if(age>1000)bolt=null;else if(strength>.005){ctx.save();ctx.globalAlpha=strength;const g=ctx.createRadialGradient(bolt.x,bolt.y,0,bolt.x,bolt.y,W*.95);g.addColorStop(0,'rgba(250,252,255,.98)');g.addColorStop(.25,'rgba(200,220,255,.75)');g.addColorStop(.65,'rgba(130,160,210,.25)');g.addColorStop(1,'rgba(90,120,180,.03)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.restore();}}

    }
    ctx.globalAlpha=1;
    if(!document.hidden)atmosphereRAF=requestAnimationFrame(draw);
  }
  atmosphereVisibility=()=>{
    if(atmosphereCanvas!==c)return;
    if(document.hidden){cancelAnimationFrame(atmosphereRAF);atmosphereRAF=0;return;}
    lastAtmosphere=0;
    if(!atmosphereRAF)atmosphereRAF=requestAnimationFrame(draw);
  };
  document.addEventListener('visibilitychange',atmosphereVisibility);
  if(!document.hidden)atmosphereRAF=requestAnimationFrame(draw);
}
