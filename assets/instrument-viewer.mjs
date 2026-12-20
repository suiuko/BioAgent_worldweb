// Display only. No simulation, hardware, or device state is attached to these meshes.
import * as pc from '../scene/vendor/playcanvas-2.24.0.min.mjs';

export function createViewer(canvas, capture = false) {
  const app = new pc.Application(canvas, {graphicsDeviceOptions: {
    deviceTypes: ['webgl2'], antialias: true, alpha: true, preserveDrawingBuffer: capture
  }});
  app.graphicsDevice.maxPixelRatio = Math.min(devicePixelRatio || 1, 2);
  app.setCanvasFillMode(pc.FILLMODE_NONE);
  app.setCanvasResolution(pc.RESOLUTION_AUTO);
  app.autoRender = false;
  app.scene.ambientLight = new pc.Color(.56, .58, .62);
  const camera = new pc.Entity('Camera');
  camera.addComponent('camera', {clearColor: new pc.Color(0, 0, 0, 0), fov: 30});
  camera.camera.toneMapping = pc.TONEMAP_NONE;
  app.root.addChild(camera);
  for (const [pitch, yaw, intensity] of [[48, -32, .82], [35, 112, .39], [70, 185, .22]]) {
    const lamp = new pc.Entity('Studio light');
    lamp.addComponent('light', {type: 'directional', intensity, castShadows: false});
    lamp.setEulerAngles(pitch, yaw, 0);
    app.root.addChild(lamp);
  }
  let current, generation = 0, yaw, pitch, zoom, aspect = 1;
  const rad = Math.PI / 180;
  function draw() {
    if (!current) return;
    const {center, distance} = current;
    const d = distance / zoom, h = d * Math.cos(pitch * rad);
    camera.setPosition(center.x + h * Math.sin(yaw * rad), center.y + d * Math.sin(pitch * rad), center.z + h * Math.cos(yaw * rad));
    camera.lookAt(center);
    app.renderNextFrame = true;
  }
  function fit() {
    if (!current) return;
    const {box, model} = current;
    // Project the bounding box at the initial angle, keeping the same scale during orbit.
    const a = model.yaw * rad, b = model.pitch * rad, extent = box.halfExtents;
    const width = Math.abs(extent.x * Math.cos(a)) + Math.abs(extent.z * Math.sin(a));
    const depth = Math.abs(extent.x * Math.sin(a)) + Math.abs(extent.z * Math.cos(a));
    const height = extent.y * Math.cos(b) + depth * Math.sin(b);
    const margin = Math.max(width / aspect, height) / Math.tan(15 * rad);
    current.distance = margin + depth * Math.cos(b) + extent.y * Math.sin(b);
    camera.camera.nearClip = current.distance * .005;
    camera.camera.farClip = current.distance * 4;
    draw();
  }
  function resize() {
    const {width, height} = canvas.parentElement.getBoundingClientRect();
    if (width < 1 || height < 1) return;
    aspect = width / height;
    app.resizeCanvas(Math.round(width), Math.round(height));
    canvas.style.width = canvas.style.height = '100%';
    fit();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas.parentElement);
  resize();
  app.start();
  function release(item) {
    if (!item) return;
    item.entity?.destroy();
    app.assets.remove(item.asset);
    item.asset.unload();
  }
  function reset() {
    if (!current) return;
    yaw = current.model.yaw;
    pitch = current.model.pitch;
    zoom = 1;
    draw();
  }
  async function show(model) {
    const token = ++generation;
    const url = new URL('./instruments/' + model.id + '.glb', import.meta.url).href;
    const asset = new pc.Asset(model.id, 'container', {url});
    app.assets.add(asset);
    const next = {model, asset};
    try {
      await new Promise((resolve, reject) => {
        asset.once('load', resolve);
        asset.once('error', reject);
        app.assets.load(asset);
      });
      if (token !== generation) { release(next); return false; }
      const entity = next.entity = asset.resource.instantiateRenderEntity();
      app.root.addChild(entity);
      if (model.tilt) entity.setLocalEulerAngles(model.tilt, 0, 0);
      const meshes = entity.findComponents('render').flatMap(r => r.meshInstances);
      const box = next.box = meshes[0].aabb.clone();
      for (const mesh of meshes.slice(1)) box.add(mesh.aabb);
      next.center = box.center.clone();
      release(current);
      current = next;
      ({yaw, pitch} = model);
      zoom = 1;
      fit();
      await new Promise(resolve => app.once('frameend', resolve));
      return token === generation;
    } catch (error) {
      if (next !== current) release(next);
      throw error;
    }
  }
  function orbit(x, y) {
    yaw += x;
    pitch = Math.max(-80, Math.min(85, pitch + y));
    draw();
  }
  function magnify(factor) {
    zoom = Math.max(.65, Math.min(2.6, zoom * factor));
    draw();
  }
  let drag;
  canvas.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e;
  };
  canvas.onpointermove = e => {
    if (drag?.pointerId !== e.pointerId) return;
    orbit((drag.clientX - e.clientX) * .45, (e.clientY - drag.clientY) * .38);
    drag = e;
  };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.onkeydown = e => {
    const move = {ArrowLeft: [-12,0], ArrowRight: [12,0], ArrowUp: [0,8], ArrowDown: [0,-8]}[e.key];
    if (move) orbit(...move);
    else if (e.key === 'Home') reset();
    else if (['-', '+', '='].includes(e.key)) magnify(e.key === '-' ? 1/1.2 : 1.2);
    else return;
    e.preventDefault();
  };
  return {show, reset, magnify};
}
