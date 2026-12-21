import {checkpoints,pad,sid,journal,snapshot,latest,layout,delay,verified} from './engine.mjs';
import {runBrowser,chooseFeed} from './browser.mjs';

const $ = id=>document.getElementById(id);
const make=(tag,cls,label)=>{
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(label!==undefined)e.textContent=label;
  return e;
};
const local=document.documentElement.dataset.localReview==='true';
const params=new URLSearchParams(location.search);
let lang=params.get('lang');
if(!['zh','en'].includes(lang)){
  try{lang=localStorage.getItem('bioagent-world-language');}catch{}
  if(!['zh','en'].includes(lang))lang='en';
}
const tr=(en,zh)=>lang==='zh'?zh:en;
const phases={
  reading:['Observing','观察中'],planning:['Planning','规划中'],dispatching:['Assigning','分配中'],replanning:['Rechecking','追加审阅'],
  listening:['Waiting','等待报告'],routing:['Routing','转发中'],receiving:['Receiving','接收中'],waiting:['Waiting','等待输入'],
  ready:['Ready','输入就绪'],queued:['Queued','已创建'],running:['Working','审阅中'],reported:['Reported','已回传'],
  merging:['Merging','汇总中'],done:['Complete','已完成'],partial:['Partial','部分完成'],error:['Error','出错'],
  refused:['Out of scope','超出范围'],skip:['Skipped','已跳过'],fail:['Failed','失败'],cancel:['Stopped','已停止']
};
const kinds={
  frame:['Station update','设备更新'],begin:['Review starts','开始审阅'],plan:['Choose the team','制定分工'],assign:['Create agent','创建角色'],
  start:['Start review','开始核对'],handoff:['Forward report','转交报告'],reply:['Return report','回传报告'],progress:['Activity report','活动报告'],
  merge:['Merge reports','汇总报告'],replan:['Request another check','追加复核'],done:['Summary','最终摘要'],...Object.fromEntries(['partial','error','refused','skip','fail','cancel'].map(k=>[k,phases[k]]))
};
kinds.done=['Summary','最终摘要'];
const devices=['ImageXpress Pico','CLARIOstar Plus','BioShake 3000'];
const stationRefs=['rgb_imager','absorbance_reader','plate_shaker'];
const roles=['Pico','CLARIOstar','BioShake'];
const label=id=>id==='main'?tr('Lead','主 Agent'):id.toUpperCase();
const title=e=>tr(...kinds[e.kind]);
const asTime=ms=>(ms/1000).toFixed(3)+' s';
const button=(word,fun,hint='')=>{
  const e=make('button','',word);e.type='button';e.onclick=fun;
  if(hint){e.title=hint;e.setAttribute('aria-label',hint);}
  return e;
};
const showPressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
let backAt=-1,previousRun=null;
let data,recording,entries=[],frames=[],at=0,view,mode='recorded',timer=null,preview=false,selected=-1;
let streaming=false,following=true,stopFeed,feedName=false,liveId='',generation=0,sceneOK=false,streamStatus='',watchTimer;
const isBrowser=()=>mode==='browser';
const goals={
  4:['Find D3 activity with zero completions.','找出 D3 有活动但完成数为零的时间段。'],
  8:['Check D1 completions and the first D2 completion.','分别核对 D1 完成记录和 D2 首次完成的时间段。'],
  12:['When does a D2 completion coincide with D3 activity?','哪些时间段内 D2 有完成记录，同时 D3 有活动？']
};
const asset=(path)=>new URL(path,import.meta.url);
const nums=arr=>arr.length?arr.join(', '):'—';
function nameOf(node){
  if(node.id==='main')return tr('Coordinator','主 Agent');
  if(node.channel!==undefined)return node.channel===-1?tr('Compare','交集核对'):sid(node.channel)+' '+tr('review','审阅');
  return lang==='en'&&node.nameEn?node.nameEn:node.name;
}
function route(e){
  if(e.kind==='frame')return feedName?tr('Local','本地'):'LabDojo';
  if(e.kind==='handoff')return label(e.source)+' → '+label(e.job);
  if(e.kind==='reply'||e.kind==='progress')return label(e.job)+' → '+label('main');
  if(e.kind==='assign')return label('main')+' → '+label(e.job);
  return label(e.job);
}
function localText(e){
  const r=e.report;
  if(e.kind==='handoff')return sid(r.channel)+tr(' sends its report for comparison. Total completions ',' 把活动报告转交给交集核对角色。完成记录合计 ')+r.total;
  if(e.kind==='begin'||e.kind==='plan')return tr('The coordinator creates a reviewer when a station first shows activity.','主 Agent 根据工位首次出现的活动动态创建审阅角色。');
  if(['assign','start'].includes(e.kind))return e.channel===-1?tr('Compare the independent activity reports.','对照各工位独立返回的记录。'):tr('Track observed windows and completion counts for ','核对活动窗口和完成数 · ')+devices[e.channel];
  if(e.kind==='progress')return sid(r.channel)+tr(' is active. Completions in this window: ',' 本段有活动，完成记录 ')+r.total;
  if(e.kind==='merge')return tr('The lead checks the result against the source counts.','主 Agent 正在对照源记录复算结果。');
  if(r?.shared)return tr('D2 completion and D3 activity coincide in windows ','D2 有完成记录且 D3 有活动的时间段为 ')+nums(r.shared)+'.';
  if(r?.observed)return sid(r.channel)+tr(' activity in windows ',' 有活动的时间段为 ')+nums(r.observed)+tr('. Total completions ', '。完成记录合计 ')+r.total;
  return title(e);
}
function message(e){
  if(e.kind==='frame'){
    const f=frames[e.window-1],active=f.active.map((on,i)=>on?sid(i):null).filter(Boolean);
    return tr('Activity in this window · ','本段有活动的工位 · ')+nums(active)+tr('. Completed records · ','。完成记录 · ')+f.counts.join(' / ')+tr(' for D1, D2 and D3.','，依次对应 D1、D2、D3。');
  }
  if(isBrowser())return localText(e);
  return (lang==='en'&&e.en)||e.report?.text||e.text||title(e);
}
function wire(a,b,style,reverse=false){
  if(!a||!b)return;
  const x=a.offsetLeft,y=a.offsetTop,dx=b.offsetLeft-x,dy=b.offsetTop-y;
  const vertical=Math.abs(dx)<30;
  const ax=x+(vertical?0:Math.sign(dx)*(a.offsetWidth/2+2));
  const ay=y+(vertical?Math.sign(dy)*(a.offsetHeight/2+2):0);
  const bx=x+dx-(vertical?0:Math.sign(dx)*(b.offsetWidth/2+4));
  const by=y+dy-(vertical?Math.sign(dy)*(b.offsetHeight/2+4):0);
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  const bend=reverse?Math.max(24,Math.abs(dx)*.125):0;
  const mx=(ax+bx)/2;
  path.setAttribute('d',vertical?'M'+ax+','+ay+' L'+bx+','+by:
    'M'+ax+' '+ay+' C'+mx+' '+(ay+bend)+' '+mx+' '+(by+bend)+' '+bx+' '+by);
  path.setAttribute('class',style);
  $('edges').querySelector('g').append(path);
}
function draw(){
  if(!view)return;
  $('edges').querySelector('g').replaceChildren();
  const get=id=>$('node-'+id);
  for(const n of view.nodes.values()){
    if(n.id==='main')continue;
    for(const src of n.after.length?n.after:['main']){
      wire(get(src),get(n.id),!n.after.length||n.inbox.has(src)?'sent':'waiting');
    }
  }
  if(view.active)wire(...view.active.map(get),'signal',view.active[1]==='main');
}
function graph(){
  const points=layout(view.nodes);
  $('nodes').replaceChildren(...[...view.nodes.values()].map((n,i)=>{
    const [x,y]=points[i], name=nameOf(n);
    const b=button('',()=>{
      const step=latest(entries,at,e=>e.round===view.event.round && e.job===n.id);
      if(step>=0)seek(step);
    },name+' · '+tr(...phases[n.phase]));
    b.id='node-'+n.id;
    b.className='node'+(i?'':' lead');
    b.classList.toggle('working',n.phase==='running');
    b.classList.toggle('done',n.phase==='reported');
    b.classList.toggle('current',view.active?view.active.includes(n.id):n.id===view.event.job);
    b.classList.toggle('failed',['error','skip','fail'].includes(n.phase));
    b.style.left=(100*x)+'%';b.style.top=(100*y)+'%';
    const title=make('b');
    if(i)title.append(make('span','role',label(n.id)));
    title.append(name);
    const waiting=n.phase==='waiting'?' '+n.inbox.size+'/'+n.after.length:'';
    b.append(title,make('span','phase',tr(...phases[n.phase])+waiting));
    b.dataset.phase=n.phase;
    return b;
  }));
  draw();
}
new ResizeObserver(draw).observe($('graph'));
function sendScene(){
  if(!sceneOK||!view)return;
  $('scene').contentWindow.postMessage({type:'optics-state',index:selected,active:frames[view.event.window-1].active},location.origin);
}
function sceneNote(){
  $('scene-note').textContent=sceneOK?tr('Scaled exhibit · Drag to orbit','比例展台 · 拖动旋转'):tr('Station previews · Loading 3D','工位预览 · 加载 3D');
}
function initScene(){
  sceneOK=false;
  $('posters').hidden=false;
  $('scene').hidden=false;
  $('scene').style.opacity='0';
  $('scene').style.pointerEvents='none';
  $('scene').src='../scene/?embedded=1&review=optics&lang='+lang+'&v=__SCENE__';
  sceneNote();
}
window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==$('scene').contentWindow)return;
  if(e.data?.type==='optics-ready'){
    sceneOK=e.data.ok===true;
    $('posters').hidden=sceneOK;
    $('scene').style.opacity=sceneOK?'1':'0';
    $('scene').style.pointerEvents=sceneOK?'auto':'none';
    $('reset-view').textContent=sceneOK?tr('Reset view','视角复位'):tr('Retry 3D','重试 3D');
    sceneNote();
    if(!sceneOK)$('scene-note').textContent=tr('Still previews · 3D unavailable','静态预览 · 三维场景暂不可用');
    sendScene();
  }
  if(e.data?.type==='optics-picked'){
    const index=stationRefs.indexOf(e.data.ref);
    if(index>=0)pickStation(index);
  }
});
$('reset-view').onclick=()=>{
  if(!sceneOK)return initScene();
  selected=-1;render();
  $('scene').contentWindow.postMessage({type:'optics-reset'},location.origin);
};
function pickStation(i){
  if(!view)return;
  pause();selected=i;preview=false;
  if(streaming)following=false;
  render();
}
function stations(){
  const n=view.event.window,f=frames[n-1],past=frames.slice(0,n);
  const totals=[0,1,2].map(i=>past.reduce((s,r)=>s+r.counts[i],0));
  $('source-clock').textContent=tr('Simulation ','仿真 ')+f.through.toFixed(2)+' s';
  $('counts').textContent=tr('Completed · ','累计完成 · ')+totals.reduce((a,b)=>a+b);
  $('stations').replaceChildren(...devices.map((name,i)=>{
    const b=button('',()=>pickStation(i),sid(i)+' · '+name);
    b.className='station'+(f.active[i]?' station-active':'');
    b.append(make('strong','',sid(i)+' · '+roles[i]),
      make('span','station-state',f.active[i]?tr('Activity','有活动'):tr('No record','无记录')),
      make('span','',tr('Now ','本段 ')+f.counts[i]+tr(' · Total ',' · 累计 ')+totals[i]));
    showPressed(b,i===selected);
    return b;
  }));
  sendScene();
}
function evidence(){
  const {event:e,hits}=view;
  const checkpoint=checkpoints.find(w=>w>=e.window);
  $('task').textContent=isBrowser()?tr(...goals[12]):'W'+pad(checkpoint)+'  ·  '+tr(...goals[checkpoint]);
  $('route').textContent=route(e)+' · '+title(e);
  $('sequence').textContent=pad(at+1)+' / '+pad(entries.length);
  const discrepancy=mode==='recorded'&&e.window===12&&((e.kind==='reply'&&['a2','a3'].includes(e.job))||
    (e.kind==='handoff'&&['a2','a3'].includes(e.source)));
  $('body').textContent=(discrepancy?tr('Disputed report · ','待复核报告 · '):'')+message(e);
  $('body').classList.toggle('warning',discrepancy);
  $('body').scrollTop=0;
  const raw=e.report?.text||e.text;
  $('original').hidden=!raw;
  $('original').querySelector('p').textContent=raw||'';
  $('evidence').replaceChildren(...[...new Set(hits.map(h=>1+Math.floor(h/3)))].map(w=>
    button('W'+pad(w),()=>jump(w,hits.find(h=>1+Math.floor(h/3)===w)%3),tr('Inspect window ','查看时间段 ')+w)));
  $('review-clock').textContent=e.kind==='frame'?tr('Awaiting events','等待审阅'):tr('Review ','审阅 ')+asTime(e.ms);
  const grid=$('fact-grid');
  grid.replaceChildren(make('span'));
  for(let i=1;i<=12;i++)grid.append(make('span','',pad(i)));
  for(let i=0;i<3;i++){
    grid.append(make('span','',sid(i)));
    for(let w=1;w<=12;w++){
      const f=w<=e.window?frames[w-1]:null;
      const b=button(f?String(f.counts[i]):'·',()=>jump(w,i),sid(i)+' · W'+w+(f?' · '+(f.active[i]?tr('Activity','有活动'):tr('Quiet','无记录'))+' · '+f.counts[i]:''));
      b.disabled=!f;
      b.classList.toggle('seen',!!f?.active[i]);b.classList.toggle('cited',hits.includes(3*(w-1)+i));
      b.classList.toggle('chosen',w===e.window&&selected===i);
      grid.append(b);
    }
  }
  $('fact-caption').textContent=selected>=0?devices[selected]:tr('Windows 01–12','时间段 01–12');
  $('fact-note').textContent=tr('Green means activity. Numbers count completions. Outlines mark the agent’s citations. Select a cell to inspect that station and window.','绿色表示有活动，数字为本段完成数，橙框标出 Agent 引用的记录。点击单元格可定位到对应设备和时间段。');
  $('window-title').textContent=tr('Window ','时间段 ')+pad(e.window)+' / 12'+(!isBrowser()&&checkpoints.includes(e.window)?tr('   ◆ Review','   ◆ 审阅点'):'');
  const check=$('audit-result');
  check.textContent='';check.dataset.mismatch='false';
  if(e.window===12&&e.kind==='done'){
    const exact=verified(frames);
    const rawClaim=e.report?.text?.match(/交集\s*[=＝:：]\s*\[([0-9,，、 ]*)\]/);
    const model=isBrowser()?e.report.shared:rawClaim?.[1].match(/\d+/g)?.map(Number);
    const mismatch=JSON.stringify(model)!==JSON.stringify(exact);
    check.dataset.mismatch=String(mismatch);
    check.textContent=(mismatch?tr('Check the report · ','报告待核对 · '):'✓ ')+tr('Source overlap ','源记录交集 ')+nums(exact);
  }else if(e.kind==='replan')check.textContent=tr('Source check · Additional review','源数据复核 · 追加审阅');
  else if(e.kind!=='frame')check.textContent=tr('Specialists · ','子 Agent · ')+(view.nodes.size-1);
}
function ledger(){
  $('log').replaceChildren(...entries.map((e,i)=>{
    const b=button('',()=>seek(i));
    b.append(make('span','','W'+pad(e.window)),make('b','',route(e)),make('span','',title(e)+(e.kind==='assign'?' · '+nameOf({...e,id:e.job}):'')),make('span','',e.kind==='frame'?frames[e.window-1].through.toFixed(1)+' s':asTime(e.ms)));
    return b;
  }));
  $('log-count').textContent=entries.length+tr(' events',' 条事件');
  $('progress').max=Math.max(0,entries.length-1);
}
function controls(){
  const playing=timer!==null;
  $('recorded').disabled=$('browser').disabled=streaming&&mode==='local';
  $('play').disabled=$('progress').disabled=!entries.length;
  $('play').textContent=(playing||(following&&streaming))?tr('Ⅱ Pause','Ⅱ 暂停'):preview?tr('▶ Play run','▶ 从头播放'):
    streaming&&at===entries.length-1?tr('▶ Follow','▶ 跟随'):at===entries.length-1?tr('↻ Replay','↻ 重播'):tr('▶ Resume','▶ 继续');
  $('prev').disabled=at<=0;
  $('next').disabled=at>=entries.length-1;
  $('return').hidden=backAt<0;
  $('stop').hidden=!streaming;
  $('follow').hidden=!streaming||following;
  $('progress').value=at;
  $('speed').disabled=streaming&&following;
  $('stream-state').dataset.live=String(streaming);
  $('stream-state').textContent=streaming?(following?tr('Live','实时'):tr('Paused view','暂停跟随')):
    streamStatus==='error'?tr('Stream interrupted','事件流中断'):streamStatus==='cancel'?tr('Stopped','已停止'):
    mode==='recorded'?tr('Recorded','实录'):tr('Replay available','可回放');
  for(const b of ['recorded','browser','local'])showPressed($(b),b===mode);
}
function render(){
  if(!entries.length){
    for(const id of ['task','nodes','route','sequence','stations','evidence','review-clock','source-clock',
        'fact-grid','counts','window-title','fact-note','fact-caption','audit-result'])$(id).replaceChildren();
    $('edges').querySelector('g').replaceChildren();
    $('original').hidden=true;
    $('body').textContent=streaming?tr('Waiting for the first window…','等待第一段记录…'):'';
    for(const b of $('windows').children){b.disabled=true;b.className='';b.removeAttribute('aria-current');}
    if(sceneOK)$('scene').contentWindow.postMessage({type:'optics-state',index:-1,active:[false,false,false]},location.origin);
    controls();return;
  }
  view=snapshot(entries,at);
  const w=view.event.window;
  graph();stations();evidence();
  [...$('windows').children].forEach((b,i)=>{
    b.disabled=i>=entries.at(-1).window;
    b.classList.toggle('past',i+1<w);
    b.classList.toggle('checkpoint',!isBrowser()&&checkpoints.includes(i+1));
    if(i+1===w)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');
  });
  const log=$('log'),row=log.children[at];
  log.querySelector('[aria-current]')?.removeAttribute('aria-current');
  if(row){
    row.setAttribute('aria-current','step');
    if(row.offsetTop<log.scrollTop || row.offsetTop+row.offsetHeight>log.scrollTop+log.clientHeight)
      log.scrollTop=row.offsetTop-log.clientHeight*.4;
  }
  $('progress').setAttribute('aria-valuetext','W'+pad(w)+' '+title(view.event));
  controls();
}
function pause(){
  clearTimeout(timer);timer=null;controls();
}
function seek(i){
  if(!entries.length)return;
  backAt=-1;
  preview=false;pause();following=false;
  at=Math.min(Math.max(i,0),entries.length-1);selected=-1;render();
}
function jump(w,station=-1){
  let i=entries.findIndex(e=>e.window===w);
  if(station<0 && !isBrowser() && checkpoints.includes(w)){
    const handoff=entries.findIndex(e=>e.window===w&&e.kind==='handoff');
    if(handoff>=0)i=handoff;
  }
  if(i<0)return;
  const bookmark=backAt>=0?backAt:at;
  const returnable=station>=0&&(backAt>=0||view.event.kind!=='frame');
  seek(i);selected=station;if(returnable)backAt=bookmark;render();
}
function schedule(){
  if(at>=entries.length-1){pause();return;}
  const ms=delay(entries[at],entries[at+1],$('speed').value);
  timer=setTimeout(()=>{
    at++;
    if($('speed').value==='actual'){
      while(at+1<entries.length&&entries[at+1].window===entries[at].window&&entries[at+1].ms===entries[at].ms)at++;
    }
    selected=-1;render();schedule();
  },ms);
  controls();
}
$('return').onclick=()=>seek(backAt);
$('play').onclick=()=>{
  backAt=-1;
  if(streaming&&following){following=false;controls();return;}
  if(streaming&&at===entries.length-1){$('follow').click();return;}
  if(timer!==null)return pause();
  if(preview||at===entries.length-1)seek(0);
  schedule();
};
$('next').onclick=()=>seek(at+1);
$('prev').onclick=()=>seek(at-1);
$('progress').oninput=e=>seek(Number(e.target.value));
$('speed').onchange=()=>{if(timer!==null){pause();schedule();}};
$('follow').onclick=()=>{backAt=-1;pause();following=true;at=entries.length-1;render();};
function heading(){
  const origin=mode==='recorded'?tr('GPT-5.4 mini · Three recorded reviews of the same simulation','GPT-5.4 mini · 同一仿真记录的三轮审阅实录'):
    isBrowser()?tr('Browser workers · Rule-based analysis, no model requests','浏览器工作线程 · 规则分析，不调用大模型'):
    (streaming?tr('GPT-5.4 mini · Local model session','GPT-5.4 mini · 本机实时模型会话'):
      tr('GPT-5.4 mini · Local review replay','GPT-5.4 mini · 本机审阅回放'));
  $('source-text').textContent=(feedName?tr('Local snapshots','本地状态流'):'Foundry Optics')+'   /   '+origin;
  const info=$('mode-info');
  info.replaceChildren();
  const note=mode==='recorded'?tr('Play from the start, or jump to reviews at W04, W08 and W12. Click a node to inspect its last message. English messages are condensed.','从头播放或跳至第 4、8、12 段查看三轮审阅。点击节点查看最近消息，点击证据编号定位到对应时间段。'):
    isBrowser()?tr('The browser starts independent workers as activity appears, then compares their reports. Choose a local status file to follow new snapshots.','浏览器按工位活动创建独立审阅线程，再合并回传结果。也可选择本机只读状态文件持续跟随。'):
    tr('The local BioAgent service processes anonymous window summaries. The model sees no device identifiers.','本机 BioAgent 服务只审阅匿名的分段统计，模型接收的数据不含设备标识。');
  info.append(note);
  if(local&&previousRun&&mode!=='local'){
    info.append(button(tr('Last local review','上次本机实录'),()=>{
      reset('local');
      entries=previousRun.events.slice();liveId=previousRun.id;streamStatus=previousRun.state;
      at=entries.length-1;preview=true;ledger();render();
    }));
  }
  if(isBrowser()&&window.showOpenFilePicker){
    info.append(button(tr('Follow JSONL','跟随 JSONL 文件'),async()=>{
      try{const source=await chooseFeed();startBrowser(source);}
      catch(e){if(e.name!=='AbortError')info.append(tr(' File unavailable.',' 文件不可用。'));}
    }));
  }
}
function translate(){
  document.documentElement.lang=lang==='zh'?'zh-CN':'en';
  document.title=tr('BioAgent-World · Lab replay','BioAgent-World · 多智能体协作实验室');
  document.querySelectorAll('[data-en][data-zh]').forEach(el=>el.textContent=el.dataset[lang]);
  $('lang').textContent=tr('中文','EN');
  document.querySelector('a.back').href='../tasks/?lang='+lang;
  try{localStorage.setItem('bioagent-world-language',lang);}catch{}
  $('next').setAttribute('aria-label',tr('Next event','下一条事件'));
  $('prev').setAttribute('aria-label',tr('Previous event','上一条事件'));
  $('progress').setAttribute('aria-label',tr('Replay position','回放进度'));
  $('speed').setAttribute('aria-label',tr('Playback speed','回放速度'));
  $('windows').replaceChildren(...Array.from({length:12},(_,i)=>button(pad(i+1),()=>jump(i+1),tr('Window ','时间段 ')+(i+1))));
  $('scene').contentWindow?.postMessage({type:'bioagent:language',language:lang},location.origin);
  sceneNote();heading();ledger();render();
}
$('lang').onclick=()=>{
  lang=lang==='zh'?'en':'zh';
  const u=new URL(location.href);u.searchParams.set('lang',lang);history.replaceState(null,'',u);
  translate();
};
function reset(next,live=false){
  const oldStop=stopFeed;
  stopFeed=null;generation++;clearTimeout(watchTimer);pause();oldStop?.();
  backAt=-1;streaming=following=live;at=0;selected=-1;mode=next;entries=[];view=null;preview=false;
  streamStatus='';frames=data.frames.slice();feedName=false;
  heading();ledger();render();
}
function recorded(){
  reset('recorded');entries=journal(frames,recording);
  at=entries.findIndex(e=>e.window===12&&e.kind==='handoff'&&e.job==='a3');
  if(at<0)at=0;
  preview=true;ledger();render();
}
function append(events){
  if(!events.length)return;
  entries.push(...events);
  if(following)at=entries.length-1;
  ledger();render();
}
function finish(status){
  streaming=false;streamStatus=status;
  if(mode==='local'&&status==='done'&&entries.length){
    previousRun={id:liveId,state:status,events:entries.slice()};
  }
  stopFeed=null;heading();render();
  if(status==='error')$('mode-info').append(tr(' Review interrupted. Restart to try again.',' 审阅中断，可重新启动。'));
}
function startBrowser(source=null){
  reset('browser',true);
  const token=generation;
  if(source){frames=[];feedName=true;heading();$('stream-state').textContent=tr('Waiting for data','等待数据');}
  stopFeed=runBrowser(frames,e=>{if(token===generation)append([e]);},status=>{if(token===generation)finish(status);},source);
}
async function request(path,post=false){
  const response=await fetch('/__review/'+path,post?{method:'POST',headers:{'X-World-Review':'1'}}:{cache:'no-store'});
  if(!response.ok&&response.status!==409)throw Error('Unavailable');
  return response.json();
}
async function attach(page){
  reset('local',true);liveId=page.id;
  const token=generation;
  let misses=0;
  async function poll(){
    if(token!==generation)return;
    try{
      const next=await request('events?after='+entries.length);
      if(token!==generation)return;
      if(next.id!==liveId)return finish('error');
      misses=0;append(next.events);
      if(next.state!=='running')return finish(next.state);
    }catch{
      if(token!==generation)return;
      if(++misses>8)return finish('error');
    }
    watchTimer=setTimeout(poll,misses?1000:210);
  }
  append(page.events);await poll();
}
$('recorded').onclick=recorded;
$('browser').onclick=()=>startBrowser();
$('local').onclick=async()=>{
  if(!local)return;
  $('local').disabled=true;
  try{
    const current=await request('events');
    if(current.state==='running')return await attach(current);
    if(!confirm(tr('Start three model reviews on the local service? This uses your configured OpenAI API account.','启动三轮实时审阅？将使用本机配置的 OpenAI API，产生模型调用费用。')))return;
    await attach(await request('start',true));
  }catch{$('stream-state').textContent=tr('Local service unavailable','本机服务不可用');}
  finally{$('local').disabled=false;}
};
$('stop').onclick=async()=>{
  if(mode==='local'){
    try{await request('cancel?id='+encodeURIComponent(liveId),true);}
    catch{$('stream-state').textContent=tr('Could not stop','未能停止');return;}
  }else stopFeed?.();
};
async function init(){
  const read=async path=>{
    const res=await fetch(asset(path));
    if(!res.ok)throw Error('Data unavailable');
    return res.json();
  };
  [data,recording]=await Promise.all([read('optics.json'),read('reviews.json')]);
  if(data.frames.length!==12||recording.reviews.length!==3)throw Error('Incomplete recording');
  $('posters').replaceChildren(...data.stations.map((s,i)=>{
    const img=new Image();img.alt=devices[i];img.src='../assets/instruments/'+s.model+'.webp';return img;
  }));
  $('local').hidden=!local;
  initScene();recorded();translate();
  if(local){
    document.querySelectorAll('a[href="../#lab-window"]').forEach(a=>a.href='https://suiuko.github.io/BioAgent_worldweb/#lab-window');
    const current=await request('events').catch(()=>null);
    if(current?.state==='running')await attach(current);
    else if(current?.state==='done'&&current.events.length){previousRun=current;heading();}
  }
}
init().catch(()=>{
  $('source-text').textContent=tr('The recording could not load. Reload to retry.','记录加载失败，请刷新重试。');
});
