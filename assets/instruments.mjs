const $ = id => document.getElementById('instrument-' + id);
const choices = [...document.querySelectorAll('.library-switch button')];
const canvas = $('canvas');
const tr = (en, zh) => document.documentElement.lang.startsWith('zh') ? zh : en;
const version = new URL(import.meta.url).search;
const resource = file => new URL('./instruments/' + file + version, import.meta.url).href;
let catalog, viewer, selected = 0, generation = 0, phase = 'loading';
const labels = {
  loading: ['Loading 3D model…', '正在加载三维模型…'],
  interactive: ['Drag or use the arrow keys to rotate.', '拖动或按方向键旋转模型。'],
  poster: ['Showing a still preview. Select the model again to retry 3D.', '当前显示静态预览，重新选择可重试加载三维模型。']
};
function describe() {
  if (!catalog) {
    if (!$('retry').hidden) $('status').textContent = tr('Could not load the catalog.', '暂时无法加载模型列表。');
    return;
  }
  const item = catalog.items[selected];
  $('name').textContent = item.name;
  $('type').textContent = tr(item.en, item.zh);
  $('help').textContent = tr(...labels[phase]);
  canvas.setAttribute('aria-label', item.name + tr(' · 3D model', ' · 三维模型'));
  const names = {in:['Zoom in','放大'], out:['Zoom out','缩小'], prev:['Previous model','上一个模型'], next:['Next model','下一个模型']};
  for (const [key, text] of Object.entries(names)) $(key).setAttribute('aria-label', tr(...text));
  [...$('picker').children].forEach((button, i) => {
    const model = catalog.items[i];
    button.title = model.name + ' · ' + tr(model.en, model.zh);
    button.setAttribute('aria-label', button.title);
  });
}
async function select(index) {
  const token = ++generation;
  const {items, labdojo} = catalog;
  selected = (index + items.length) % items.length;
  const item = items[selected];
  [...$('picker').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === selected)));
  $('index').textContent = String(selected + 1).padStart(2, '0') + ' / ' + items.length;
  $('source').href = 'https://github.com/LabDojo/LabDojo/blob/' + labdojo + '/labdojo/panel/models/' + item.id + '.glb';
  $('source').hidden = false;
  $('poster').src = resource(item.id + '.webp');
  $('poster').alt = item.name;
  $('poster').hidden = false;
  $('tools').hidden = true;
  canvas.removeAttribute('data-ready');
  phase = 'loading';
  describe();
  try {
    if (!viewer) {
      const {createViewer} = await import('./instrument-viewer.mjs' + version);
      if (token !== generation) return;
      viewer = createViewer(canvas);
    }
    if (!await viewer.show(item) || token !== generation) return;
    $('poster').hidden = true;
    $('tools').hidden = false;
    canvas.setAttribute('data-ready', item.id);
    phase = 'interactive';
  } catch {
    if (token !== generation) return;
    phase = 'poster';
  }
  describe();
}
async function start() {
  $('retry').hidden = true;
  $('status').textContent = tr('Loading instruments…', '正在加载仪器…');
  try {
    const res = await fetch(resource('catalog.json'));
    if (!res.ok) throw new Error('Catalog unavailable');
    catalog = await res.json();
    $('picker').replaceChildren(...catalog.items.map((item, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      const img = new Image();
      img.src = resource(item.id + '.webp');
      img.alt = '';
      button.append(img, item.short);
      button.onclick = () => select(i);
      return button;
    }));
    $('status').hidden = true;
    $('layout').hidden = false;
    select(0);
  } catch {
    catalog = null;
    $('retry').hidden = false;
    describe();
  }
}
$('prev').onclick = () => select(selected - 1);
$('next').onclick = () => select(selected + 1);
$('out').onclick = () => viewer.magnify(1/1.2);
$('in').onclick = () => viewer.magnify(1.2);
$('reset').onclick = () => viewer.reset();
$('retry').onclick = start;
document.addEventListener('world-language', describe);
for (const choice of choices) choice.onclick = () => {
  for (const button of choices) {
    button.setAttribute('aria-pressed', String(choice === button));
    document.getElementById(button.getAttribute('aria-controls')).hidden = choice !== button;
  }
};
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    start();
  }, {rootMargin:'300px'});
  observer.observe($('library'));
} else start();
