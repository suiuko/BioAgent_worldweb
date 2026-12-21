// This room only understands two empty graphical fixtures. A model never
// supplies a URL, Python expression, class, method name or other executable.
export const units=['A','B'];
export const expand=target=>target==='both'?units:[target];
const goals=['observe','open','close'];
export function validate(plan){
  if(!plan?.supported||!Array.isArray(plan.steps)||plan.steps.length<1||plan.steps.length>6||
     !plan.steps.every(s=>s&&[...units,'both'].includes(s.target)&&goals.includes(s.goal)))throw Error('scope');
  const devices=new Set(plan.steps.flatMap(s=>expand(s.target)));
  return {steps:plan.steps.map(({target,goal})=>({target,goal})),message:String(plan.message||'').slice(0,240),
    independent:plan.independent_check===true||devices.size>1};
}

// A bounded bilingual grammar is always available on the public static site.
// Ambiguity is surfaced to the user instead of inventing a target.
export function parseTask(input){
  const task=input.normalize('NFKC').trim().toLowerCase();
  if(!task||task.length>240||/不要|禁止|不能|除外|取消|样品|加样|试剂|温度|转速|真机|实际设备|[0-9]|\b(not|never|except|no|sample|heat|measure|mix|physical|run code)\b/.test(task))throw Error('scope');
  const independent_check=/核对|核验|验收|验证|复核|独立|verify|confirm|cross.check|independent/.test(task);
  const normalized=task
    .replace(/主\s*agent|主智能体|子\s*agent|子智能体/g,' ')
    .replace(/(并|并且|然后)\s*(?:检查|确认|核验|验证)(?:是否|已经|已)(?:打开|展开|收回|关闭)/g,';核验')
    .replace(/\band\s+(?=(?:verify|confirm|check|inspect|open|extend|close|retract)\b)/g,';')
    .replace(/(?<![然最之])后(?=(?:请|将|把|仅|只|展开|收回|观察|打开|关闭|检查|复核))/g,';')
    .replace(/同时|一起|并行|同步|simultaneously|in parallel/g,' ')
    .replace(/先后|one after (?:the )?other|sequentially|in order/g,'依次')
    .replace(/(打开|展开|拉出|open|extend)\s*(?:再|并|and then|and)\s*(?:关闭|收回|close|retract)/g,' 开合 ')
    .replace(/确认后|完成后|之后|接下来|随后|接着|然后|最后|再|\b(?:and then|then|finally|afterwards|next)\b/g,';');
  const steps=[];
  let last,order;
  for(let phrase of normalized.split(/[;。,.，；\n]+/).map(s=>s.trim()).filter(Boolean)){
    phrase=phrase.replace(/\bthe\b/g,' ')
      .replace(/\b(?:unit|reader|device|station)s?\s+([ab])\b/g,' $1 ');
    const ab=[...phrase.matchAll(/(?<![a-z])([ab])(?![a-z])/g)].map(m=>m[1].toUpperCase());
    const both=/两台|两边|二者|全部|所有|两个|均|各自|双机|both|\ball\b/.test(phrase)||new Set(ab).size===2;
    const ids=both?(ab[0]==='B'?['B','A']:units):ab.length?[ab[0]]:null;
    const actions=[/开合|往返|伸缩|cycle/.test(phrase)&&'cycle',
      /展开|打开|伸出|拉出|弹出|开启|开(?=[\sABab两])|\bopen\b|\bextend\b/.test(phrase)&&'open',
      /收回|收起|归位|复位|合上|关闭|关上|关(?=[\sABab两])|\bclose\b|\bretract\b|\breturn\b|\breset\b/.test(phrase)&&'close'].filter(Boolean);
    const observing=/观察|观测|核对|核验|查看|确认|检查|对比|查询|看看|读出|状态|inspect|status|observe|check|compare|verify|confirm/.test(phrase);
    const remainder=phrase.replace(/\b(?:open|close|extend|retract|return|reset|cycle|and|of|on|it|them|only|show|me|the|please|first|to|for|both|all|empty|drawer|drawers|tray|trays|units?|readers?|devices?|stations?|verify|confirm|inspect|status|observe|check|compare|their|its|result|results|final|state|states|independent|independently|reviewer|review|with|a|b)\b/g,'')
      .replace(/[ab\s、·+&/\-:!！?？]/g,'').replace(/主智能体|主代理|主控|安排|分别|交给|让|请|帮我|先|对|把|和|与|并|的|在|只|仅|第一步|依次|进行|执行|完成|后|各自|一起|均|两台|两边|二者|全部|所有|两个|双机|空载|空|读板机|机器|设备|台|号|工位|托盘|抽屉|一次|一个|独立|角色|它们|它|将|结果|最终|开合|往返|伸缩|展开|打开|伸出|拉出|弹出|开启|收回|收起|归位|复位|合上|关闭|关上|观察|观测|核对|核验|验收|验证|复核|查看|确认|检查|对比|查询|看看|读出|状态|开|关/g,'');
    if(remainder||actions.length>1)throw Error('scope');
    if(!actions.length&&steps.length&&/核对|核验|验收|验证|复核|确认|verify|confirm/.test(phrase))continue;
    let goal=actions[0]||(observing?'observe':null);
    if(!goal&&ids?.length===1&&last&&order)goal=order;
    const devices=ids||last;
    if(!goal||!devices)throw Error('scope');
    last=devices;order=goal;
    const targets=devices.length===2&&!/依次|分别/.test(phrase)?['both']:devices;
    for(const target of targets){
      if(goal==='cycle')steps.push({target,goal:'open'},{target,goal:'close'});
      else steps.push({target,goal});
    }
  }
  return validate({supported:true,steps,independent_check});
}

export function expectedDecision(goal,open){
  if(goal==='observe')return 'observe';
  return (goal==='open')===open?'skip':goal==='open'?'extend':'retract';
}

export function snapshot(events,i){
  const flags=[false,false],known=[false,false],members=new Map([['main','begin']]);
  let plan=null,verified=0,calls=0;
  const history={A:[],B:[]};
  for(let j=0;j<=i;j++){
    const e=events[j];
    if(e.kind==='plan')plan=e.plan;
    if(e.kind==='create')members.set(e.actor,'create');
    if(e.actor&&members.has(e.actor))members.set(e.actor,e.kind);
    if(e.kind==='dispatch')members.set('main','dispatch');
    if(e.kind==='handoff')members.set('main','received');
    if(e.kind==='verified')verified++;
    if(e.method){
      calls++;const k=units.indexOf(e.actor);known[k]=true;flags[k]=e.open;history[e.actor].push(j);
    }
  }
  return {event:events[i],flags,known,members,plan,verified,calls,history};
}
