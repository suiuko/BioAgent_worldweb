// Import only the independently generated static props. Never copy research/ or raw runs.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const root = process.argv[2];
if (!root) throw new Error('Pass the directory produced by BioagentNav export-equipment.');
const groups = {
  vessels: {conical_flask:'Conical flask', glass_beaker:'Beaker', amber_bottle:'Amber bottle', measuring_cylinder:'Graduated cylinder',
    wash_bottle:'Wash bottle', tube_stand:'Tube rack', slide_case:'Slide case', vial_carrier:'Vial tray'},
  observation: {stereo_scope:'Stereo microscope', tripod_camera:'Tripod camera', ring_magnifier:'Ring magnifier', light_booth:'Light booth',
    inspection_scope:'Inspection scope', bench_scale:'Digital scale', bench_meter:'Bench meter', digital_timer:'Digital timer'},
  instruments: {optical_reader:'Optical reader', bench_supply:'Bench supply', flatbed_scanner:'Flatbed scanner', laptop:'Laptop',
    label_printer:'Label printer', code_reader:'Barcode reader', status_tower:'Signal tower', desk_display:'Display'},
  workspace: {utility_cart:'Utility cart', rolling_stool:'Rolling stool', glove_dispenser:'Glove dispenser', step_bin:'Pedal bin',
    task_light:'Inspection lamp', workbench:'Workbench', drawer_unit:'Drawer cabinet', parts_tray:'Parts tray'}
};
const catalog=JSON.parse(readFileSync(join(root,'catalog.json'),'utf8'));
const packed=readFileSync(join(root,'index.html'),'utf8').split('id="data">')[1].split('</script>')[0];
const {meshes,assets}=JSON.parse(packed);
assert.deepEqual(assets,catalog.assets);
assert.equal(catalog.frame,'synthetic_catalog');
const directory='assets/concepts-v2';
mkdirSync(directory,{recursive:true});
for (const [group,labels] of Object.entries(groups)) {
  const payload={assets:[],meshes:{}};
  for (const [id,en] of Object.entries(labels)) {
    const item=assets.find(a=>a.object_id===id);
    assert(item && item.source==='synthetic' && !item.execution_ready && !item.parts_are_measured);
    const checksums={};
    for (const [ext,kind,basename] of [['glb','glb','canonical.glb'],['usdc','usd','static.usdc']]) {
      const file=readFileSync(join(root,id,basename));
      assert.equal(createHash('sha256').update(file).digest('hex'),item[kind+'_sha256']);
      checksums[ext]=item[kind+'_sha256'];
      writeFileSync(join(directory,id+'.'+ext),file);
    }
    payload.assets.push({object_id:id,zh:item.label,en,pieces:item.parts.length,collisions:item.collisions,checksums});
    payload.meshes[id]=meshes[id];
  }
  writeFileSync(join(directory,group+'.json'),JSON.stringify(payload));
  console.log(group,payload.assets.length);
}
