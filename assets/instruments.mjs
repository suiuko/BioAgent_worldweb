const $ = id => document.getElementById('instrument-' + id);
const choices = [...document.querySelectorAll('.library-switch button')];
const canvas = $('canvas');
const tr = (en, zh) => document.documentElement.lang.startsWith('zh') ? zh : en;
const version = new URL(import.meta.url).search;
const resource = file => new URL('./instruments/' + file + version, import.meta.url).href;
const pageSize = 12;
let matches = [], pageStart = -1;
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
  $('search').placeholder = tr('Search by name or type…','搜索仪器名称、型号或类型…');
  $('search').setAttribute('aria-label',tr('Find an instrument','查找仪器'));
  $('category').setAttribute('aria-label',tr('Category','分类'));
  $('category').options[0].textContent = tr('All categories','全部分类');
  catalog.categories.forEach((c,i) => $('category').options[i+1].textContent = tr(c.name_en,c.name_zh));
  $('matches').textContent = tr(matches.length + ' matches', '共 ' + matches.length + ' 项');
  $('clear').hidden = !$('search').value && !$('category').value;
  if (!matches.length) return;
  const item = matches[selected];
  $('name').textContent = item.name;
  $('type').textContent = tr(item.en, item.zh);
  $('help').textContent = tr(...labels[phase]);
  canvas.setAttribute('aria-label', item.name + tr(' · 3D model', ' · 三维模型'));
  const names = {'page-prev':['Previous page','上一页'],'page-next':['Next page','下一页'], in:['Zoom in','放大'], out:['Zoom out','缩小'], prev:['Previous model','上一个模型'], next:['Next model','下一个模型']};
  for (const [key, text] of Object.entries(names)) $(key).setAttribute('aria-label', tr(...text));
  [...$('picker').children].forEach((button, i) => {
    const model = matches[pageStart+i];
    button.title = model.name + ' · ' + tr(model.en, model.zh);
    button.setAttribute('aria-label', button.title);
  });
}
async function select(index) {
  const token = ++generation;
  const items = matches;
  selected = (index + items.length) % items.length;
  const item = items[selected];
  const start = Math.floor(selected/pageSize)*pageSize;
  if (pageStart !== start) {
    pageStart = start;
    $('picker').replaceChildren(...items.slice(start,start+pageSize).map((model, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      const img = new Image();
      img.src = resource(model.id + '.webp');
      img.alt = '';
      button.append(img, model.short);
      button.onclick = () => select(start + i);
      return button;
    }));
  }
  const pages = Math.ceil(items.length/pageSize);
  $('page-number').textContent = (start/pageSize + 1) + ' / ' + pages;
  $('page-number').parentElement.hidden = pages === 1;
  [...$('picker').children].forEach((b,i) => b.setAttribute('aria-pressed',String(start+i===selected)));
  $('index').textContent = String(selected + 1).padStart(2, '0') + ' / ' + items.length;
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
    $('category').replaceChildren(new Option('', ''), ...catalog.categories.map(c=>new Option('',c.id)));
    $('filters').hidden = false;
    $('status').hidden = true;
    filter();
  } catch {
    catalog = null;
    $('retry').hidden = false;
    describe();
  }
}
function filter() {
  const category = $('category').value;
  const q = $('search').value.toLowerCase().trim();
  matches = catalog.items.filter(item => (!category || category===item.category) &&
    [item.name,item.short,item.en,item.zh,item.id].join(' ').toLowerCase().includes(q));
  pageStart = -1;
  $('layout').hidden = !matches.length;
  if (matches.length) select(0);
  else { generation++; describe(); }
}
$('search').oninput = filter;
$('category').onchange = filter;
$('clear').onclick = () => { $('search').value = $('category').value = ''; filter(); };
$('page-prev').onclick = () => select(pageStart ? pageStart-pageSize : Math.floor((matches.length-1)/pageSize)*pageSize);
$('page-next').onclick = () => select(pageStart+pageSize >= matches.length ? 0 : pageStart+pageSize);
$('place').onclick = () => document.dispatchEvent(new CustomEvent('world-show-instrument',{detail:matches[selected].id}));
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
