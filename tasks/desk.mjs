import {units,snapshot} from './engine.mjs';
import {runTask} from './runtime.mjs';

const $=id=>document.getElementById(id);
const ui=(tag,cls,value)=>{
  const el=document.createElement(tag);el.className=cls;
  if(value!==undefined)el.textContent=value;
  return el;
};
const btn=(label,click,cls='')=>{
  const b=ui('button',cls,label);b.type='button';b.onclick=click;return b;
};
const local=document.documentElement.dataset.localReview==='true';
const params=new URLSearchParams(location.search);
let lang=params.get('lang');
if(!['zh','en'].includes(lang)){
  try{lang=localStorage.getItem('bioagent-world-language');}catch{}
  if(!['zh','en'].includes(lang))lang='en';
}
const tr=(en,zh)=>lang==='zh'?zh:en;
const goals={observe:['Inspect','观察'],open:['Extend','展开'],close:['Retract','收回']};
const stages=[['Analyze','解析'],['Schedule','编排'],['Observe','观测'],['Act','执行'],['Verify','核验'],['Archive','归档']];
const stagesByKind={begin:0,plan:1,create:1,dispatch:1,observe:2,decision:2,action:3,readback:4,verified:4,handoff:4,transfer:4,checked:4,complete:5};
const verbs={
  begin:['Analyzing','解析任务'],plan:['Team plan','制定分工'],create:['Created','创建角色'],dispatch:['Assigned','分派任务'],
  observe:['Inspecting','状态观测'],decision:['Decision','执行决策'],action:['Acting','执行动作'],readback:['Readback','读取结果'],
  verified:['Verified','验证通过'],handoff:['Reported','回传结果'],transfer:['Reviewing','交接证据'],checked:['Checked','独立核验'],
  complete:['Complete','完成归档'],cancel:['Stopped','已停止'],error:['Stopped','中止任务'],received:['Received','接收结果']
};
const issues={
  scope:['Try “Open A, then close A” or “Inspect both trays”. This demo only supports observing, extending and retracting empty trays A and B.','请输入明确的空载托盘任务，例如“先展开 A，再收回 A”。当前支持对 A、B 进行观察、展开和收回。'],
  model:['The local model did not respond. Check the local service or choose the browser planner.','本机模型暂时不可用。请检查服务或切换到浏览器编排。'],
  engine:['The virtual reader could not return a valid state. Reload to try again.','未能得到仿真器的有效空载状态，请刷新后重试。'],
  decision:['The decision disagreed with the observed state. Execution stopped.','模型决策与当前观测不一致，已停止执行。'],
  mismatch:['The returned state did not pass verification.','接口返回与预期状态不符，已停止。'],
  cancel:['The task stopped. Earlier events remain available.','已终止后续调度，已发生的事件可回放。']
};
const examples=[
  [['Sequential','顺序交接'],['Open A, then open B, then close A and verify both trays.','先展开 A，再展开 B，最后收回 A，独立复核。']],
  [['Parallel','并行开合'],['Open both trays, then close both trays and verify.','同时打开 A 和 B，再一起收回，独立复核。']],
  [['Observation only','只观测 B'],['Inspect B only.','只观察 B 的托盘状态。']],
  [['Reverse order','先 B 后 A'],['Open B, then open A, then close B.','先打开 B，再打开 A，最后收回 B。']]
];
const tms=v=>(v/1000).toFixed(2)+' s';
const pad=n=>String(n).padStart(2,'0');
const device=id=>id==='main'?tr('Lead','主 Agent'):id==='check'?tr('Verifier','验收 Agent'):tr('Agent ','子 Agent ')+id;
const position=open=>open?tr('Extended','已展开'):tr('Closed','已收回');
const goalText=({goal,target})=>tr(...goals[goal])+' '+(target==='both'?'A + B':target);
const label=kind=>tr(...verbs[kind]);
let sample,current,last,view,events=[],cursor=0,selected=-1,controller=null,follow=false,preview=true;
let timer=null,sceneReady=false,sceneFailed=false,activeExample=0;
const frame=$('scene');
const post=message=>frame.contentWindow.postMessage(message,location.origin);
function sendScene(animate=false){
  if(!sceneReady||!view)return;
  const idx=selected>=0?selected:units.indexOf(view.event.actor);
  post({type:'reader-state',trays:view.flags,index:idx,animate});
}
function sceneLabel(){
  $('scene-note').textContent=sceneReady?tr('Empty trays · Drag to orbit','空载展台 · 拖动旋转'):sceneFailed?tr('3D unavailable · Station previews','3D 不可用 · 静态预览'):tr('Loading 3D…','正在加载 3D…');
  $('reset-view').textContent=sceneFailed?tr('Retry 3D','重试 3D'):tr('Reset view','视角复位');
}
function loadScene(){
  sceneReady=sceneFailed=false;sceneLabel();
  frame.classList.remove('loaded');$('posters').hidden=false;
  frame.src='../scene/?embedded=1&review=empty-readers&lang='+lang+'&v=__SCENE__';
}
window.addEventListener('message',e=>{
  if(e.source!==frame.contentWindow||e.origin!==location.origin)return;
  if(e.data?.type==='optics-ready'){
    sceneReady=e.data.ok===true;sceneFailed=!sceneReady;
    frame.classList.toggle('loaded',sceneReady);$('posters').hidden=sceneReady;
    sceneLabel();sendScene();
  }else if(e.data?.type==='optics-picked'&&units.includes(e.data.ref))pick(units.indexOf(e.data.ref));
});
$('reset-view').onclick=()=>sceneFailed?loadScene():post({type:'optics-reset'});
function pick(i){
  selected=i;
  if(!view)return;
  stations();ledger();sendScene(true);
}
$('all').onclick=()=>pick(-1);
function direction(e){
  if(['create','dispatch'].includes(e.kind))return ['main',e.actor];
  if(e.kind==='transfer')return [e.source,'check'];
  if(['handoff','checked'].includes(e.kind))return [e.actor,'main'];
  return [e.actor];
}
function message(e){
  if(lang==='en'&&e.en)return e.en;
  if(e.message)return e.message;
  const id=e.actor;
  switch(e.kind){
    case 'begin':return tr('The lead checks the request against the two empty tray displays.','主 Agent 正在解析输入，并匹配两台空载读板机的展示能力。');
    case 'plan':return e.plan.message||e.plan.steps.map(goalText).join(' → ')+(e.plan.independent?tr(' → Independent check',' → 独立验收'):'');
    case 'create':return id==='check'?tr('The lead creates an independent verifier for the returned states.','主 Agent 创建验收角色，准备独立比对各步返回值。'):tr('The lead assigns a new worker and an isolated Python reader to ','主 Agent 为该工位创建子 Agent 及独立 Python 仿真实例 ')+id+tr('.','。');
    case 'dispatch':return goalText({...e,target:id})+tr('. Inspect the tray before deciding whether to move it.','。先观察当前托盘位置，再决定是否需要动作。');
    case 'observe':return id+' · '+position(e.open)+tr('. Empty reader confirmed.','，确认空载。');
    case 'decision':return tr(...({skip:['The requested position is already reached. Skip motion.','位置已符合要求，跳过重复动作。'],observe:['Observation only. Recheck without moving the tray.','本步仅观察，保持托盘位置并再次读取。'],extend:['The tray is closed. The agent chooses to extend it.','观测到托盘已收回，选择展开。'],retract:['The tray is extended. The agent chooses to retract it.','观测到托盘已展开，选择收回。']})[e.decision]);
    case 'action':return id+' · '+tr('LabDojo returned ','仿真器返回 ')+position(e.open)+tr('. Updating the 3D carrier.','，3D 托盘同步移动。');
    case 'readback':return tr('A fresh inspection reports ','再次调用状态查询，返回 ')+position(e.open)+' · '+id;
    case 'verified':return tr('The observed state matches the goal.','实际读回值与本步预期一致。')+' '+id+' · '+position(e.observed);
    case 'handoff':return id+' · '+position(e.observed)+tr('. Result sent back to the lead.','。观测与执行结果已回传主 Agent。');
    case 'transfer':return tr('Forwarding verified results from ','转交已核验的结果，来源 ')+e.source+' × '+e.total;
    case 'checked':return tr('All returned positions agree with the expected states.','所有回传位置均与预期相符。');
    case 'complete':return tr('Verified results','已核验的结果')+' × '+e.total+'  ·  '+units.map((id,i)=>id+' '+(view.known[i]?position(view.flags[i]):tr('Unused','未调用'))).join('  /  ');
    default:return tr(...(issues[e.reason]||issues.model));
  }
}
function stations(){
  $('bench-status').textContent='CLARIOstar Plus × 2';
  $('stations').replaceChildren(...units.map((id,i)=>{
    const b=btn('',()=>pick(i),'station'+(view.flags[i]?' station-active':''));
    b.setAttribute('aria-pressed',String(i===selected));
    const lastCall=events[view.history[id].at(-1)];
    b.append(ui('strong','',tr('Reader ','读板机 ')+id),ui('span','station-state',position(view.flags[i])),
      ui('span','',lastCall?lastCall.method+'()  ·  '+tms(lastCall.ms):tr('Initial · Empty','初始位置 · 空载')));
    return b;
  }));
}
function draw(){
  if(!view)return;
  const group=$('edges').querySelector('g');
  group.replaceChildren();
  const wire=(from,to,cls)=>{
    const a=$('node-'+from),b=$('node-'+to);
    if(!a||!b)return;
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    const dir=a.offsetLeft<b.offsetLeft?1:-1;
    const x=a.offsetLeft+dir*(a.offsetWidth/2+2),y=a.offsetTop;
    const x2=b.offsetLeft-dir*(b.offsetWidth/2+3),y2=b.offsetTop;
    const bend=(x+x2)/2;
    let d='M'+x+' '+y+' C'+bend+' '+y+' '+bend+' '+y2+' '+x2+' '+y2;
    if(from==='check'&&to==='main'){
      const y3=$('nodes').clientHeight-11;
      d='M'+a.offsetLeft+' '+(y+a.offsetHeight/2)+' V'+(y3-10)+' Q'+a.offsetLeft+' '+y3+' '+(a.offsetLeft-10)+' '+y3+' H'+(b.offsetLeft+10)+' Q'+b.offsetLeft+' '+y3+' '+b.offsetLeft+' '+(y3-10)+' V'+(y2+b.offsetHeight/2+4);
    }
    path.setAttribute('d',d);path.setAttribute('class',cls);group.append(path);
  };
  for(const id of units.filter(id=>view.members.has(id))){
    wire('main',id,'sent');
    if(view.members.has('check'))wire(id,'check',events.slice(0,cursor+1).some(e=>e.kind==='transfer'&&e.source===id)?'sent':'waiting');
  }
  const route=direction(view.event);
  if(route.length===2)wire(route[0],route[1],'signal');
}
new ResizeObserver(draw).observe($('graph'));
function graph(){
  const {members,event:e,plan}=view;
  const actors=units.filter(id=>members.has(id)),reviewing=members.has('check');
  $('counter').textContent=(members.size-1)+tr(' specialists',' 个子 Agent');
  $('plan').replaceChildren();
  if(!plan)$('plan').textContent=tr('Waiting for an approved plan','等待主 Agent 返回任务安排');
  else plan.steps.forEach((s,i)=>{
    if(i)$('plan').append(ui('i','','→'));
    $('plan').append(ui('span',i+1===e.step?'current':'',goalText(s)));
  });
  const active=direction(e);
  $('nodes').replaceChildren(...[...members].map(([id,state])=>{
    const worker=actors.includes(id);
    const x=id==='main'?(actors.length?reviewing?17:24:50):id==='check'?83:reviewing?50:74;
    const y=worker&&actors.length===2?(id==='A'?24:76):50;
    const b=btn('',()=>{
      for(let j=cursor;j>=0;j--)if(events[j].actor===id){seek(j);break;}
    },'node'+(id==='main'?' lead':''));
    b.id='node-'+id;b.style.left=x+'%';b.style.top=y+'%';b.dataset.phase=state;
    b.classList.toggle('current',active.includes(id));
    b.classList.toggle('done',['verified','handoff','checked','complete'].includes(state));
    b.classList.toggle('working',active.includes(id)&&!['complete','cancel','error'].includes(e.kind));
    b.append(ui('b','',device(id)),ui('span','phase',label(state)));
    return b;
  }));
  draw();
}
function reveal(list){
  const row=list.querySelector('[aria-current]');
  if(row&&(row.offsetTop<list.scrollTop||row.offsetTop+row.offsetHeight>list.scrollTop+list.clientHeight))
    list.scrollTop=row.offsetTop-list.clientHeight*.45;
}
function ledger(){
  $('log-count').textContent=events.length+tr(' events',' 条事件');
  $('log').replaceChildren(...events.map((e,i)=>{
    const b=btn('',()=>seek(i));
    b.append(ui('span','',pad(i+1)),ui('b','',direction(e).map(id=>id==='main'?tr('Lead','主'):id==='check'?tr('Check','验收'):id).join(' → ')),ui('span','',label(e.kind)),ui('span','',tms(e.ms)));
    if(i===cursor)b.setAttribute('aria-current','step');
    return b;
  }));
  const calls=events.slice(0,cursor+1).filter(e=>e.method&&(selected<0||units[selected]===e.actor));
  $('api-count').textContent=(selected<0?'':units[selected]+' · ')+calls.length+tr(' calls',' 次调用');
  $('api').dataset.empty=tr('No calls at this point.','此时还没有接口调用。');
  $('api').replaceChildren(...calls.map(e=>{
    const b=btn('',()=>seek(e.seq-1));
    b.append(ui('b','',e.actor),ui('span','',e.method+'()'),ui('span','','tray_open = '+e.open),ui('span','',tms(e.ms)));
    if(e.seq===cursor+1)b.setAttribute('aria-current','step');
    return b;
  }));
  reveal($('log'));reveal($('api'));
  if(follow)$('api').scrollTop=$('api').scrollHeight;
}
function controls(){
  const live=!!controller,watch=live&&follow;
  $('play').disabled=!events.length;
  $('play').textContent=watch||timer!==null?tr('Ⅱ Pause','Ⅱ 暂停'):live?tr('▶ Follow','▶ 跟随'):preview?tr('▶ Play run','▶ 从头回放'):cursor===events.length-1?tr('↻ Replay','↻ 重播'):tr('▶ Resume','▶ 继续');
  $('run').disabled=live||!sample;
  $('prompt').disabled=$('planner').disabled=live;
  for(const b of $('examples').children)b.disabled=live;
  $('sample').disabled=live;
  $('last').hidden=!last||live;
  $('sample').setAttribute('aria-pressed',String(current===sample));
  $('last').setAttribute('aria-pressed',String(current===last));
  $('prev').disabled=cursor<=0;$('next').disabled=cursor>=events.length-1;
  $('progress').max=Math.max(0,events.length-1);$('progress').value=cursor;
  $('stop').hidden=!live;$('follow').hidden=!live||follow;
  $('speed').disabled=live;
  $('stream-state').dataset.live=String(live);
  $('stream-state').textContent=live?(watch?tr('Live','实时运行'):tr('Paused view','暂停跟随')):current===sample?tr('GPT-5.4 mini · Recorded','GPT-5.4 mini · 实录'):
    current?.model?tr('Local model · Replay','本机模型 · 回放'):tr('Browser · Replay','浏览器 · 回放');
  $('run-task').textContent=(lang==='en'&&current?.en)||current?.task||'';
  $('run-task').title=$('run-task').textContent;
}
function render(animate=false){
  if(!events.length)return;
  view=snapshot(events,cursor);
  const e=view.event;
  const currentStage=e.actor==='check'?4:stagesByKind[e.kind];
  const executed=events.slice(0,cursor+1).some(item=>item.kind==='action');
  $('stages').replaceChildren(...stages.map((s,i)=>{
    const span=ui('span',i===currentStage?'current':i<currentStage?'past':'');
    span.append(ui('i','',pad(i+1)),tr(...s));
    if(i===3&&!executed&&currentStage>3){span.className='';span.textContent=tr('No motion','无动作');}
    if(currentStage===undefined&&i===5){span.textContent=label(e.kind);span.className='halt';}
    return span;
  }));
  graph();stations();sendScene(animate);
  $('sequence').textContent=pad(cursor+1)+' / '+pad(events.length);
  $('time').textContent=tms(e.ms);
  $('route').textContent=direction(e).map(device).join(' → ')+' · '+label(e.kind);
  $('body').textContent=message(e);
  $('body').scrollTop=0;
  $('result').replaceChildren();
  if(e.method){
    $('result').append(ui('code',e.kind==='action'?'moving':'',e.actor+'.'+e.method+'()'),ui('code','','tray_open = '+e.open),ui('code','','plate_id = null'));
  }else if(e.kind==='decision')$('result').append(ui('code','',e.decision));
  else $('result').append(ui('code','',tr('Calls ','接口调用 ')+view.calls),ui('code','',tr('Verified ','通过核验 ')+view.verified));
  $('notice').hidden=!['error','cancel'].includes(e.kind);
  $('notice').textContent=$('notice').hidden?'':message(e);
  ledger();controls();
}
function pause(){clearTimeout(timer);timer=null;follow=false;controls();}
function seek(i){
  pause();preview=false;selected=-1;cursor=Math.max(0,Math.min(i,events.length-1));render();
}
function show(run){
  pause();current=run;events=run.events;selected=-1;
  cursor=run===sample?Math.max(0,events.findIndex(e=>e.kind==='observe'&&e.actor==='B')):events.length-1;
  preview=true;render();
}
function schedule(){
  if(cursor>=events.length-1){pause();return;}
  const e=events[cursor],next=events[cursor+1],speed=$('speed').value;
  const ms=speed==='actual'?Math.max(1,next.ms-e.ms):speed==='fast'?320:e.kind==='action'?1350:950;
  timer=setTimeout(()=>{cursor++;selected=-1;render(speed!=='fast');schedule();},ms);
  controls();
}
$('play').onclick=()=>{
  if(controller){if(follow)pause();else $('follow').click();return;}
  if(timer!==null)return pause();
  if(preview||cursor===events.length-1)seek(0);
  schedule();
};
$('prev').onclick=()=>seek(cursor-1);
$('next').onclick=()=>seek(cursor+1);
$('progress').oninput=e=>seek(Number(e.target.value));
$('speed').onchange=()=>{if(timer!==null){pause();schedule();}};
$('follow').onclick=()=>{follow=true;cursor=events.length-1;selected=-1;render();};
$('stop').onclick=()=>{follow=true;controller?.abort();};
$('sample').onclick=()=>show(sample);
$('last').onclick=()=>show(last);
$('prompt').oninput=()=>{activeExample=-1;};
$('composer').onsubmit=async ev=>{
  ev.preventDefault();
  const task=$('prompt').value.trim();
  if(controller||!task||!sample)return;
  const model=local&&$('planner').value==='model';
  if(model&&!confirm(tr('Send this display task and the tray positions to the configured OpenAI account for live planning and verification? API charges apply.','将这条展示任务和托盘位置发送给本机配置的 OpenAI 账户，进行实时规划和验收？本次运行会产生 API 调用费用。')))return;
  pause();controller=new AbortController();follow=true;preview=false;selected=-1;cursor=0;
  current={task,model:model?'gpt-5.4-mini':null,events:[]};events=current.events;
  await runTask({task,language:lang,model,signal:controller.signal,onEvent:e=>{
    events.push(e);
    if(follow){cursor=events.length-1;selected=-1;render(e.kind!=='begin');}
    else{ledger();controls();}
  }});
  controller=null;follow=false;
  if(events.at(-1).kind==='complete')last=current;
  render();
};
function hint(){
  $('help').textContent=local&&$('planner').value==='model'?
    tr('A new task uses your local model account. Select an agent, device or simulator response to inspect the run.','新任务将使用本机配置的大模型。点击角色、设备或接口返回可追踪每次观测和动作。'):
    tr('New tasks use browser rules and live Python simulation. The model replay is a separate recorded run. Select a reader to filter its calls.','新任务由浏览器规则编排，实时调用 Python 仿真。模型实录来自单独采集的真实运行。点选设备可筛选它的接口记录。');
}
$('planner').onchange=hint;
function translate(){
  document.documentElement.lang=lang==='zh'?'zh-CN':'en';
  document.title=tr('BioAgent-World · Task lab','BioAgent-World · 任务实验室');
  document.querySelectorAll('[data-en][data-zh]').forEach(el=>el.textContent=el.dataset[lang]);
  $('lang').textContent=tr('中文','EN');
  $('prompt').placeholder=tr('Try “Open both trays, then close A”','例如“同时展开两台托盘，最后收回 A”');
  $('next').setAttribute('aria-label',tr('Next event','下一事件'));
  $('prev').setAttribute('aria-label',tr('Previous event','上一事件'));
  $('speed').setAttribute('aria-label',tr('Replay speed','回放速度'));
  $('progress').setAttribute('aria-label',tr('Timeline','时间轴'));
  $('examples').replaceChildren(...examples.map(([title,words],i)=>btn(tr(...title),()=>{
    activeExample=i;$('prompt').value=tr(...words);$('prompt').focus();
  })));
  if(activeExample>=0)$('prompt').value=tr(...examples[activeExample][1]);
  $('planner').hidden=!local;$('planner-label').hidden=local;
  document.querySelector('a.back').href='../replay/?lang='+lang;
  if(local)document.querySelector('a.brand').href='https://suiuko.github.io/BioAgent_worldweb/#lab-window';
  post({type:'bioagent:language',language:lang});
  sceneLabel();hint();render();
}
$('lang').onclick=()=>{
  lang=lang==='zh'?'en':'zh';
  const url=new URL(location.href);url.searchParams.set('lang',lang);history.replaceState(null,'',url);
  try{localStorage.setItem('bioagent-world-language',lang);}catch{}
  translate();
};
async function init(){
  loadScene();translate();
  const r=await fetch(new URL('./session.json',import.meta.url));
  if(!r.ok)throw Error('unavailable');
  sample=await r.json();show(sample);
}
init().catch(()=>{
  $('notice').hidden=false;$('notice').textContent=tr('The recording did not load. Please refresh.','实录尚未加载，请刷新重试。');
});
