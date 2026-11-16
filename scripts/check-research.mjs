import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const html=readFileSync('index.html','utf8'),app=readFileSync('app.js','utf8');
const skills=JSON.parse(app.match(/const skills = (\[[\s\S]*?\n\]);/)[1]);
assert.equal(skills.length,11);
const rows=[...html.match(/class="transfer-results"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/)[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)];
const retention=[];
for(let backbone=0;backbone<3;backbone++){
  const totals=[0,0];
  for(const skill of skills){assert(skill.en&&skill.zh);assert.equal(skill.counts.length,3);skill.counts[backbone].forEach((n,i)=>{assert(Number.isInteger(n)&&n>=0&&n<=20);totals[i]+=n;});}
  const rate=totals.map(n=>(100*n/(skills.length*20)).toFixed(2)+'%');
  retention.push(100*totals[1]/totals[0]);
  const expected=[...rate,retention.at(-1).toFixed(2)+'%'];
  assert.deepEqual([...rows[backbone][1].matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(m=>m[1]),expected,'Table 1 aggregate must agree with all skill counts');
}
assert(html.includes(`${Math.min(...retention).toFixed(2)}–${Math.max(...retention).toFixed(2)}<span>%`));
assert.equal(skills.length*20*3*2,1320);
const values={};
for(const row of html.matchAll(/<tr data-collection="([^"]+)">([\s\S]*?)<\/tr>/g))values[row[1]]=[...row[2].matchAll(/<td>(.*?)<\/td>/g)].map(m=>Number(m[1].replace(/[,≈%]/g,'')));
for(let i=0;i<2;i++){
  assert.equal(values.candidates[i],values.accepted[i]+values.rejected[i]);
  assert.equal(Number((100*values.accepted[i]/values.candidates[i]).toFixed(1)),values.acceptance[i]);
  assert.equal(Number((values.accepted[i]/values.hours[i]).toFixed(2)),values.throughput[i]);
}
const gain=(values.throughput[0]/values.throughput[1]).toFixed(2);
assert(html.includes(`<strong>${gain}×</strong>`));
for(const old of ['zy9rmA1dETI','with English task annotations','10.21'])assert(!html.includes(old),`Stale public copy: ${old}`);
assert(html.includes('https://youtu.be/82E842sck00'));
console.log('Research verified: 66 skill counts, aggregate rates, retention, trial totals, collection accounting, throughput, and current video link.');
