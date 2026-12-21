import {validate,parseTask,expectedDecision,expand} from './engine.mjs';

function wait(ms,signal){
  return new Promise((resolve,reject)=>{
    const abort=()=>{ clearTimeout(timer);reject(Error('cancel')); };
    const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
    if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
  });
}

class Specialist{
  constructor(device){
    this.device=device;
    this.worker=new Worker(new URL('./reader-worker.mjs',import.meta.url),{type:'module'});
  }
  send(data,signal){
    return new Promise((resolve,reject)=>{
      const finish=(value,err)=>{
        clearTimeout(timer);signal.removeEventListener('abort',abort);
        this.worker.onmessage=this.worker.onerror=null;
        if(err)reject(Error(err));else resolve(value);
      };
      const abort=()=>finish(null,'cancel');
      const timer=setTimeout(()=>finish(null,'engine'),18000);
      if(signal.aborted)return abort();
      signal.addEventListener('abort',abort,{once:true});
      this.worker.onerror=()=>finish(null,'engine');
      this.worker.onmessage=({data:r})=>{
        if(r.error||r.device!==this.device||(!r.ready&&r.method!==data.method))return finish(null,'engine');
        finish(r);
      };
      this.worker.postMessage(data);
    });
  }
}

export async function runTask({task,language,model,onEvent,signal}){
  const start=performance.now(),agents=new Map(),receipts=[];
  let seq=0,step=0,closed=false;
  const emit=(kind,actor='main',extra={})=>{
    if(closed||signal.aborted)throw Error('cancel');
    onEvent({seq:++seq,ms:Math.round(performance.now()-start),step,kind,actor,...extra});
  };
  const pause=ms=>wait(ms,signal);
  async function ask(stage,fields){
    const timeout=AbortSignal.timeout(60000);
    const response=await fetch('/__task/'+stage,{
      method:'POST',headers:{'Content-Type':'application/json','X-World-Review':'1'},
      signal:AbortSignal.any([signal,timeout]),body:JSON.stringify({language,...fields})
    });
    if(!response.ok)throw Error('model');
    return response.json();
  }
  async function assign(device,goal){
    if(!agents.has(device)){
      const agent=new Specialist(device);
      agents.set(device,agent);
      emit('create',device,{goal});
      await agent.send({type:'create',device},signal);
      await pause(360);
    }
    emit('dispatch',device,{goal});await pause(410);
    const agent=agents.get(device);
    const call=async (kind,method)=>{
      const {state}=await agent.send({method},signal);
      if(state.plate_id!==null||state.state!=='idle'||typeof state.tray_open!=='boolean')throw Error('engine');
      emit(kind,device,{goal,method,open:state.tray_open});
      return state.tray_open;
    };
    const first=await call('observe','inspect');
    const expected=goal==='observe'?first:goal==='open';
    const decision=expectedDecision(goal,first);
    const worker=model?await ask('specialist',{device,goal,tray_open:first}):{decision};
    if(worker.decision!==decision)throw Error('decision');
    if(!model)await pause(580);
    emit('decision',device,{goal,decision,message:worker.message||''});
    await pause(560);
    if(decision==='extend'||decision==='retract'){
      // One fixed virtual method per command. The response drives the mesh.
      const observed=await call('action',decision==='extend'?'open_tray':'close_tray');
      if(observed!==expected)throw Error('mismatch');
      await pause(1250);
    }
    const final=await call('readback','inspect');
    if(final!==expected)throw Error('mismatch');
    await pause(415);
    emit('verified',device,{goal,expected,observed:final});
    return {device,expected,observed:final};
  }
  try{
    emit('begin');
    const plan=model?validate(await ask('plan',{task})):parseTask(task);
    if(!model)await pause(480);
    emit('plan','main',{plan});
    await pause(800);
    for(const group of plan.steps){
      step++;
      const responses=await Promise.all(expand(group.target).map(d=>assign(d,group.goal)));
      for(const receipt of responses){
        receipts.push(receipt);
        emit('handoff',receipt.device,{to:'main',...receipt});
        await pause(530);
      }
    }
    if(plan.independent){
      emit('create','check');await pause(510);
      for(const source of agents.keys()){
        emit('transfer','check',{source,total:receipts.filter(r=>r.device===source).length});
        await pause(640);
      }
      const auditor=new Specialist('check');
      let matches;
      try{
        matches=(await auditor.send({type:'verify',steps:plan.steps,receipts},signal)).passed;
      }finally{auditor.worker.terminate();}
      const check=model?await ask('verifier',{receipts}):{pass_check:matches};
      if(!model)await pause(530);
      if(!matches||check.pass_check!==true)throw Error('mismatch');
      emit('checked','check',{message:check.message||'',total:receipts.length});
      await pause(750);
    }
    emit('complete','main',{total:receipts.length});
  }catch(e){
    if(!closed)onEvent({seq:++seq,ms:Math.round(performance.now()-start),step,
      kind:signal.aborted?'cancel':'error',actor:'main',reason:signal.aborted?'cancel':e.message});
  }finally{
    closed=true;
    for(const worker of agents.values())worker.worker.terminate();
  }
}
