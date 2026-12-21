// A cursor always describes one prefix of the journal. Seeking reconstructs the
// graph, evidence and station counters without forwarding future events.
export const checkpoints = [4,8,12];
export const pad = v => String(v).padStart(2,'0');
export const sid = n => 'D'+(n+1);
export const isEnd = k=>['done','error','partial','cancel','refused'].includes(k);
export function journal(frames,recording){
  return frames.flatMap(frame=>{
    const window=frame.window;
    const review=recording.reviews.find(r=>r.window===window);
    return [{kind:'frame',job:'main',window,round:window,ms:0},
      ...(review?.events||[]).map(e=>({...e,window,round:window}))];
  });
}
export function latest(journal,cursor,predicate){
  for(let i=cursor;i>=0;i--) if(predicate(journal[i])) return i;
  return -1;
}
export function snapshot(entries,cursor){
  const event=entries[cursor], round=event.round;
  const nodes=new Map([['main',{id:'main',after:[],phase:'reading',inbox:new Set()}]]);
  for(let i=0;i<=cursor;i++){
    const e=entries[i];
    if(e.round!==round)continue;
    const lead=nodes.get('main');
    if(e.kind==='assign')nodes.set(e.job,{...e,id:e.job,at:i,phase:e.after.length?'waiting':'queued',inbox:new Set()});
    const node=nodes.get(e.job);
    switch(e.kind){
      case 'begin': lead.phase='planning';break;
      case 'assign':case 'plan':lead.phase='dispatching';break;
      case 'replan': lead.phase='replanning';break;
      case 'start':node.phase='running';lead.phase='listening';break;
      case 'handoff':node.inbox.add(e.source);lead.phase='routing';
        if(node.after.every(id=>node.inbox.has(id)))node.phase='ready';break;
      case 'progress':case 'reply':node.phase=e.kind==='reply'?'reported':'running';lead.phase='receiving';node.report=e.report;break;
      case 'skip':case 'fail':node.phase=e.kind;break;
      case 'merge':lead.phase='merging';break;
      case 'done':case 'partial':case 'error':case 'cancel':case 'refused':lead.phase=e.kind;break;
    }
  }
  const active=event.kind==='handoff'?[event.source,event.job]:
    ['assign','start'].includes(event.kind)?['main',event.job]:
    ['reply','progress','fail'].includes(event.kind)?[event.job,'main']:null;
  const hits=event.report?.hits ?? (event.kind==='handoff'?nodes.get(event.source)?.report?.hits:[]) ?? [];
  return {event,nodes,active,hits:[...new Set(hits.filter(n=>Number.isInteger(n)&&n>=0&&n<event.window*3))]};
}
export function verified(frames){
  return frames.filter(f=>f.counts[1]>0&&f.active[2]).map(f=>f.window);
}
export function delay(a,b,speed){
  if(!b)return 0;
  if(speed==='fast')return b.kind==='frame'?340:260;
  if(speed==='actual')return a.kind==='frame'||b.kind==='frame'?950:Math.max(1,b.ms-a.ms);
  if(a.kind==='done'||a.kind==='reply')return 2000;
  return a.kind==='frame'?1100:a.kind==='handoff'?1450:1050;
}
export function layout(nodes){
  const child=[...nodes.values()].slice(1),n=child.length;
  if(!n)return [[.5,.5]];
  if(n===1)return [[.25,.5],[.75,.5]];
  if(n===2)return child[1].after.length ? [[.17,.53],[.5,.4],[.83,.53]]:[[.23,.5],[.73,.29],[.73,.71]];
  const independent=child.filter(c=>!c.after.length).length;
  if(n===3&&independent<3)return [[.17,.5],[.5,.24],[.5,.76],[.83,.5]];
  if(n===3)return [[.26,.5],[.75,.16],[.75,.50],[.75,.84]];
  if(n===4&&independent<3)return [[.17,.5],[.5,.19],[.5,.81],[.83,.24],[.83,.76]];
  return [[.17,.5],[.5,.16],[.5,.5],[.5,.84],...(n===4?[[.83,.5]]:[[.83,.25],[.83,.75]])];
}
