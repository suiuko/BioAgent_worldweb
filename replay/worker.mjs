// Local, deterministic review of three counters only. No model or network.
self.onmessage = ({data:{channel,frames,reports,update}})=>{
  if(update){
    if(update.active[channel])self.postMessage({progress:true,channel,window:update.window,
      total:update.counts[channel],hits:[(update.window-1)*3+channel]});
    return;
  }
  if(channel===-1){
    const a=reports.find(r=>r.channel===1)?.completed||[];
    const b=reports.find(r=>r.channel===2)?.observed||[];
    const shared=a.filter(n=>b.includes(n));
    self.postMessage({channel,shared,hits:shared.flatMap(n=>[3*n-2,3*n-1])});
    return;
  }
  const observed=frames.filter(f=>f.active[channel]).map(f=>f.window);
  const completed=frames.filter(f=>f.counts[channel]>0).map(f=>f.window);
  const total=frames.reduce((s,f)=>s+f.counts[channel],0);
  self.postMessage({channel,observed,completed,total,hits:observed.map(n=>(n-1)*3+channel)});
};
