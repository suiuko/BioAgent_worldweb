import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {makeCase,mainPath,branch} from '../tasks/case.mjs';
import {snapshot,parseTask,expectedDecision,validate} from '../tasks/engine.mjs';
const read=name=>readFileSync('tasks/'+name,'utf8');
const steps=s=>parseTask(s).steps.map(g=>g.target+'-'+g.goal);
for(const [zh,en,expected] of [
  ['先展开 A，再展开 B，最后收回 A，独立复核。','Open A, then open B, then close A and verify both trays.',['A-open','B-open','A-close']],
  ['同时打开 A 和 B，再一起收回，独立复核。','Open both trays, then close both trays and verify.',['both-open','both-close']],
  ['只观察 B 的托盘状态。','Inspect B only.',['B-observe']],
  ['先打开 B，再打开 A，最后收回 B。','Open B, then open A, then close B.',['B-open','A-open','B-close']],
  ['请把A的托盘打开，然后关闭它','Open the tray on A then close it',['A-open','A-close']],
  ['同时打开两台读板机的托盘，然后只收回B','Open both trays, then close B',['both-open','B-close']]
]){
  assert.deepEqual(steps(zh),expected);
  assert.deepEqual(steps(en),expected);
}
for(const bad of ['打开 C','打开托盘','播放音乐','不要打开 A','open C then close A','measure A','inspect A and move C',''])
  assert.throws(()=>parseTask(bad));
assert.throws(()=>validate({supported:true,steps:[{target:'A',goal:'invalid'}]}));
assert.equal(expectedDecision('open',true),'skip');
assert.equal(expectedDecision('observe',false),'observe');
assert.equal(expectedDecision('close',true),'retract');
const {events}=JSON.parse(read('session.json'));
assert.equal(events.length,30);
assert.deepEqual(events.filter(e=>e.method).map(e=>e.actor+' '+e.method+' '+e.open),[
  'A inspect false','A open_tray true','A inspect true',
  'B inspect false','B open_tray true','B inspect true',
  'A inspect true','A close_tray false','A inspect false'
]);
for(const [i,e] of events.entries()){
  assert.equal(e.seq,i+1);assert.ok(e.ms>=(events[i-1]?.ms??0));
  if(e.kind==='create'){
    assert.equal(snapshot(events,i-1).members.has(e.actor),false);
    assert.equal(snapshot(events,i).members.has(e.actor),true);
  }
}
const result=snapshot(events,events.length-1);
assert.equal(result.members.size,4);assert.equal(result.verified,3);assert.equal(result.calls,9);
assert.deepEqual(result.flags,[false,true]);assert.deepEqual(snapshot(events,0).flags,[false,false]);
const ids=[...read('index.html').matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
for(const [,id] of read('desk.mjs').matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(id),id);
for(const [,id] of read('paper.mjs').matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(id),id);
for(const reuse of [false,true]){
  const stages=makeCase(reuse);
  assert.deepEqual(stages.map(s=>s.id),reuse?mainPath:['lead','analyze','plan',...branch,'observe','execute','monitor','notebook']);
  assert.equal(stages.length,reuse?7:9);
  assert.equal(stages[2].next,reuse?'observe':'teach');
  for(const [i,s] of stages.entries()){
    assert.equal(s.from,stages[i-1]?.id);
    assert.equal(s.next,stages[i+1]?.id);
    if(i>0)assert.deepEqual(s.received,stages[i-1].result);
    for(const label of [s.name,s.short,s.function,s.title,s.detail,s.received,s.result,...s.facts.flat()]){
      assert.equal(label.length,2);assert.ok(label.every(v=>typeof v==='string'&&v.trim()));
    }
    assert.ok(s.clip[0]>=0&&s.clip[0]<s.clip[1]&&s.clip[1]<=24);
  }
}
assert.equal(createHash('sha256').update(readFileSync('tasks/skill-acquisition.mp4')).digest('hex'),'6e780f76b5abcda9739999dbe94fa7e218cd67415a9d4a77e6b1d692e98d8a70');
console.log('Checked both paper paths, handoffs, bilingual labels and source film.');
for(const f of ['entry','paper','case','engine','runtime','reader-worker','desk'])execFileSync(process.execPath,['--check','tasks/'+f+'.mjs']);
for(const [file,hash] of [['micropython.mjs','55a3c4118b273006a41a79449ce301db3fa4d5b5ba92247dbba01b745dcb7597'],['micropython.wasm','6639689dd93575ef0c6183e0c41b0b7b0ee4503b3b75d657e1ad9725425e48fb']])
  assert.equal(createHash('sha256').update(readFileSync('tasks/vendor/'+file)).digest('hex'),hash);
assert.doesNotMatch(read('session.json'),/sk-proj-|OPENAI_API_KEY|\/home\/|\/tmp\/|system_prompt/);
execFileSync('python3',['-B','-c',`
import json,runpy
make=runpy.run_path('tasks/reader.py')['create_reader']
a,b=make('A'),make('B')
assert json.loads(a('inspect'))['tray_open'] is False
assert json.loads(a('open_tray'))['tray_open'] is True
assert json.loads(b('inspect'))['tray_open'] is False
assert json.loads(a('close_tray'))['tray_open'] is False
try: a('unknown')
except ValueError: pass
else: raise AssertionError
`]);
console.log('Checked bilingual planning, isolated empty trays, 30 task events and nine Python calls.');
