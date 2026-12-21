import { cpSync, mkdirSync, readdirSync, statSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const output = path.resolve('dist');
if (path.resolve(projectRoot) !== process.cwd() || path.dirname(output) !== process.cwd() || path.basename(output) !== 'dist') throw new Error('Run this build from the project root');
// Only the verified, generated output directory is replaced.
rmSync(output, { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
for (const item of ['index.html', 'styles.css', 'app.js', 'assets', 'scene', 'replay', 'tasks']) cpSync(item, path.join('dist', item), { recursive: true });
// Version the embedded document as well as its scripts and styles: an iframe
// navigation can otherwise retain an older scene/index.html after a release.
const viewerVersion = createHash('sha256');
for (const file of ['scene/index.html', 'scene/scene.css', 'scene/viewer.mjs', 'scene/exhibit.mjs', 'assets/instruments/catalog.json', 'scene/math.mjs', 'scene/data/scene-20261116.json', 'styles.css']) viewerVersion.update(readFileSync(file));
const sceneVersion = viewerVersion.digest('hex').slice(0, 12);
writeFileSync('dist/app.js', readFileSync('dist/app.js', 'utf8').replace('__LAB_VIEWER_VERSION__', sceneVersion));
// New releases must not reuse a browser's cached stylesheet or application script.
let html = readFileSync('dist/index.html', 'utf8');
for (const file of ['styles.css', 'app.js', 'assets/equipment.js', 'assets/instruments.mjs']) {
  const digest = createHash('sha256').update(readFileSync(path.join('dist', file)));
  if (file === 'assets/instruments.mjs') {
    digest.update(readFileSync('assets/instrument-viewer.mjs')).update(readFileSync('assets/instruments/catalog.json'));
  }
  const hash = digest.digest('hex').slice(0, 12);
  html = html.replace(`"${file}"`, `"${file}?v=${hash}"`);
}
writeFileSync('dist/index.html', html);
let sceneHtml = readFileSync('dist/scene/index.html', 'utf8');
const sharedStyleHash = createHash('sha256').update(readFileSync('styles.css')).digest('hex').slice(0, 12);
sceneHtml = sceneHtml.replace('"../styles.css"', `"../styles.css?v=${sharedStyleHash}"`);
for (const file of ['scene.css', 'viewer.mjs']) {
  const digest = createHash('sha256').update(readFileSync(path.join('scene', file)));
  if (file === 'viewer.mjs') digest.update(readFileSync('scene/exhibit.mjs')).update(readFileSync('assets/instruments/catalog.json'));
  const hash = digest.digest('hex').slice(0, 12);
  sceneHtml = sceneHtml.replace(`"${file}"`, `"${file}?v=${hash}"`);
}
writeFileSync('dist/scene/index.html', sceneHtml);
// Bind the frame data, model events, workers and embedded scene to one release.
const replayDigest = createHash('sha256').update(sceneVersion);
for (const file of readdirSync('replay').sort()) replayDigest.update(readFileSync(path.join('replay', file)));
const replayVersion = replayDigest.digest('hex').slice(0, 12);
for (const filename of ['index.html', 'room.mjs', 'browser.mjs']) {
  const file = path.join('dist/replay', filename);
  const body = readFileSync(file, 'utf8').replace('__SCENE__', sceneVersion)
    .replace(/(room\.css|room\.mjs|engine\.mjs|browser\.mjs|worker\.mjs|optics\.json|reviews\.json)(?=["'])/g, '$1?v=' + replayVersion);
  writeFileSync(file, body);
}
// Keep Python source, interpreter, recorded trace and task UI in lockstep.
const taskDigest=createHash('sha256').update(sceneVersion).update(replayVersion);
for(const name of ['tasks','tasks/vendor']){
  for(const f of readdirSync(name).sort()){
    const file=path.join(name,f);
    if(statSync(file).isFile())taskDigest.update(readFileSync(file));
  }
}
const taskVersion=taskDigest.digest('hex').slice(0,12);
for(const f of ['index.html','entry.mjs','paper.mjs','desk.mjs','runtime.mjs','reader-worker.mjs']){
  const file=path.join('dist/tasks',f);
  writeFileSync(file,readFileSync(file,'utf8').replace('__SCENE__',sceneVersion)
    .replace(/(room\.css|desk\.css|paper\.css|entry\.mjs|paper\.mjs|case\.mjs|teaching-poster\.jpg|skill-acquisition\.mp4|skill-acquisition\.en\.vtt|desk\.mjs|engine\.mjs|runtime\.mjs|reader-worker\.mjs|micropython\.mjs|micropython\.wasm|reader\.py|session\.json)(?=["'])/g,'$1?v='+taskVersion));
}
let bytes = 0;
function total(dir) { for (const item of readdirSync(dir)) { const entry = path.join(dir, item); const stat = statSync(entry); if (stat.isDirectory()) total(entry); else bytes += stat.size; } }
total('dist');
console.log(`Built static website: dist/ (${(bytes / 1e6).toFixed(1)} MB)`);
