// ---------- Python engine ----------
async function bootPython(){
  try{
    await new Promise((res,rej)=>{const s=document.createElement('script');s.src=PYODIDE_BASE+'pyodide.js';s.onload=res;s.onerror=()=>rej(new Error('Could not load Pyodide from '+PYODIDE_BASE));document.head.appendChild(s);});
    $('#pyTxt').textContent='Starting Python';
    pyodide=await loadPyodide({indexURL:PYODIDE_BASE});
    const bin=Uint8Array.from(atob(SIMPY_WHEEL_B64),c=>c.charCodeAt(0));
    pyodide.unpackArchive(bin.buffer,'wheel');
    const ver=pyodide.runPython('import simpy, sys; f"SimPy {simpy.__version__}, Python {sys.version.split()[0]}"');
    $('#pyDot').className='dot ok';$('#pyTxt').textContent='Ready';$('#status').title=ver+' running in your browser';$('#btnRun').disabled=false;$('#vRun')&&($('#vRun').disabled=false);
  }catch(err){console.error(err);$('#pyDot').className='dot err';$('#pyTxt').textContent='Offline';$('#status').title='Python engine could not load. The first load needs internet. '+err;}
}
async function simulate(m,{reps,seed,runLength,warmup,logFirst=true,onProgress}){
  const g=CG.gen(m);const code=$('#runtime-src').textContent+'\n\n'+g.modelCode+'\n';
  const ns=pyodide.globals.get('dict')();
  try{pyodide.runPython(code,{globals:ns});}catch(err){ns.destroy();throw err;}
  const run=ns.get('run_json');const out=[];
  try{for(let r=0;r<reps;r++){out.push(JSON.parse(run(seed,r,runLength,warmup,logFirst&&r===0)));onProgress&&onProgress(r+1,reps);await new Promise(z=>setTimeout(z,0));}}
  finally{run.destroy();ns.destroy();}
  return out;}
$('#btnRun').onclick=async()=>{
  const iss=checkModel().filter(i=>i[0]==='err');if(iss.length){toast(iss[0][1]);select(null);return;}
  stopPlay();const s=model.settings;const btn=$('#btnRun'),lab=btn.querySelector('span');btn.disabled=true;
  try{const reps=await simulate(model,{reps:Math.max(1,s.reps|0),seed:s.seed|0,runLength:+s.runLength,warmup:+s.warmup,onProgress:(k,n)=>{lab.textContent=`${k} / ${n}`;}});
    results={reps,model:JSON.parse(JSON.stringify(model)),settings:{...s}};
    buildAnim();renderResults();$('#playbar').classList.add('on');
    toast(`${reps.length} replications done. Press play to watch, or open Results.`);
  }catch(err){console.error(err);toast('Run failed: '+String(err.message||err).split('\n').filter(Boolean).slice(-1)[0]);}
  finally{btn.disabled=false;lab.textContent='Run';}};

// ---------- file menu, tabs, loading ----------
function clockStr(t){const m=/^(\d{1,2}):(\d{2})$/.exec((model.settings||{}).clockStart||'');if(!m)return '';let tot=(+m[1])*60+(+m[2])+t;tot=((tot%1440)+1440)%1440;return String(Math.floor(tot/60)).padStart(2,'0')+':'+String(Math.floor(tot%60)).padStart(2,'0');}
function loadModel(m){stopPlay();model=m;sel=null;results=null;anim=null;
  model.settings=Object.assign({reps:10,seed:12345,runLength:480,warmup:0,clockStart:'08:00'},model.settings||{});
  for(const n of model.nodes){if(n.type==='station'){n.breaks=n.breaks||{enabled:false,first:60,every:120,duration:10,servers:1,stagger:0};n.batch=n.batch||{enabled:false,min:10,max:20,timeout:10,mode:'individual'};n.queueCap=n.queueCap??'';n.pFail=n.pFail||0;n.maxAttempts=n.maxAttempts||1;}
    if(n.type==='source')n.types=n.types&&n.types.length?n.types:[{name:'Standard',p:1}];}
  for(const e of model.edges){e.cond=e.cond||'any';e.p=e.p??1;e.travel=e.travel||{type:'constant',value:0};}
  gEnt.innerHTML='';pool.length=0;$('#playbar').classList.remove('on');$('#legend').classList.remove('on');
  render();fitView();renderInspector();renderResults();saveLocal();}
function download(name,text,type='text/csv'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
function popMenu(menu,anchor){const r=anchor.getBoundingClientRect();menu.style.top=(r.bottom+6)+'px';menu.style.left=Math.min(r.left,innerWidth-menu.offsetWidth-240)+'px';menu.classList.toggle('on');}
document.addEventListener('mousedown',ev=>{document.querySelectorAll('.menu.on').forEach(m=>{if(!m.contains(ev.target)&&!ev.target.closest('[data-menu-anchor]'))m.classList.remove('on');});});
$('#btnFile').setAttribute('data-menu-anchor','');$('#btnFile').onclick=()=>popMenu($('#fileMenu'),$('#btnFile'));
$('#fileMenu').addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;$('#fileMenu').classList.remove('on');const a=b.dataset.a;
  if(['aft','mmc','blank'].includes(a)){loadModel(TEMPLATES(a));showView('model');}
  if(a==='open')$('#fileIn').click();
  if(a==='save')download((model.name||'model').replace(/[^\w\-]+/g,'_')+'.json',JSON.stringify(model,null,2),'application/json');
  if(a==='export')exportPy();});
$('#fileIn').onchange=e=>{const f=e.target.files[0];if(!f)return;f.text().then(t=>{try{loadModel(JSON.parse(t));toast('Model loaded');}catch(err){toast('Not a valid model file');}});e.target.value='';};
function showView(v){document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x.dataset.v===v));document.querySelectorAll('.view').forEach(x=>x.classList.toggle('on',x.id===v));
  if(v==='results')renderResults();if(v!=='model')stopPlay();if(v==='model')requestAnimationFrame(()=>{applyView();});}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>showView(b.dataset.v));
