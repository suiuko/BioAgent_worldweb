import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const scene = JSON.parse(readFileSync('scene/data/scene-20261116.json','utf8'));
const js = readFileSync('assets/equipment.js','utf8');
const records = JSON.parse(js.match(/const records = (\[[\s\S]*?\n\]);/)[1]);
assert.deepEqual(records.map(row=>row.id),['capper_01','six_well_plate','six_well_plate_cover','waterbath_01']);
const figures = {
  real:[3490,1753,'c1f5e732f57b1f3ef03bac45a3b3517ca516f5b738878ca7931eb552455cb255'],
  simulation:[2916,1618,'16b08e3117e5d599dc2fc59ed9f4bf03578fa522cfd96eb5e594c451d901314d']
};
for (const [key,[width,height,hash]] of Object.entries(figures)) {
  assert.equal(createHash('sha256').update(readFileSync('assets/paper-'+key+'-executions-20261116.webp')).digest('hex'),hash);
  for(const row of records) {
    const source=scene.assets.find(item=>item.id===row.id);
    assert.deepEqual(row.name,source.name);
    assert.deepEqual(row.geometry,source.geometry);
    const [x,y,w,h]=row.panels[key];
    assert(x>=0 && y>=0 && w>0 && h>0 && x+w<=width && y+h<=height);
  }
}
const {assets,meshes}=JSON.parse(readFileSync('assets/concepts-v1.json','utf8'));
assert.equal(assets.length,12);
assert.equal(new Set(assets.map(a=>a.object_id)).size,assets.length);
for (const item of assets) {
  assert(!scene.assets.some(record=>record.id===item.object_id));
  assert(item.en && item.zh && item.pieces===meshes[item.object_id].length);
  for (const mesh of meshes[item.object_id]) {
    const coords=Buffer.from(mesh.points,'base64'), indices=Buffer.from(mesh.indices,'base64');
    assert(coords.length>0 && coords.length%12===0 && indices.length>0 && indices.length%12===0);
    for(let i=0;i<indices.length;i+=4) assert(indices.readUInt32LE(i)<coords.length/12);
  }
}
console.log('Verified four paired paper objects, original figure hashes and twelve separate synthetic assets.');
