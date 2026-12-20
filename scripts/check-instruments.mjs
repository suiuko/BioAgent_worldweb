import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';

const base = 'assets/instruments/';
const read = file => readFileSync(base + file);
const {labdojo, chemlab, categories, items} = JSON.parse(read('catalog.json'));
const credits = read('CREDITS.md').toString();
const scene = JSON.parse(readFileSync('scene/data/scene-20261116.json'));
const html = readFileSync('index.html', 'utf8');
const lab = readFileSync('scene/index.html','utf8');
assert.match(credits, /creativecommons\.org\/licenses\/by-nc\/4\.0\//);
assert.match(credits, /creativecommons\.org\/licenses\/by\/4\.0\//);
assert.match(html, /aria-controls="instrument-library" aria-pressed="true"/);
assert.match(html, /id="synthetic-library" hidden/);
assert.match(html, /id="instrument-place"/);
assert.match(lab, /id="exhibit-panel"/);
assert.match(lab, /id="view-exhibit"/);
assert(!html.includes('instrument-credits') && !html.includes('instrument-source'));
assert(html.includes('Third-party notices') && lab.includes('Third-party notices'));
for(const name of ['pylabrobot-pf400','robodojo','ufactory-xarm6']) {
  assert(credits.includes('LICENSE-'+name) && read('LICENSE-'+name).length>1000);
}
assert.equal(items.length, 98);
for(const key of ['id','ref','source','sha256','original']) assert.equal(new Set(items.map(item=>item[key])).size,items.length);
assert.deepEqual(items.filter(i=>i.partial).map(i=>i.ref).sort(),['maglev_line','planar_motor_platform','rail_arm']);
assert.equal(categories.length,4);
for(const group of categories) assert.equal(items.filter(i=>i.category===group.id).length,group.count);
assert.equal(readdirSync(base).length, 2 * items.length + 5);
let transformed=0;
for (const item of items) {
  const {id, name, short, en, zh, sha256, blob, chem, meshes, source, original} = item;
  assert(/^[a-z0-9_]+$/.test(id) && name && short && en && zh);
  assert(/^[a-f0-9]{64}$/.test(original) && /^[a-f0-9]{40}$/.test(blob));
  assert([item.yaw,item.pitch,item.tilt].every(Number.isFinite));
  assert(!scene.assets.some(record => record.id === id), 'External model in registered scene');
  assert(credits.includes(labdojo + '/labdojo/panel/models/' + source));
  if (chem) assert(chem.endsWith('/' + id) && credits.includes(chemlab + '/' + chem));
  const glb = read(id + '.glb'), webp = read(id + '.webp');
  assert(glb.length < 32 * 1024 * 1024);
  assert.equal(createHash('sha256').update(glb).digest('hex'), sha256);
  if (original === sha256) assert.equal(createHash('sha1').update('blob ' + glb.length + '\0').update(glb).digest('hex'), blob);
  else transformed++;
  assert.equal(glb.toString('ascii', 0, 4), 'glTF');
  assert.equal(glb.readUInt32LE(4), 2);
  assert.equal(glb.readUInt32LE(8), glb.length);
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  assert.equal(json.meshes.length, meshes);
  assert(!json.animations?.length && !json.extensionsRequired?.includes('EXT_meshopt_compression'));
  assert([...json.buffers, ...(json.images || [])].every(res => !res.uri));
  assert.equal(webp.toString('ascii', 8, 12), 'WEBP');
  assert.equal(webp.readUInt32LE(4) + 8, webp.length);
}
console.log('Verified',items.length,'display models, including',transformed,'static conversions, plus thumbnails, coverage and notices.');
