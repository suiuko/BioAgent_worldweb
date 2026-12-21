// The in-browser lead starts a worker on the first observed activity for
// each device, then sends their actual outputs to a dependent comparison.
export function runBrowser(frames,receive,finish,source=null){
  const jobs=[],started=performance.now();
  let timer=0,closed=false,seq=0,window=0,reading=false;
  const emit=(kind,job='main',fields={})=>{
    if(!closed)receive({window,round:1,kind,job,seq:++seq,ms:Math.round(performance.now()-started),...fields});
  };
  function stop(status){
    if(closed)return;
    closed=true;clearTimeout(timer);
    for(const j of jobs) j.worker.terminate();
    finish(status);
  }
  // Space out the live routing itself so each handoff is visible. The
  // journal uses the actual dispatch timestamps, including these intervals.
  function compare(){
    const sources=jobs.slice();
    const joint=create(-1,sources.map(j=>j.id));
    const reports=[];
    function route(){
      const src=sources[reports.length];
      if(src){
        reports.push(src.report);
        emit('handoff',joint.id,{source:src.id,report:src.report});
        timer=setTimeout(route,820);
      }else{
        emit('start',joint.id,{channel:-1});
        joint.worker.postMessage({channel:-1,reports});
      }
    }
    timer=setTimeout(route,620);
  }
  function create(channel,after=[]){
    const id='a'+(jobs.length+1);
    const worker=new Worker(new URL('worker.mjs',import.meta.url),{type:'module'});
    const rec={channel,id,worker,after};
    jobs.push(rec);
    emit('assign',id,{channel,after});
    worker.onerror=()=>{emit('fail',id);stop('error');};
    worker.onmessage=({data})=>{
      if(closed)return;
      if(data.progress){
        if(window<12 && data.window===window && window%3===0)emit('progress',id,{channel,report:data});
        return;
      }
      rec.report=data;
      emit('reply',id,{channel,report:data});
      if(channel===-1){
        timer=setTimeout(()=>{
          emit('merge');
          timer=setTimeout(()=>{emit('done','main',{report:data});stop('done');},660);
        },600);
      }else if(jobs.every(j=>j.report)){
        timer=setTimeout(compare,660);
      }
    };
    return rec;
  }
  async function next(){
    if (closed||reading) return;
    reading=true;
    try{
      if(source){
        const frame=await source(window+1);
        if(closed)return;
        if(!frame){timer=setTimeout(next,700);return;}
        if(window&&frame.through<=frames[window-1].through)throw Error('clock');
        frames[window]=frame;
      }
      const frame=frames[window++];
      emit('frame');
      if(window===1){emit('begin');emit('plan');}
      frame.active.forEach((on,channel)=>{
        if(!on||jobs.some(j=>j.channel===channel))return;
        const j=create(channel);
        emit('start',j.id,{channel});
      });
      if(window<12){
        for(const j of jobs) j.worker.postMessage({channel:j.channel,update:frame});
        timer=setTimeout(next,source?250:1200);
      }else{
        if(!jobs.length){emit('done','main',{report:{shared:[],hits:[]}});stop('done');return;}
        for(const j of jobs)j.worker.postMessage({channel:j.channel,frames});
      }
    }catch{if(window)emit('error');stop('error');}
    finally{reading=false;}
  }
  timer=setTimeout(next,0);
  return ()=>{if(window)emit('cancel');stop('cancel');};
}

// Optional live feed. Only the next complete line of the operator-selected,
// local JSONL file is consumed. Unrecognized fields never enter the viewer.
export async function chooseFeed(){
  const [file]=await window.showOpenFilePicker({multiple:false,types:[{description:'Status windows',accept:{'application/json':['.jsonl']}}]});
  return async index=>{
    const snapshot=await file.getFile();
    if(snapshot.size>32768)throw Error('size');
    const rows=(await snapshot.text()).split('\n');
    if(rows.length<=index)return null;
    const row=JSON.parse(rows[index-1]);
    if(row.window!==index||!Number.isFinite(row.through)||row.through<0||
      !Array.isArray(row.counts)||row.counts.length!==3||!row.counts.every(n=>Number.isInteger(n)&&n>=0&&n<100000)||
      !Array.isArray(row.active)||row.active.length!==3||!row.active.every((f,i)=>typeof f==='boolean'&&(f||row.counts[i]===0)))throw Error('shape');
    return {window:index,through:row.through,counts:row.counts,active:row.active};
  };
}
