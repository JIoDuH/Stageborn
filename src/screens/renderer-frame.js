const ornament = `
<svg viewBox="0 0 100 100"
     xmlns="http://www.w3.org/2000/svg"
     aria-hidden="true">

  <g fill="none"
     stroke="currentColor"
     stroke-width="1.7"
     stroke-linecap="round"
     stroke-linejoin="round">

    <path d="M4 96 V43 C4 21 21 4 43 4 H96"/>
    <path d="M13 87 V47 C13 28 28 13 47 13 H87"/>

    <path d="
      M4 58
      C18 58 22 48 22 39
      C22 29 30 22 40 22
      C49 22 54 28 54 36
      C54 43 49 47 43 47
      C38 47 35 44 35 40
    "/>

    <path d="M15 72 C27 69 34 61 39 50"/>
    <path d="M23 61 C18 52 19 45 27 41 C32 48 30 55 23 61"/>
    <path d="M39 50 C30 46 28 39 34 32 C42 36 44 43 39 50"/>

    <path d="M50 34 L66 50 L50 66 L34 50 Z"/>
    <path d="M50 42 L58 50 L50 58 L42 50 Z"/>

    <path d="M50 4 V18 M4 50 H18"/>
    <path d="M43 4 C43 13 47 18 54 21"/>
    <path d="M4 43 C13 43 18 47 21 54"/>

  </g>

  <g fill="currentColor">
    <path d="M50 27 L53 31 L50 35 L47 31 Z"/>
    <path d="M27 50 L31 47 L35 50 L31 53 Z"/>
    <circle cx="13" cy="13" r="2"/>
    <circle cx="13" cy="87" r="1.5"/>
    <circle cx="87" cy="13" r="1.5"/>
  </g>
</svg>
`;

document.querySelectorAll('#hint .corner').forEach(corner => {
  corner.innerHTML = ornament;
});

const imageFrame = document.createElement('div');
imageFrame.className = 'image-frame';

imageFrame.innerHTML = `
  <span class="corner tl">${ornament}</span>
  <span class="corner tr">${ornament}</span>
  <span class="corner bl">${ornament}</span>
  <span class="corner br">${ornament}</span>
`;


const cv=document.createElement('canvas');
cv.className='artistic-frame';
cv.setAttribute('aria-hidden','true');
const ctx=cv.getContext('2d');
const artisticThemes={dwarven:0,gothic:1,amber:2,imperial:3};
const frameImages=new Map();const loadedFrames=new Map();
function preloadFrame(key=frameTheme){if(!Object.hasOwn(artisticThemes,key))return Promise.resolve();if(!frameImages.has(key)){const p=new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>{loadedFrames.set(key,i);resolve(i);};i.onerror=reject;i.src=`assets/frames/frame-${artisticThemes[key]}.png`;});frameImages.set(key,p);p.catch(()=>frameImages.delete(key));}return frameImages.get(key).catch(()=>{}); }
let frameTheme='original',img=null,seq=0;
function draw(){if(!img || cv.style.display==='none')return;paintFrame(cv,img);}
function paintFrame(cv,img){if(!stage.clientWidth||!stage.clientHeight)return;const ctx=cv.getContext('2d');let W=stage.clientWidth,H=stage.clientHeight,d=window.stagebornNetwork?.token?Math.min(devicePixelRatio||1,1.5):devicePixelRatio||1;cv.width=Math.round(W*d);cv.height=Math.round(H*d);W=cv.width;H=cv.height;let s=Math.min(W/1672,H/941),xs=[0,340,630,1042,1332,1672],ys=[0,220,330,611,721,941],X=[0,Math.round(340*s),Math.round((W-412*s)/2),Math.round((W+412*s)/2),W-Math.round(340*s),W],Y=[0,Math.round(220*s),Math.round((H-281*s)/2),Math.round((H+281*s)/2),H-Math.round(220*s),H];for(let r=0;r<5;r++)for(let c=0;c<5;c++)if(r===0||r===4||c===0||c===4)ctx.drawImage(img,xs[c],ys[r],xs[c+1]-xs[c],ys[r+1]-ys[r],X[c],Y[r],X[c+1]-X[c],Y[r+1]-Y[r]);}
function applyFrame(){
  const isVisual=currentMedia && ['IMG','VIDEO'].includes(currentMedia.tagName);
  imageFrame.style.display=isVisual && frameTheme==='original'?'block':'none';
  const id=++seq;
  cv.style.display='none'; img=null;
  if(!isVisual || !Object.hasOwn(artisticThemes,frameTheme)) return;
  const key=frameTheme;
  if(loadedFrames.has(key)){img=loadedFrames.get(key);cv.style.display='block';draw();return;}
  preloadFrame();
  let pending=frameImages.get(key);
  if(!pending){
    pending=new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=`assets/frames/frame-${artisticThemes[key]}.png`;});
    frameImages.set(key,pending);
    pending.catch(()=>frameImages.delete(key));
  }
  pending.then(i=>{if(id!==seq || !currentMedia || !['IMG','VIDEO'].includes(currentMedia.tagName))return;img=i;cv.style.display='block';draw();}).catch(()=>{if(id===seq)report('Не удалось загрузить рамку');});
}
new ResizeObserver(draw).observe(stage);
window.addEventListener('resize',draw);

/* Служебные функции */

