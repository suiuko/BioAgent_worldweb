'use strict';
(() => {
const $ = id => document.getElementById(id);
const records = [
  {
    "id": "capper_01",
    "name": {
      "en": "Tube capper",
      "zh": "旋盖机"
    },
    "panels": {
      "simulation": [
        1179,
        832,
        569,
        372
      ],
      "real": [
        1408,
        893,
        672,
        410
      ]
    },
    "geometry": {
      "triangles": 636,
      "gaussians": 34113
    }
  },
  {
    "id": "six_well_plate",
    "name": {
      "en": "Six-well plate",
      "zh": "六孔板"
    },
    "panels": {
      "simulation": [
        2348,
        832,
        557,
        372
      ],
      "real": [
        2807,
        893,
        671,
        410
      ]
    },
    "geometry": {
      "triangles": 6196
    }
  },
  {
    "id": "six_well_plate_cover",
    "name": {
      "en": "Six-well plate lid",
      "zh": "六孔板盖"
    },
    "panels": {
      "simulation": [
        594,
        9,
        570,
        380
      ],
      "real": [
        709,
        13,
        671,
        405
      ]
    },
    "geometry": {
      "triangles": 60
    }
  },
  {
    "id": "waterbath_01",
    "name": {
      "en": "Water bath",
      "zh": "水浴锅"
    },
    "panels": {
      "simulation": [
        9,
        423,
        564,
        380
      ],
      "real": [
        11,
        454,
        670,
        405
      ]
    },
    "geometry": {
      "triangles": 1164,
      "gaussians": 27265
    }
  }
];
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

let current=records[0], model, loading=false, wire=false;
let angle=.56, tilt=.42, drag=null, frame;
const canvas=$('model-canvas');
const tr=(en,zh)=>language==='zh'?zh:en;
const buttons=[];
for (const item of records) {
  const choice=document.createElement('button');
  choice.type='button';
  choice.onclick=()=>{current=item; renderStudy();};
  $('study-choices').append(choice);
  buttons.push(choice);
}
function renderStudy() {
  const name=current.name[language];
  buttons.forEach((button,i)=>{
    button.textContent=records[i].name[language];
    button.setAttribute('aria-pressed',String(records[i]===current));
  });
  for (const [id,key,label] of [['physical-view','real',tr('Real robot','真机')],['simulation-view','simulation',tr('Simulation','仿真')]]) {
    $(id).setAttribute('viewBox',current.panels[key].join(' '));
    $(id).setAttribute('aria-label',label+' · '+name);
  }
  $('study-name').textContent=name;
  const g=current.geometry;
  const geometry=g.gaussians ? tr('Registered mesh and scan','配准网格与扫描外观') : tr('Registered scene mesh','配准场景网格');
  $('study-info').textContent=geometry+'  ·  '+g.triangles.toLocaleString()+tr(' triangles',' 个三角面')+
    (g.gaussians?'  ·  '+g.gaussians.toLocaleString()+tr(' Gaussian splats',' 个高斯点'):'');
}
$('locate-object').onclick=()=>locateInLab(current.id);

function draw() {
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{
    if (!model || !canvas.clientWidth || !canvas.clientHeight) return;
    const ratio=drag?1:1.8;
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
  $('concept-stats').textContent=model.pieces+tr(' parts',' 个部件')+'  ·  '+model.collisions.length+tr(' static boxes',' 个静态碰撞盒');
  canvas.setAttribute('aria-label',model[language]+tr(' · Drag or use arrow keys to rotate',' · 拖动或按方向键旋转'));
  for(const b of $('concept-picker').children){
    b.setAttribute('aria-pressed',String(b.dataset.key===model.object_id));
    b.lastChild.textContent=b.dataset[language];
  }
  draw();
}
async function loadModels(){
  if (loading || model) return;
  loading=true;
  $('concept-status').textContent=tr('Loading 3D previews…','正在加载三维预览…');
  try{
    const r=await fetch('assets/concepts-v1.json');
    if (!r.ok) throw new Error('catalog unavailable');
    const data=await r.json();
    meshes=data.meshes;
    for (const parts of Object.values(meshes)) for (const part of parts) {
      part.points=decode(part.points,Float32Array);
      part.indices=decode(part.indices,Uint32Array);
    }
    const picker=document.createDocumentFragment();
    for(const item of data.assets){
      const b=document.createElement('button'), c=document.createElement('canvas');
      b.type='button';
      Object.assign(b.dataset,{key:item.object_id,en:item.en,zh:item.zh});
      b.onclick=()=>{model=item;reset();renderModel();};
      c.width=224;c.height=144;c.setAttribute('aria-hidden','true');
      raster(c,item,.56,.42);
      b.append(c,document.createElement('span'));
      picker.append(b);
    }
    $('concept-picker').replaceChildren(picker);
    model=data.assets[0];
    $('concept-interface').hidden=false;
    $('concept-status').hidden=true;
    renderModel();
  }catch{
    $('concept-status').textContent=tr('Preview unavailable. Select Synthetic to retry.','预览暂时不可用，请点“合成示意”重试。');
  } finally {loading=false;}
}
function switchView(concepts){
  $('show-study').setAttribute('aria-pressed',String(!concepts));
  $('show-concepts').setAttribute('aria-pressed',String(concepts));
  $('study-evidence').hidden=concepts;
  $('concept-assets').hidden=!concepts;
  $('equipment-title').textContent=concepts?tr('Workstation concepts.','工位示意模型。'):$('equipment-title').dataset[language];
  if(concepts){loadModels();draw();}
}
$('show-study').onclick=()=>switchView(false);
$('show-concepts').onclick=()=>switchView(true);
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
document.addEventListener('world-language',()=>{renderStudy();renderModel();switchView($('study-evidence').hidden);});
renderStudy();
})();
