import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
import {journal,snapshot,verified,layout} from '../replay/engine.mjs';

const read = file => readFileSync('replay/'+file, 'utf8');
const raw = read('optics.json');
const {frames,stations} = JSON.parse(raw);
const rec = JSON.parse(read('reviews.json'));
assert.equal(rec.source,createHash('sha256').update(raw).digest('hex'));
assert.deepEqual(stations.map(s=>s.ref),['rgb_imager','absorbance_reader','plate_shaker']);
for (const s of stations) assert.ok(existsSync('assets/instruments/'+s.model+'.webp'));
assert.equal(frames.length,12);
for (const [i,f] of frames.entries()) {
  assert.deepEqual(Object.keys(f).sort(),['active','counts','through','window']);
  assert.equal(f.window,i+1);
  assert.ok(f.through>(frames[i-1]?.through??0));
  assert.equal(f.counts.length,3);
  assert.equal(f.active.length,3);
  assert.ok(f.active.every((on,j)=>typeof on==='boolean' && (on||f.counts[j]===0)));
}
assert.deepEqual([0,1,2].map(i=>frames.reduce((n,f)=>n+f.counts[i],0)),[97,10,4]);
assert.deepEqual(verified(frames),[4,7,12]);
assert.deepEqual(rec.reviews.map(r=>r.window),[4,8,12]);
let transfers=0;
for (const [i,r] of rec.reviews.entries()){
  const assignments=new Map(),reports=new Map(),inbox=new Map();
  for(const [j,e] of r.events.entries()){
    assert.equal(e.seq,j+1);
    assert.ok(e.ms>=(r.events[j-1]?.ms??0));
    assert.ok(e.en?.length);
    if(e.kind==='assign'){
      assert.ok(!assignments.has(e.job));
      for(const id of e.after)assert.ok(assignments.has(id));
      assignments.set(e.job,e.after);
      inbox.set(e.job,[]);
    }else if(e.kind==='handoff'){
      assert.ok(assignments.get(e.job).includes(e.source));
      assert.equal(e.text,reports.get(e.source));
      inbox.get(e.job).push(e.source);
      transfers++;
    }else if(e.kind==='start'){
      assert.deepEqual(inbox.get(e.job),assignments.get(e.job));
    }else if(e.kind==='reply')reports.set(e.job,e.report.text);
    if(e.report?.hits)assert.ok(e.report.hits.every(n=>Number.isInteger(n)&&n>=0&&n<3*r.window));
  }
  assert.equal(assignments.size,i+2);
  assert.equal(reports.size,assignments.size);
  assert.equal(r.events.at(-1).kind,'done');
}
assert.equal(transfers,8);
const steps=journal(frames,rec);
assert.equal(steps.length,61);
assert.match(steps.at(-1).report.text,/交集=\[4,7,12\]/);
for (let i=steps.length-1;i>=0;i--){
  const {nodes,event,hits}=snapshot(steps,i);
  assert.equal(layout(nodes).length,nodes.size);
  assert.ok(hits.every(n=>n<3*event.window));
  if(event.kind==='frame')assert.equal(nodes.size,1);
  if(event.kind==='replan')assert.ok(!nodes.has('a4'));
  if(event.kind==='assign')assert.ok(nodes.has(event.job));
}
const hand=steps.findIndex(e=>e.kind==='handoff'&&e.job==='a3'&&e.window===12);
assert.equal(snapshot(steps,hand).nodes.get('a3').phase,'waiting');
assert.equal(snapshot(steps,hand+1).nodes.get('a3').phase,'ready');
assert.equal(snapshot(steps,hand).nodes.has('a4'),false);
assert.equal(snapshot(steps,steps.length-1).nodes.get('main').phase,'done');
assert.doesNotMatch(raw+read('reviews.json'), /sk-proj-|OPENAI_API_KEY|"t_start_s"|"t_end_s"|"steps"|"command"|"prompt"/);
const ids=Array.from(read('index.html').matchAll(/\bid="([^"]+)"/g),m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
for (const [,id] of read('room.mjs').matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(id),id);
for (const file of ['browser','engine','room','worker'])execFileSync(process.execPath,['--check','replay/'+file+'.mjs']);
console.log('Checked three stations, 111 records, 61 timeline entries, eight handoffs and backward seeks.');
