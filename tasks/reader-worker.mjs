import {loadMicroPython} from './vendor/micropython.mjs';

// User and model text never enter the interpreter. Each agent owns a fresh,
// empty simulated display. Only the fixed, locally bundled Python file runs.
let invoke, device;
self.onmessage=async({data})=>{
  try{
    if(data.type==='verify'&&!invoke){
      // The verification worker has no instrument instance. Derive targets
      // independently from the plan and prior results, including no-ops.
      const flags={A:false,B:false};
      const expected=data.steps.flatMap(s=>(s.target==='both'?['A','B']:[s.target]).map(id=>{
        if(s.goal!=='observe')flags[id]=s.goal==='open';
        return {id,open:flags[id]};
      }));
      const passed=expected.length===data.receipts.length&&expected.every(({id,open},i)=>{
        const receipt=data.receipts[i];
        return receipt.device===id&&receipt.observed===open&&receipt.expected===open;
      });
      self.postMessage({device:'check',passed});return;
    }
    if(data.type==='create'&&!invoke&&['A','B'].includes(data.device)){
      device=data.device;
      const [vm,source]=await Promise.all([
        loadMicroPython({url:new URL('./vendor/micropython.wasm',import.meta.url).href}),
        fetch(new URL('./reader.py',import.meta.url)).then(r=>{if(!r.ok)throw Error('reader');return r.text();})
      ]);
      vm.runPython(source);
      invoke=vm.globals.get('create_reader')(device);
      self.postMessage({ready:true,device});
      return;
    }
    if(!invoke||!['inspect','open_tray','close_tray'].includes(data.method))throw Error('unsupported');
    const state=JSON.parse(invoke(data.method));
    if(state.device_id!==device||state.plate_id!==null||state.state!=='idle'||typeof state.tray_open!=='boolean')throw Error('invalid');
    self.postMessage({method:data.method,device,state});
  }catch{ self.postMessage({error:true}); }
};
