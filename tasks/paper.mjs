import {makeCase,roles,branch} from './case.mjs';

const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const embedded=params.get('embed')==='paper'&&parent!==window;
if(embedded){
  document.documentElement.classList.add('paper-embed');
  const resize=new ResizeObserver(()=>{
    parent.postMessage({type:'bioagent:paper-height',height:Math.ceil(document.querySelector('main').getBoundingClientRect().height)+4},location.origin);
  });
  resize.observe(document.querySelector('main'));
}
let lang=params.get('lang');
if(!['en','zh'].includes(lang)){
  try{lang=localStorage.getItem('bioagent-world-language');}catch{}
  if(lang!=='zh')lang='en';
}
const tr=(en,zh)=>lang==='zh'?zh:en;
const tag=(kind,cls='',text='')=>{
  const item=document.createElement(kind);
  item.className=cls;item.textContent=text;return item;
};
const pad=n=>String(n).padStart(2,'0');
let reuse=params.get('path')==='reuse',parts=makeCase(reuse),at=0,playing=false,timer=0,focusCrop=null;
const queryStep=parts.findIndex(s=>s.id===params.get('role'));
if(queryStep>=0)at=queryStep;
else if(reuse)at=2;
const icons={
  lead:'M12 3 4 7l8 4 8-4-8-4ZM4 12l8 4 8-4M4 17l8 4 8-4',
  analyze:'M14 3H5v18h10M14 3v5h5l-5-5ZM19 8v3M8 9h3M8 13h2M8 17h2M20 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM19 19l3 3',
  plan:'M4 6h5a4 4 0 0 1 4 4v4a4 4 0 0 0 4 4h3M13 12a6 6 0 0 1 6-6h1M18 3l3 3-3 3M18 15l3 3-3 3M3 4h3v4H3Z',
  teach:'M7 8a5 5 0 1 0 10 0A5 5 0 0 0 7 8ZM4 21a8 6 0 0 1 16 0',
  learn:'M3 4h7a3 3 0 0 1 2 2v15a4 4 0 0 0-3-2H3ZM21 4h-7a3 3 0 0 0-2 2v15a4 4 0 0 1 3-2h6Z',
  observe:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12ZM8.7 12a3.3 3.3 0 1 0 6.6 0 3.3 3.3 0 1 0-6.6 0',
  execute:'M5 3v18l15-9Z',
  monitor:'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0M8 12l3 3 5-6',
  notebook:'M6 3h14v18H6ZM3 7h5M3 12h5M3 17h5M11 8h5M11 12h5'
};
const svgNS='http://www.w3.org/2000/svg';
function icon(id){
  const svg=document.createElementNS(svgNS,'svg');
  const path=document.createElementNS(svgNS,'path');path.setAttribute('d',icons[id]);
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.append(path);return svg;
}
const video=$('research');
video.preload='auto';video.load();
function selectFrame(){
  const s=parts[at],zoom=focusCrop??!!s.crop;
  $('screen').classList.toggle('detail',zoom);
  $('zoom-film').hidden=!s.crop;
  $('zoom-film').textContent=zoom?tr('Full frame','完整画面'):tr('Robot view','机器人视角');
  const [a,b]=s.clip;
  $('clip-label').textContent='00:'+pad(Math.floor(a))+' – 00:'+pad(Math.ceil(b));
  video.pause();video.currentTime=a;
  $('scene-caption').textContent=tr(...({
    lead:['Independent execution after learning','学习完成后，机器人独立执行'],
    analyze:['The reviewed requirement defines the expected outcome.','研究人员确认操作需求和预期结果'],
    plan:reuse?['The registered skill is available for the next task.','上轮登记的技能可供本轮任务调用']:['The planner identifies the missing capability.','规划 Agent 定位技能缺口'],
    teach:['The operator demonstrates the missing skill.','研究人员提供针对性的操作示范'],
    learn:['Accepted data connects the offline update to validation.','示范记录进入离线更新与执行验证'],
    observe:['Scene at the start of autonomous execution','自主执行开始时的现场画面'],
    execute:['The robot performs the newly learned skill.','机器人独立完成所学技能'],
    monitor:['The final scene provides evidence for verification.','执行后的画面为核验提供依据'],
    notebook:['The skill record connects the requirement and its evidence.','技能记录把任务需求、观测与结果关联起来']
  })[s.id]);
  if(playing)playClip();
}
function playClip(){
  const s=parts[at];
  if(video.currentTime>=s.clip[1]-.04||video.currentTime<s.clip[0]-.12)video.currentTime=s.clip[0];
  video.playbackRate=Math.max(.55,Math.min(1,(s.clip[1]-s.clip[0])/Number($('case-speed').value)));
  video.play().catch(()=>{});
}
let frameCheck=0;
function limitClip(){
  if(video.currentTime>=parts[at].clip[1]&&!video.paused)video.pause();
  if(!video.paused)frameCheck=requestAnimationFrame(limitClip);
}
video.addEventListener('play',()=>{cancelAnimationFrame(frameCheck);limitClip();});
video.addEventListener('pause',()=>cancelAnimationFrame(frameCheck));
$('part-play').onclick=()=>{stop();video.currentTime=parts[at].clip[0];playClip();};
$('zoom-film').onclick=()=>{focusCrop=!(focusCrop??parts[at].crop);selectFrame();};
$('original-film').onclick=()=>{
  stop();const modal=$('clip-modal'),movie=modal.querySelector('video');
  modal.showModal();movie.currentTime=0;movie.play().catch(()=>{});
};
$('close-film').onclick=()=>$('clip-modal').close();
$('clip-modal').onclose=()=>$('clip-modal').querySelector('video').pause();
const knot=id=>$('agent-'+id);
function lines(){
  const group=$('case-links').querySelector('g');group.replaceChildren();
  if(!knot('lead'))return;
  const net=$('case-net').getBoundingClientRect();
  const pos=id=>{
    const r=knot(id).getBoundingClientRect();
    return {x:r.left+r.width/2-net.left,y:r.top+r.height/2-net.top,w:r.width,h:r.height};
  };
  const edge=(a,b,ghost=false)=>{
    const s=pos(a),t=pos(b),vertical=Math.abs(s.x-t.x)<10;
    const compact=matchMedia('(max-width:760px)').matches;
    let d;
    if(vertical||compact&&Math.abs(s.y-t.y)>20){
      const v=Math.sign(t.y-s.y),y1=s.y+v*(s.h/2+2),y2=t.y-v*(t.h/2+4);
      d='M '+s.x+' '+y1+' C '+s.x+' '+(y1+y2)/2+' '+t.x+' '+(y1+y2)/2+' '+t.x+' '+y2;
    }else{
      const dir=Math.sign(t.x-s.x);
      d='M '+(s.x+dir*(s.w/2+1))+' '+s.y+' L '+(t.x-dir*(t.w/2+4))+' '+t.y;
    }
    const to=parts.findIndex(x=>x.id===b);
    const p=document.createElementNS(svgNS,'path');p.setAttribute('d',d);
    const style=ghost?'ghost':to===at?'incoming':to===at+1?'outgoing':to<at?'travelled':'';
    p.setAttribute('class',style);group.append(p);
  };
  for(let i=1;i<parts.length;i++)edge(parts[i-1].id,parts[i].id);
  if(!reuse&&!matchMedia('(max-width:760px)').matches)edge('plan','observe',true);
}
new ResizeObserver(lines).observe($('case-net'));
function map(){
  $('case-net').classList.toggle('reuse',reuse);
  const target=$('case-nodes');target.replaceChildren();
  const columns={lead:1,analyze:2,plan:3,teach:3,learn:4,observe:4,execute:5,monitor:6,notebook:7};
  parts.forEach((s,i)=>{
    const b=tag('button','case-node');b.type='button';b.id='agent-'+s.id;
    b.style.setProperty('--col',columns[s.id]);b.style.setProperty('--row',branch.includes(s.id)?2:1);
    b.classList.toggle('side-role',branch.includes(s.id));
    b.append(icon(s.icon),tag('span','',tr(...s.short)));
    b.setAttribute('aria-label',pad(i+1)+' · '+tr(...s.name)+' · '+tr(...s.function));
    b.addEventListener('click',()=>go(i));target.append(b);
  });
  $('case-branch').textContent=reuse?tr('Skill matched · Direct reuse','技能命中 · 直接复用'):tr('Skill gap · Teaching path','技能缺口 · 进入示教');

  $('case-seek').max=parts.length-1;
  $('learn-route').setAttribute('aria-pressed',String(!reuse));
  $('reuse-route').setAttribute('aria-pressed',String(reuse));
  $('case-note').textContent=tr('Select a role to inspect its work, then follow the handoff. Roles illustrate the paper’s method using footage from 03:20–03:44 of the project film.','点击角色查看分工，点击交接卡跟随下一步。各角色按论文方法划分，画面选自项目视频 03:20–03:44。');
  $('case-history').replaceChildren(...parts.map((s,i)=>{
    const b=tag('button','');b.onclick=()=>{go(i);$('case-net').scrollIntoView({block:'start'});};
    b.append(tag('span','',pad(i+1)),tag('strong','',tr(...s.name)),tag('span','',tr(...s.result)),
      tag('span','',s.next?'→ '+tr(...roles[s.next].name):tr('Filed','归档')));
    return b;
  }));
  $('journal-label').textContent=parts.length+tr(' stages',' 个环节');
}
function draw(){
  const s=parts[at];
  parts.forEach((part,i)=>{
    const b=knot(part.id);
    b.setAttribute('aria-pressed',String(i===at));
    b.classList.toggle('visited',i<at);
    $('case-history').children[i].classList.toggle('selected',i===at);
  });
  const library=reuse
    ? (at<2?tr('Skill registered in the previous task','上轮技能已登记'):tr('Previous skill matched','已匹配上轮技能'))
    : (at<2?tr('Awaiting a requirement','等待需求确认'):at<4?tr('Teaching requested','已发起示教请求'):tr('Skill validated and registered','技能已验证并登记'));
  $('case-legend').textContent=tr('Skill library · ','技能库 · ')+library;
  $('role-heading').textContent=tr(...s.name);
  showPhase(playing?'receive':'inspect');
  $('role-icon').replaceChildren(icon(s.icon));
  $('case-step').textContent=pad(at+1)+' / '+pad(parts.length);
  $('sender').textContent=s.from?tr('From ','来自 ')+tr(...roles[s.from].name):tr('Task input','任务输入');
  $('received-item').textContent=tr(...s.received);
  $('role-question').textContent=tr(...s.title);$('role-action').textContent=tr(...s.detail);
  $('role-facts').replaceChildren(...s.facts.map(([key,value])=>{
    const item=tag('div');item.append(tag('span','',tr(...key)),tag('b','',tr(...value)));return item;
  }));
  $('handoff-label').textContent=s.next==='notebook'?tr('Lead agent → Experiment notebook','交回主 Agent · 写入实验笔记')
    :s.next?tr('Hand off to ','交给 ')+tr(...roles[s.next].name)
    :reuse?tr('Return to the first encounter','回看首次学习'):tr('Try the next task with this skill','带着这项技能进入下一轮');
  $('handoff-value').textContent=tr(...s.result);
  $('case-seek').value=at;
  $('case-seek').setAttribute('aria-valuetext',tr(...s.name));
  $('case-count').textContent=pad(at+1)+' / '+pad(parts.length);
  $('case-prev').disabled=at===0;$('case-next').disabled=at===parts.length-1;
  $('case-play').textContent=playing?tr('Ⅱ  Pause','Ⅱ  暂停'):at===parts.length-1?tr('↻  Replay','↻  重新播放'):at===0?tr('▶  Play walkthrough','▶  播放流程'):tr('▶  Continue','▶  继续播放');
  lines();
}
// Reading cues for each card. Its whole contents remain visible at every phase.
let workTimer,sendTimer;
function showPhase(phase){
  const s=parts[at];
  $('paper').dataset.phase=phase;
  $('role-phase').textContent=phase==='receive'?tr('Receiving','接收任务')
    :phase==='send'?(s.next?tr('Handing off','交付结果'):tr('Filed','已归档'))
    :tr(...s.function);
}
function clearSchedule(){
  clearTimeout(timer);clearTimeout(workTimer);clearTimeout(sendTimer);
}
function stop(){
  playing=false;clearSchedule();video.pause();draw();
}
function schedule(){
  clearSchedule();
  const duration=Number($('case-speed').value)*1000;
  showPhase('receive');
  workTimer=setTimeout(()=>showPhase('work'),duration*.2);
  sendTimer=setTimeout(()=>showPhase('send'),duration*.74);
  timer=setTimeout(()=>{
    if(at===parts.length-1){stop();return;}
    at++;focusCrop=null;draw();selectFrame();updateURL();schedule();
  },duration);
}
function go(i){
  clearSchedule();playing=false;at=Math.min(Math.max(0,i),parts.length-1);
  focusCrop=null;draw();selectFrame();updateURL();
}
function changeRoute(next){
  reuse=next;parts=makeCase(reuse);
  map();go(parts.findIndex(s=>s.id==='plan'));
}
function updateURL(){
  if(embedded)return;
  const url=new URL(location.href);
  url.searchParams.set('lang',lang);
  url.searchParams.set('role',parts[at].id);
  if(reuse)url.searchParams.set('path','reuse');else url.searchParams.delete('path');
  history.replaceState(null,'',url);
}
$('learn-route').onclick=()=>changeRoute(false);
$('reuse-route').onclick=()=>changeRoute(true);
$('case-prev').onclick=()=>go(at-1);
$('case-next').onclick=()=>go(at+1);
$('case-seek').oninput=e=>go(Number(e.target.value));
$('handoff').onclick=()=>at<parts.length-1?go(at+1):changeRoute(!reuse);
$('case-play').onclick=()=>{
  if(playing)return stop();
  if(at===parts.length-1)go(0);
  playing=true;draw();playClip();schedule();
};
$('case-speed').onchange=()=>{if(playing){playClip();schedule();}};
function translate(){
  document.documentElement.lang=lang==='zh'?'zh-CN':'en';
  document.title=tr('BioAgent · How a new skill is learned','BioAgent · 从技能缺口到自主执行');
  document.querySelectorAll('[data-en][data-zh]').forEach(el=>el.textContent=el.dataset[lang]);
  $('lang').textContent=tr('中文','EN');
  $('case-link').href='./?lang='+lang;

  $('lab-link').href='?view=lab&lang='+lang;
  document.querySelector('a.back').href='../replay/?lang='+lang;
  if(document.documentElement.dataset.localReview)document.querySelector('a.brand').href='https://suiuko.github.io/BioAgent_worldweb/#lab-window';
  for(const [id,en,zh] of [['case-prev','Previous role','上一角色'],['case-next','Next role','下一角色'],['case-speed','Pace','讲解速度'],['case-seek','Walkthrough position','流程进度'],['close-film','Close','关闭']])$(id).setAttribute('aria-label',tr(en,zh));
  map();go(at);
}
$('lang').onclick=()=>{
  lang=lang==='zh'?'en':'zh';
  try{localStorage.setItem('bioagent-world-language',lang);}catch{}
  translate();
};
translate();

document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();$('clip-modal').querySelector('video').pause();}});
if(embedded&&'IntersectionObserver' in window){
  new IntersectionObserver(entries=>{
    if(!entries[0].isIntersecting&&playing)stop();
  }).observe($('paper'));
}
