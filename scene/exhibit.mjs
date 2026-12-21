// An illustrative, removable display surface next to the original worktop.
// Never write exhibit transforms or fitted sizes into the registered scene.
import * as pc from './vendor/playcanvas-2.24.0.min.mjs';

export async function createExhibit({state, text, select, hover, updateCamera, renderDetails, renderViewLabel}) {
  const $ = id => document.getElementById(id);
  const byId = key => $('exhibit-' + key);
  const base = new URL('../assets/instruments/', import.meta.url);
  const url = file => new URL(file, base).href;
  const response = await fetch(url('catalog.json') + new URL(import.meta.url).search);
  if (!response.ok) throw new Error('Instrument catalog unavailable');
  const catalog = await response.json();
  const monitor = document.body.classList.contains('optics-view');
  const taskBench = document.body.classList.contains('reader-view');
  const reader = catalog.items.find(model=>model.ref==='absorbance_reader');
  const items = taskBench ? ['A','B'].map(unit=>({...reader,ref:unit,short:unit+' · CLARIOstar',name:unit+' · '+reader.name})) : monitor ? ['rgb_imager','absorbance_reader','plate_shaker'].map(ref=>
    catalog.items.find(model=>model.ref===ref)) : catalog.items;
  let activity = [false, false, false];
  const {app, camera} = state;
  const canvas = $('lab-canvas');
  const records = new Map();
  const count = 3;
  const pages = Math.ceil(items.length / count);
  const stage = new pc.Entity('Virtual display bench');
  stage.enabled = false;
  app.root.addChild(stage);
  const lights = ['WindowLight','FillLight'].map(name=>app.root.findByName(name).light);
  const initialLight = lights.map(light=>light.intensity);
  const ambient = app.scene.ambientLight.clone();
  stage.setPosition(.29, .73, -.742);
  stage.setEulerAngles(0, -45, 0);
  const idFor = item => 'exhibit-' + (taskBench?item.ref:item.id);
  let page = 0, generation = 0, slots = [], active = false, focused = false;
  const label = item => text(item.en, item.zh);
  const current = () => slots.find(s => idFor(s.item) === state.selected);
  const makeButton = (name, action) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', name);
    b.title = name;
    b.onclick = action;
    return b;
  };
  const image = item => {
    const img = new Image();
    img.loading = 'lazy';
    img.src = url(item.id + '.webp');
    img.alt = '';
    return img;
  };
  function material(hex) {
    const m = new pc.StandardMaterial();
    m.diffuse.fromString(hex);
    m.gloss = .2;
    m.update();
    return m;
  }
  const top = material('#788c89'), rim = material('#425f58'), leg = material('#727f82');
  const tile = material('#b2bebc'), selectedTile = material('#7fb995');
  function box(parent, x, y, z, w, h, d, mat) {
    const obj = new pc.Entity('Exhibit furniture');
    obj.addComponent('render',{type:'box'});
    obj.render.meshInstances[0].material = mat;
    obj.setLocalScale(w,h,d);
    obj.setLocalPosition(x,y,z);
    parent.addChild(obj);
    return obj;
  }
  box(stage,0,-.022,0,1.56,.044,taskBench ? .78:.565,top);
  box(stage,0,-.059,0,1.54,.032,taskBench ? .755:.55,rim);
  for (const x of [-.725,.725]) for (const z of [-.22,.22]) box(stage,x,-.39,z,.049,.67,.049,leg);
  const observedTile = monitor ? material('#72c8a6') : tile;
  // Soft contact shading on the display pad, with no change to the scan.
  const shade = document.createElement('canvas');
  shade.width = shade.height = 128;
  const ctx = shade.getContext('2d');
  const gradient = ctx.createRadialGradient(64,64,10,64,64,64);
  gradient.addColorStop(0,'#00000094');
  gradient.addColorStop(.65,'#00000048');
  gradient.addColorStop(1,'#00000000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,128,128);
  const texture = new pc.Texture(app.graphicsDevice,{width:128,height:128});
  texture.setSource(shade);
  const shadow = material('#11251c');
  shadow.opacityMap = texture;
  shadow.opacityMapChannel = 'a';
  shadow.blendType = pc.BLEND_NORMAL;
  shadow.depthWrite = false;
  shadow.update();
  function refreshBounds(slot) {
    const rotation = slot.turntable.getRotation();
    const center = slot.turntable.getPosition();
    slot.record.spec.rotation_xyzw = [rotation.x,rotation.y,rotation.z,rotation.w];
    slot.record.spec.position_m = [center.x,center.y,center.z];
    state.viewRevision++;
  }
  function release(asset) {
    app.assets.remove(asset);
    asset.unload();
  }
  function clear() {
    generation++;
    hover(null);
    select(null);
    records.clear();
    for (const slot of slots) {
      slot.root.destroy();
      if (slot.asset) release(slot.asset);
    }
    slots = [];
    byId('markers').replaceChildren();
    byId('slots').replaceChildren();
  }
  async function load(slot) {
    const token = generation;
    const {item,turntable,record} = slot;
    const asset = new pc.Asset(item.id,'container',{url:url(item.id+'.glb')});
    app.assets.add(asset);
    slot.status = 'loading';
    panel();
    try {
      await new Promise((resolve,reject) => {
        asset.once('load',resolve);
        asset.once('error',reject);
        app.assets.load(asset);
      });
      if (token !== generation) { release(asset); return; }
      const model = asset.resource.instantiateRenderEntity();
      model.setLocalEulerAngles(item.tilt || 0,0,0);
      if(taskBench){
        // Use the original articulated carrier. The stock plate and its
        // children must not be visible in the empty display fixture.
        const prefix='bmg_clariostarplus__';
        const carrier=model.findByName(prefix+'plate_carrier');
        const plate=model.findByName(prefix+'microplate');
        if(!carrier||!plate)throw Error('Reader mesh mismatch');
        plate.enabled=false;
        slot.slide={carrier,rest:carrier.getLocalPosition().clone(),value:0,target:0};
      }
      // Compute bounds in an identity frame before attaching the display transform.
      app.root.addChild(model);
      const meshes = model.findComponents('render').flatMap(r => r.meshInstances);
      const bounds = meshes[0].aabb.clone();
      for (const mesh of meshes.slice(1)) bounds.add(mesh.aabb);
      const ext = bounds.halfExtents;
      const scale = Math.min((taskBench ? .316:.215)/Math.hypot(ext.x,ext.z),.232/ext.y);
      const c = bounds.center;
      model.reparent(turntable);
      model.setLocalScale(scale,scale,scale);
      model.setLocalPosition(-c.x*scale,(ext.y-c.y)*scale,-c.z*scale);
      const [x,h,z] = [ext.x*scale,ext.y*scale*2,ext.z*scale];
      record.spec.pick_bounds_y_up_m = [[-x,0,-z],[x,h,z]];
      const contact = new pc.Entity('Contact shade');
      turntable.addChild(contact);
      contact.addComponent('render',{type:'plane'});
      contact.render.meshInstances[0].material = shadow;
      contact.setLocalPosition(0,.0006,0);
      contact.setLocalScale(Math.min(.45,x*3.25),1,Math.min(.45,z*3.2));
      record.meshes = meshes;
      record.loaded = true;
      slot.asset = asset;
      slot.status = 'ready';
      refreshBounds(slot);
    } catch {
      release(asset);
      if (token !== generation) return;
      slot.status = 'error';
    }
    panel();
    markers();
    if(monitor && slots.every(s=>s.status!=='loading')) {
      parent.postMessage({type:'optics-ready',ok:slots.every(s=>s.status==='ready')},location.origin);
    }
  }
  function createSlot(item,i) {
    const root = new pc.Entity('Display ' + item.short);
    stage.addChild(root);
    root.setLocalPosition((i - (Math.min(count,items.length-page*count)-1)/2)*(taskBench ? .683:.505),0,0);
    root._labAssetId = idFor(item);
    const pad = box(root,0,.006,0,taskBench ? .65:.477,.012,taskBench ? .715:.487,tile);
    const turntable = new pc.Entity('Model turntable');
    root.addChild(turntable);
    turntable.setLocalPosition(0,.012,taskBench?-.101:0);
    turntable.setLocalEulerAngles(0, taskBench ? -9 : -14 - (item.yaw-30), 0);
    const record = {loaded:false,meshes:[],highlights:[],parent:root,spec:{
      id:idFor(item),name:{en:item.name,zh:item.name},external:item,
      pick_bounds_y_up_m:[[-.22,0,-.22],[.22,.1,.22]]
    }};
    const choose = () => {
      if (slot.status==='error') { void load(slot); return; }
      if (focused) overview();
      select(idFor(item),'exhibit');
    };
    const tab = makeButton(item.name,choose), marker = makeButton(item.name,choose);
    tab.append(image(item));
    marker.textContent = item.short;
    byId('slots').append(tab);
    byId('markers').append(marker);
    const slot = {root,item,pad,turntable,record,tab,marker,status:'loading',
      point:root.getWorldTransform().transformPoint(new pc.Vec3(0,.002,taskBench ? .363:.262))};
    records.set(idFor(item),record);
    refreshBounds(slot);
    return slot;
  }
  let markerView = '';
  function markers() {
    if (!active) return;
    const view = [generation,state.viewRevision,canvas.clientWidth,canvas.clientHeight,focused].join('/');
    if (markerView===view) return;
    markerView = view;
    for (const slot of slots) {
      const pos = camera.camera.worldToScreen(slot.point);
      const depth = camera.forward.dot(slot.point.clone().sub(camera.getPosition()));
      // Embedded benches have no bottom page bar. Keep both labels on
      // the visible front edge, including short desktop and phone views.
      const overview=monitor && state.preset==='exhibit';
      const bottom=canvas.clientHeight-(monitor?20:40);
      slot.marker.hidden = focused || depth <= 0 || pos.x < 12 || pos.x > canvas.clientWidth-12 ||
        pos.y < 10 || (!overview && pos.y > bottom);
      slot.marker.style.left = pos.x + 'px';
      slot.marker.style.top = Math.min(pos.y,bottom) + 'px';
    }
  }
  function overview() {
    focused = false;
    state.target.copy(stage.getPosition());
    state.target.y += .15;
    state.yaw = -Math.PI/4;
    state.pitch = taskBench ? .34 : monitor ? .405 : .485;
    const aspect = canvas.clientWidth / Math.max(canvas.clientHeight,1);
    state.distance = taskBench ? Math.max(.98,1.405/aspect+.39) : monitor ? Math.max(.92,1.57/aspect+.255) : Math.max(1.13,1.74/aspect+.25);
    state.preset = 'exhibit';
    canvas.dataset.view = 'exhibit';
    updateCamera(false);
    renderViewLabel();
    panel();
  }
  function focus(slot) {
    const {position_m, pick_bounds_y_up_m} = slot.record.spec;
    const [x,h,z] = pick_bounds_y_up_m[1];
    state.target.set(...position_m);
    state.target.y += h/2;
    state.yaw = -Math.PI/4;
    state.pitch = .29;
    state.distance = Math.max(.48,Math.hypot(x,h/2,z)*2.7) * Math.max(1,canvas.clientHeight/canvas.clientWidth);
    focused = true;
    updateCamera();
    panel();
  }
  function showPage(index, selectedId) {
    clear();
    page = ((index % pages)+pages)%pages;
    slots = items.slice(page*count,(page+1)*count).map(createSlot);
    overview();
    if (selectedId) select(selectedId,'exhibit');
    for (const slot of slots) void load(slot);
    panel();
  }
  function open(id) {
    const index = items.findIndex(item => item.id===id || item.ref===id);
    if (!active) {
      active = true;
      lights[0].intensity = .78;
      lights[1].intensity = .48;
      app.scene.ambientLight = new pc.Color(.6,.62,.65);
      stage.enabled = true;
      $('viewport').classList.add('exhibiting');
      byId('overlay').hidden = false;
      $('view-exhibit').setAttribute('aria-pressed','true');
    }
    const target = index < 0 ? page : Math.floor(index/count);
    const selectedId = index < 0 ? null : idFor(items[index]);
    if (!slots.length || page !== target) showPage(target,selectedId);
    else { overview(); select(selectedId,'exhibit'); }
    renderDetails();
    panel();
  }
  function close() {
    if (!active) return;
    active = false;
    delete canvas.dataset.exhibitReady;
    clear();
    lights.forEach((light,i)=>light.intensity=initialLight[i]);
    app.scene.ambientLight = ambient;
    stage.enabled = false;
    $('viewport').classList.remove('exhibiting');
    $('view-exhibit').setAttribute('aria-pressed','false');
    byId('overlay').hidden = true;
    byId('panel').hidden = true;
    $('registered-panel').hidden = false;
  }
  function results() {
    const q = byId('search').value.trim().toLowerCase();
    const entries = items.filter(i => [i.name,i.short,i.en,i.zh,i.id].join(' ').toLowerCase().includes(q));
    const list = byId('results');
    list.replaceChildren(...entries.map(item => {
      const b = makeButton(item.name+' · '+label(item),() => open(item.id));
      b.dataset.item = item.id;
      b.append(image(item),item.short);
      return b;
    }));
    if (!entries.length) list.textContent = text('No matching instruments','没有匹配的仪器');
    list.scrollTop = 0;
  }
  function panel() {
    if (!active) return;
    const chosen = current();
    byId('panel').hidden = !!state.selected && !chosen;
    $('registered-panel').hidden = !byId('panel').hidden;
    const slot = chosen || slots[0];
    if (!slot) return;
    const {item,status} = slot;
    const number = (page+1)+' / '+pages;
    byId('page').textContent = text('Set ','第 ')+number+text('',' 组');
    $('bench-selection').hidden = !chosen || status!=='ready';
    $('bench-name').textContent = item.short;
    $('bench-rotate').setAttribute('aria-label',text('Rotate model','转动模型'));
    $('bench-focus').textContent = focused ? text('Overview','全景') : text('Focus','聚焦');
    $('bench-number').textContent = number;
    byId('count').textContent = text(items.length+' entries',items.length+' 项');
    for (const s of slots) {
      const selected = s===chosen;
      for(const b of [s.marker,s.tab]) b.setAttribute('aria-pressed',String(selected));
      s.tab.dataset.status = s.status;
      const watched = activity[slots.indexOf(s)];
      s.pad.render.meshInstances[0].material = selected ? selectedTile : watched ? observedTile : tile;
      if(monitor) s.marker.dataset.observed = String(watched);
      s.marker.textContent = s.status === 'ready' ? (taskBench ? s.item.ref+' · '+(watched?text('Extended','已展开'):text('Closed','已收回')) : monitor ? ('D'+(slots.indexOf(s)+1)+' · '+['Pico','CLARIOstar','BioShake'][slots.indexOf(s)]) : s.item.short) : s.status === 'loading' ? text('Loading…','加载中…') : text('Retry','重试');
    }
    byId('name').textContent = item.name;
    byId('type').textContent = status==='error' ? text('Model unavailable','模型加载失败') : label(item);
    byId('actions').hidden = status==='error';
    byId('retry').hidden = status!=='error';
    for (const b of byId('actions').children) b.disabled = status!=='ready';
    byId('focus').textContent = focused ? text('Overview','全景') : text('Focus','聚焦');
    for (const b of byId('results').children) b.setAttribute('aria-pressed',String(b.dataset.item===chosen?.item.id));
    canvas.dataset.exhibitReady = String(slots.filter(s=>s.status==='ready').length);
  }
  function translate() {
    byId('search').placeholder = text('Model or type…','型号或设备类型…');
    for (const side of ['prev','next']) {
      const name = side==='prev'?text('Previous set','上一组'):text('Next set','下一组');
      for (const b of [byId(side),$('bench-'+side)]) b.setAttribute('aria-label',name);
    }
    byId('left').setAttribute('aria-label',text('Rotate instrument left','向左旋转仪器'));
    byId('right').setAttribute('aria-label',text('Rotate instrument right','向右旋转仪器'));
    results();
    panel();
  }
  byId('search').oninput = results;
  for (const [key,delta] of [['prev',-1],['next',1]]) {
    byId(key).onclick = $('bench-'+key).onclick = () => showPage(page+delta);
  }
  for (const [key,angle] of [['left',-30],['right',30]]) byId(key).onclick = () => {
    const slot = current() || slots[0];
    slot.turntable.rotateLocal(0,angle,0);
    refreshBounds(slot);
    select(idFor(slot.item),'exhibit');
  };
  byId('focus').onclick = () => {
    const slot = current() || slots[0];
    if (focused) overview();
    else { select(idFor(slot.item),'exhibit'); focus(slot); }
  };
  $('bench-rotate').onclick = () => byId('right').click();
  $('bench-focus').onclick = () => byId('focus').click();
  byId('retry').onclick = () => void load(current() || slots[0]);
  new ResizeObserver(()=>{if(active && state.preset==='exhibit')overview();}).observe(canvas);
  function move(slot,value) {
    const d=slot.slide;
    d.value=value;
    // The model's local -Y axis points out of the front slot. The stroke
    // below is a visual interpolation, not a calibrated physical distance.
    d.carrier.setLocalPosition(d.rest.x,d.rest.y-.195*value,d.rest.z);
    slot.marker.dataset.extension=value.toFixed(3);
  }
  function animate(){
    let changed=false;
    for(const slot of slots){
      const d=slot.slide;
      if(!d||d.value===d.target)continue;
      const t=Math.min(1,(performance.now()-d.started)/900);
      const ease=t*t*(3-2*t);
      move(slot,t===1?d.target:d.from+(d.target-d.from)*ease);
      changed=true;
    }
    return changed;
  }
  function observe(flags,index,transition=false) {
    if(!monitor || !active || flags?.length!==slots.length) return;
    activity = flags.map(flag=>flag===true);
    if(taskBench)slots.forEach((slot,i)=>{
      const d=slot.slide;
      if(!d)return;
      const target=Number(activity[i]);
      if(target!==d.target){
        d.from=d.value;d.target=target;d.started=performance.now();
      }
      if(!transition||matchMedia('(prefers-reduced-motion: reduce)').matches)move(slot,target);
    });
    select(slots[index] ? idFor(slots[index].item) : null,'clock');
    panel();
  }
  translate();
  return {open,close,overview,records,observe,animate,panel,markers,translate,get active(){return active;}};
}
