const lab=new URLSearchParams(location.search).get('view')==='lab';
document.getElementById('paper').hidden=lab;
document.getElementById('interactive').hidden=!lab;
document.getElementById(lab?'lab-link':'case-link').setAttribute('aria-current','page');
if(lab){
  document.querySelectorAll('#paper video').forEach(v=>{v.removeAttribute('src');v.load();});
  await import('./desk.mjs');
}
else await import('./paper.mjs');
