import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const scene=JSON.parse(readFileSync('scene/data/scene-20261116.json','utf8'));
const html=readFileSync('index.html','utf8');
assert.match(html,/id="lab-frame-mount"[^>]*><\/div>\s*<\/section>\s*<section id="assets"/);
assert.doesNotMatch(html,/study-evidence|show-study|evidence-pair|同一件设备，两种视角/);
const keys=[...html.matchAll(/data-group="(\w+)"/g)].map(m=>m[1]);
assert.deepEqual(keys,['vessels','observation','instruments','workspace']);
const directory='assets/concepts-v2/';
const ids=new Set();
let parts=0, boxes=0;
for (const key of keys) {
  const {assets,meshes}=JSON.parse(readFileSync(directory+key+'.json','utf8'));
  assert.equal(assets.length,8);
  for(const item of assets){
    const id=item.object_id;
    assert(/^[a-z_]+$/.test(id) && !ids.has(id));
    ids.add(id);
    assert(!scene.assets.some(record=>record.id===id));
    assert(item.en && item.zh && item.pieces===meshes[id].length);
    parts+=item.pieces;
    boxes+=item.collisions.length;
    for(const ext of ['glb','usdc']){
      const file=readFileSync(directory+id+'.'+ext);
      assert.equal(createHash('sha256').update(file).digest('hex'),item.checksums[ext]);
      assert.equal(file.toString('ascii',0,4),ext==='glb'?'glTF':'PXR-');
    }
    for(const mesh of meshes[id]){
      const coords=Buffer.from(mesh.points,'base64'),indices=Buffer.from(mesh.indices,'base64');
      assert(coords.length>0 && coords.length%12===0 && indices.length>0 && indices.length%12===0);
      for(let i=0;i<indices.length;i+=4) assert(indices.readUInt32LE(i)<coords.length/12);
    }
  }
}
assert.equal(ids.size,32);
console.log('Verified',ids.size,'synthetic objects,',parts,'parts,',boxes,'boxes and all GLB/USD downloads.');
