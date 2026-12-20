'use strict';
(() => {
const $ = id => document.getElementById(id);
let meshes;
const decode=(text,Type)=>new Type(Uint8Array.from(atob(text),c=>c.charCodeAt(0)).buffer);
// Orthographic CPU rasterization keeps local file previews independent of WebGL,
// installed drivers, network access and external loaders. Render actual mesh triangles.
function raster(canvas,asset,azimuth,elevation,zoom=1,part="",wire=false) {
  const ctx=canvas.getContext("2d"), w=canvas.width,h=canvas.height;
  const image=ctx.createImageData(w,h),pixels=image.data;
  const zBuffer=new Float32Array(w*h).fill(-Infinity);
  const ca=Math.cos(azimuth),sa=Math.sin(azimuth),ce=Math.cos(elevation),se=Math.sin(elevation);
  const project=(x,y,z)=>[x*ca+y*sa,(x*sa-y*ca)*se-z*ce,(x*sa-y*ca)*ce+z*se];
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  const scene=meshes[asset.object_id].filter(m=>!part||part===m.name).map(m=>{
    const points=[];
    for(let i=0;i<m.points.length;i+=3) {
      const v=project(m.points[i],m.points[i+1],m.points[i+2]);
      x0=Math.min(x0,v[0]);x1=Math.max(x1,v[0]);y0=Math.min(y0,v[1]);y1=Math.max(y1,v[1]);
      points.push(v);
    }
    return {points,indices:m.indices,rgb:m.rgb};
  });
  const scale=zoom*.75*Math.min(w/(x1-x0),h/(y1-y0));
  function fit(v) {
    v[0]=(v[0]-(x0+x1)/2)*scale+w/2;
    v[1]=(v[1]-(y0+y1)/2)*scale+h*.49;
    v[2]*=scale;
    return v;
  }
  for(const {points,indices,rgb} of scene) {
    points.forEach(fit);
    for(let n=0;n<indices.length;n+=3) {
      const a=points[indices[n]],b=points[indices[n+1]],c=points[indices[n+2]];
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],ex=c[0]-a[0],ey=c[1]-a[1],ez=c[2]-a[2];
      const area=dx*ey-dy*ex;
      if(area>=-1e-6) continue;
      const nx=dz*ey-dy*ez,ny=dx*ez-dz*ex,nz=-area;
      const light=Math.max(0,(-.43*nx-.74*ny+.51*nz)/Math.hypot(nx,ny,nz));
      const shade=.66+.43*light;
      const left=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),right=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
      const top=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),bottom=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
      for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++) {
        const px=x+.5-a[0],py=y+.5-a[1];
        const u=(px*ey-py*ex)/area,v=(py*dx-px*dy)/area;
        if(u<0||v<0||u+v>1) continue;
        const d=a[2]+u*dz+v*ez,k=y*w+x;
        if(d<=zBuffer[k]) continue;
        zBuffer[k]=d;
        for(let j=0;j<3;j++) pixels[k*4+j]=rgb[j]*shade+5;
        pixels[k*4+3]=255;
      }
    }
  }
  ctx.putImageData(image,0,0);
  if(!wire) return;
  ctx.lineWidth=Math.max(1,w/650);ctx.strokeStyle="#d56b21";ctx.beginPath();
  for(const box of asset.collisions) {
    if(part&&!box.parts.includes(part)) continue;
    const corners=Array.from({length:8},(_,i)=>fit(project(...box.center_m.map((c,j)=>c+((i>>j&1)-.5)*box.size_m[j]))));
    for(let i=0;i<8;i++) for(const bit of [1,2,4]) if(!(i&bit)) {
      ctx.moveTo(...corners[i].slice(0,2));ctx.lineTo(...corners[i|bit].slice(0,2));
    }
  }
  ctx.stroke();
}

let model, wire=false;
let angle=.56, tilt=.42, drag=null, frame;
const canvas=$('model-canvas');
const tr=(en,zh)=>language==='zh'?zh:en;
const directory='assets/concepts-v2/';
const cache=new Map();
const buttons=[...$('concept-groups').querySelectorAll('button')];
let group='vessels', request=0;

function draw() {
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{
    if (!model || !canvas.clientWidth || !canvas.clientHeight) return;
    const ratio=drag?1:2;
    canvas.width=Math.round(canvas.clientWidth*ratio);
    canvas.height=Math.round(canvas.clientHeight*ratio);
    raster(canvas,model,angle,tilt,1,'',wire);
  });
}
function reset() {angle=.56;tilt=.42;draw();}
function rotate(dx,dy) {
  angle-=dx*.009;
  tilt=Math.max(-1.47, Math.min(1.47,tilt+dy*.009));
  draw();
}
function renderModel(){
  if(!model) return;
  $('concept-name').textContent=model[language];
  for(const ext of ['glb','usdc']){
    const link=$('concept-'+ext);
    link.href=directory+model.object_id+'.'+ext;
    link.download=model.object_id+'.'+ext;
    link.setAttribute('aria-label',tr('Download ','下载 ')+model[language]+' '+ext.toUpperCase());
  }
  $('concept-stats').textContent=model.pieces+tr(' parts',' 个部件')+'  ·  '+model.collisions.length+tr(' static boxes',' 个静态碰撞盒');
  canvas.setAttribute('aria-label',model[language]+tr(' · Drag or use arrow keys to rotate',' · 拖动或按方向键旋转'));
  for(const b of $('concept-picker').children){
    b.setAttribute('aria-pressed',String(b.dataset.key===model.object_id));
    b.lastChild.textContent=b.lastChild.dataset[language];
  }
  draw();
}
$('model-boxes').onclick=()=>{wire=!wire;$('model-boxes').setAttribute('aria-pressed',String(wire));draw();};
$('model-reset').onclick=reset;
canvas.onpointerdown=e=>{drag=e;canvas.setPointerCapture(e.pointerId);};
canvas.onpointermove=e=>{if(drag){rotate(e.clientX-drag.clientX,e.clientY-drag.clientY);drag=e;}};
canvas.onlostpointercapture=()=>{drag=null;draw();};
canvas.onkeydown=e=>{
  const delta={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,12],ArrowDown:[0,-12]}[e.key];
  if(delta){e.preventDefault();rotate(...delta);}
};
new ResizeObserver(draw).observe(canvas);
function pick(item){
  model=item;
  reset();
  renderModel();
}
async function selectGroup(key){
  group=key;
  const token=++request;
  for(const button of buttons) button.setAttribute('aria-pressed',String(button.dataset.group===key));
  $('concept-retry').hidden=true;
  const status=$('concept-status');
  status.textContent=tr('Loading models…','正在加载模型…');
  status.hidden=false;
  $('concept-interface').hidden=true;
  try {
    if(!cache.has(key)){
      const response=await fetch(directory+key+'.json');
      if(!response.ok) throw new Error('catalog unavailable');
      const data=await response.json();
      if(token!==request) return;
      for(const parts of Object.values(data.meshes)) for(const part of parts){
        part.points=decode(part.points,Float32Array);
        part.indices=decode(part.indices,Uint32Array);
      }
      cache.set(key,data);
    }
    if(token!==request) return;
    const data=cache.get(key);
    meshes=data.meshes;
    const picker=document.createDocumentFragment();
    for(const item of data.assets){
      const b=document.createElement('button'), c=document.createElement('canvas');
      b.type='button';
      b.dataset.key=item.object_id;
      b.onclick=()=>pick(item);
      c.width=260;c.height=212;c.setAttribute('aria-hidden','true');
      raster(c,item,.56,.42);
      const caption=document.createElement('span');
      Object.assign(caption.dataset,{en:item.en,zh:item.zh});
      b.append(c,caption);
      picker.append(b);
    }
    $('concept-picker').replaceChildren(picker);
    $('concept-interface').hidden=false;
    status.hidden=true;
    pick(data.assets[0]);
  }catch{
    if(token!==request) return;
    cache.delete(key);
    status.textContent=tr('Model collection unavailable.','模型暂时无法加载。');
    $('concept-retry').hidden=false;
  }
}
for(const b of buttons) b.onclick=()=>selectGroup(b.dataset.group);
$('concept-retry').onclick=()=>selectGroup(group);
document.addEventListener('world-language',()=>{
  if(model && !$('concept-interface').hidden) renderModel();
  if(!$('concept-status').hidden) $('concept-status').textContent=$('concept-retry').hidden?
    tr('Loading models…','正在加载模型…'):tr('Model collection unavailable.','模型暂时无法加载。');
});
if('IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
    if(!entries.some(e=>e.isIntersecting)) return;
    observer.disconnect();
    if(!request) selectGroup(group);
  },{rootMargin:'350px'});
  observer.observe($('synthetic-library'));
}else selectGroup(group);
})();
