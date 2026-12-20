let language = 'en';
try { language = localStorage.getItem('bioagent-world-language') === 'zh' ? 'zh' : 'en'; } catch {}
const languageToggle = document.querySelector('#language-toggle');
const heroVideo = document.querySelector('#hero-video');
const heroToggle = document.querySelector('#hero-play-toggle');
const demoVideos = [...document.querySelectorAll('.recording-frame video')];
const labOpen = document.querySelector('#lab-open');
const labWindow = document.querySelector('#lab-window');
const labMount = document.querySelector('#lab-frame-mount');
const labFullscreen = document.querySelector('#lab-fullscreen');
let labFrame = null;
let backbone = 0;
// Manuscript revision 2026-11-16, Table 1: successes out of 20, ordered as π0.5, Diffusion Policy, LingBot-VA.
const skills = [
  {"en":"Pick up the six-well plate lid","zh":"拿起六孔板盖","counts":[[19,18],[14,12],[17,17]]},
  {"en":"Pick up the centrifuge tube from the rack","zh":"从试管架拿起离心管","counts":[[18,16],[13,11],[17,15]]},
  {"en":"Place the centrifuge tube in the water bath","zh":"将离心管放入水浴锅","counts":[[15,14],[10,8],[14,14]]},
  {"en":"Retrieve the centrifuge tube from the water bath","zh":"从水浴锅取出离心管","counts":[[18,17],[10,9],[16,13]]},
  {"en":"Return the centrifuge tube to the rack","zh":"将离心管放回试管架","counts":[[16,16],[9,8],[17,15]]},
  {"en":"Uncap the centrifuge tube","zh":"打开离心管盖","counts":[[15,14],[9,7],[14,12]]},
  {"en":"Aspirate liquid from the centrifuge tube","zh":"从离心管吸取液体","counts":[[20,20],[16,16],[20,19]]},
  {"en":"Dispense liquid into the six-well plate","zh":"向六孔板分装液体","counts":[[19,16],[9,8],[17,16]]},
  {"en":"Recap the centrifuge tube","zh":"重新盖上离心管盖","counts":[[12,11],[6,4],[13,10]]},
  {"en":"Grasp the plate lid from the table","zh":"从桌面抓取板盖","counts":[[19,17],[12,11],[17,16]]},
  {"en":"Place the lid on the six-well plate","zh":"将板盖放回六孔板","counts":[[9,7],[3,3],[10,9]]}
];
function renderSkills() {
  const rows = skills.map((skill, index) => {
    const row = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row'; name.textContent = `${String(index + 1).padStart(2,'0')}  ${skill[language]}`; row.append(name);
    skill.counts[backbone].forEach((count, source) => {
      const cell = document.createElement('td');
      if (source === 1) cell.className = 'accent-cell';
      cell.textContent = `${count}/20 (${count * 5}%)`; row.append(cell);
    });
    return row;
  });
  document.querySelector('#skill-table-body').replaceChildren(...rows);
}
function updatePlayButton() {
  heroToggle.innerHTML = `<span aria-hidden="true">${heroVideo.paused ? '▶' : 'Ⅱ'}</span>`;
  heroToggle.setAttribute('aria-label', language === 'zh' ? (heroVideo.paused ? '播放概览视频' : '暂停概览视频') : (heroVideo.paused ? 'Play overview video' : 'Pause overview video'));
}
function setLanguage(next) {
  language = next;
  document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en';
  document.querySelectorAll('[data-en][data-zh]').forEach(el => el.textContent = el.dataset[next]);
  languageToggle.textContent = next === 'en' ? '中文' : 'EN';
  languageToggle.setAttribute('aria-label', next === 'en' ? 'Switch to Chinese' : '切换到英文');
  document.title = next === 'en' ? 'BioAgent-world — Interactive Digital Twins for Scalable Robot Skill Learning' : 'BioAgent-world — 用于规模化机器人技能学习的可交互数字孪生';
  try { localStorage.setItem('bioagent-world-language', next); } catch {}
  if (labFrame) {
    labFrame.title = next === 'zh' ? '可交互的 3D 实验室' : 'Interactive 3D laboratory';
    labFrame.contentWindow?.postMessage({type:'bioagent:language',language:next}, location.origin);
  }
  renderSkills(); updatePlayButton();
  document.dispatchEvent(new CustomEvent("world-language", {detail: next}));
}
function openLab({scroll = false} = {}) {
  if (labFrame) return;
  if (scroll) { heroVideo.pause(); demoVideos.forEach(video => video.pause()); }
  labOpen.hidden = true; labOpen.setAttribute('aria-expanded','true'); labWindow.hidden = false;
  labFrame = document.createElement('iframe');
  labFrame.id = 'lab-frame'; labFrame.className = 'lab-frame';
  labFrame.title = language === 'zh' ? '可交互的 3D 实验室' : 'Interactive 3D laboratory';
  labFrame.allow = 'fullscreen'; labFrame.allowFullscreen = true;
  labFrame.loading = scroll ? 'eager' : 'lazy';
  const url = new URL('scene/',location.href); url.searchParams.set('embedded','1'); url.searchParams.set('lang',language);
  url.searchParams.set('v','__LAB_VIEWER_VERSION__');
  labFrame.src = url.href;
  labFrame.addEventListener('load', () => labFrame?.contentWindow?.postMessage({type:'bioagent:language',language},location.origin));
  labFrame.addEventListener('load', () => {
    const id = labFrame?.dataset.requestedDisplay;
    if (id) labFrame.contentWindow.postMessage({type:'bioagent:display', id}, location.origin);
  });
  labMount.replaceChildren(labFrame);
  if (scroll) labWindow.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
}
labOpen.addEventListener('click', () => openLab({scroll:true}));
document.querySelector('#lab-close').addEventListener('click', async () => {
  if (document.fullscreenElement === labWindow) await document.exitFullscreen();
  labFrame?.remove(); labFrame = null;
  labWindow.hidden = true; labOpen.hidden = false; labOpen.setAttribute('aria-expanded','false');
  labOpen.focus({preventScroll:true});
});
labFullscreen.hidden = !document.fullscreenEnabled;
labFullscreen.addEventListener('click', async () => {
  try { if (document.fullscreenElement === labWindow) await document.exitFullscreen(); else await labWindow.requestFullscreen(); } catch {}
});
document.addEventListener('fullscreenchange', () => {
  const label = labFullscreen.querySelector('[data-en]');
  label.dataset.en = document.fullscreenElement === labWindow ? 'Exit full screen' : 'Full screen';
  label.dataset.zh = document.fullscreenElement === labWindow ? '退出全屏' : '全屏浏览';
  label.textContent = label.dataset[language];
});
languageToggle.addEventListener('click', () => setLanguage(language === 'en' ? 'zh' : 'en'));
heroToggle.addEventListener('click', async () => {
  if (heroVideo.paused) { try { await heroVideo.play(); } catch {} } else heroVideo.pause();
  updatePlayButton();
});
heroVideo.addEventListener('play', updatePlayButton);
heroVideo.addEventListener('pause', updatePlayButton);
if (matchMedia('(prefers-reduced-motion: reduce)').matches) { heroVideo.autoplay = false; heroVideo.pause(); }
demoVideos.forEach(video => video.addEventListener('play', () => {
  heroVideo.pause();
  demoVideos.filter(other => other !== video).forEach(other => other.pause());
}));
const tabs = [...document.querySelectorAll('[data-backbone]')];
function selectBackbone(tab, focus = false) {
  backbone = Number(tab.dataset.backbone);
  tabs.forEach(item => { item.setAttribute('aria-selected', String(item === tab)); item.tabIndex = item === tab ? 0 : -1; });
  document.querySelector('#skill-table-panel').setAttribute('aria-labelledby', tab.id);
  renderSkills(); if (focus) tab.focus();
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectBackbone(tab));
  tab.addEventListener('keydown', event => {
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next !== undefined) { event.preventDefault(); selectBackbone(tabs[next], true); }
  });
});
setLanguage(language);
openLab();

// The catalog and the embedded lab share only a public model identifier.
document.addEventListener('world-show-instrument', event => {
  const id = event.detail;
  if (typeof id !== 'string' || !/^[a-z0-9_]+$/.test(id)) return;
  if (!labFrame) openLab({scroll:true});
  labFrame.loading = 'eager';
  labFrame.contentWindow?.postMessage({type:'bioagent:display',id}, location.origin);
  labFrame.dataset.requestedDisplay = id;
  labWindow.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant':'smooth',block:'center'});
});
