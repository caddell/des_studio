// ---------- Python engine (runs in a Web Worker so the page never freezes) ----------
const WORKER_SRC = `
let py = null;
self.onmessage = async (ev) => {
  const m = ev.data;
  if (m.type === 'init') {
    try {
      // Pages opened from file:// can only start classic workers, and Pyodide refuses those.
      // Hiding importScripts makes Pyodide load its pieces with import(), which classic workers allow.
      self.importScripts = () => { throw new Error('module mode'); };
      const {loadPyodide} = await import(m.base + 'pyodide.mjs');
      py = await loadPyodide({indexURL: m.base});
      py.unpackArchive(m.wheel, 'wheel');
      py.runPython("def _check(src):\\n    try:\\n        compile(src, '<block>', 'exec')\\n        return ''\\n    except SyntaxError as e:\\n        return str(e.lineno or 0) + '|' + str(e.msg)\\n");
      const ver = py.runPython('import simpy, sys; f"SimPy {simpy.__version__}, Python {sys.version.split()[0]}"');
      postMessage({type: 'ready', ver});
    } catch (e) { postMessage({type: 'fatal', msg: String(e && e.message || e)}); }
  }
  if (m.type === 'run') {
    let ns = null, run = null;
    try {
      ns = py.globals.get('dict')();
      py.runPython(m.code, {globals: ns, filename: '<model>'});
      run = ns.get('run_json');
      for (let r = 0; r < m.reps; r++) postMessage({type: 'rep', id: m.id, k: r + 1, out: run(m.seed, r, m.runLength, m.warmup, m.logFirst && r === 0)});
      postMessage({type: 'done', id: m.id});
    } catch (e) { postMessage({type: 'error', id: m.id, msg: String(e && e.message || e)}); }
    finally { try { run && run.destroy(); ns && ns.destroy(); } catch (e) {} }
  }
  if (m.type === 'check') {
    let r = '';
    try { r = py.globals.get('_check')(m.src); } catch (e) { r = ''; }
    postMessage({type: 'checked', id: m.id, r});
  }
};`;
const RUN_LIMIT_S = 60;          // one replication longer than this is treated as stuck
const Engine = {w: null, ready: false, ver: '', job: null, seq: 0, waits: {}};
function engineStatus(state, text, title){$('#pyDot').className='dot'+(state?' '+state:'');$('#pyTxt').textContent=text;if(title)$('#status').title=title;
  const ok=state==='ok';$('#btnRun').disabled=!ok&&!Engine.job;$('#vRun')&&($('#vRun').disabled=!ok);}
function bootPython(){
  if(Engine.w)Engine.w.terminate();
  Engine.ready=false;engineStatus('','Starting Python');
  const w=new Worker(URL.createObjectURL(new Blob([WORKER_SRC],{type:'text/javascript'})));Engine.w=w;
  w.onmessage=ev=>{const m=ev.data;
    if(m.type==='ready'){Engine.ready=true;Engine.ver=m.ver;engineStatus('ok','Ready',m.ver+' running in your browser');}
    else if(m.type==='fatal'){engineStatus('err','Offline','Python engine could not load. The first load needs internet. '+m.msg);}
    else if(m.type==='checked'){const f=Engine.waits[m.id];delete Engine.waits[m.id];f&&f(m.r);}
    else if(Engine.job&&m.id===Engine.job.id){const J=Engine.job;
      if(m.type==='rep'){J.out.push(JSON.parse(m.out));J.onProgress&&J.onProgress(m.k,J.reps);armLimit();}
      else if(m.type==='done'){endJob();J.resolve(J.out);}
      else if(m.type==='error'){endJob();J.reject(new Error(m.msg));}}};
  w.onerror=ev=>{engineStatus('err','Offline',String(ev.message||ev));};
  const bin=Uint8Array.from(atob(SIMPY_WHEEL_B64),c=>c.charCodeAt(0));
  w.postMessage({type:'init',base:PYODIDE_BASE,wheel:bin.buffer},[bin.buffer]);}
function armLimit(){const J=Engine.job;if(!J)return;clearTimeout(J.timer);J.timer=setTimeout(()=>stopEngine(`Stopped: a replication ran longer than ${RUN_LIMIT_S} s. Look for a loop that never yields or never ends.`),RUN_LIMIT_S*1000);}
function endJob(){const J=Engine.job;if(J)clearTimeout(J.timer);Engine.job=null;}
function stopEngine(why){const J=Engine.job;if(!J)return;endJob();bootPython();J.reject(Object.assign(new Error(why||'Stopped'),{stopped:true}));}
function simulate(m,{reps,seed,runLength,warmup,logFirst=true,onProgress}){
  if(!Engine.ready)return Promise.reject(new Error('Python is still starting'));
  const g=CG.gen(m);const rt=$('#runtime-src').textContent;const code=rt+'\n\n'+g.modelCode+'\n';
  const off=rt.split('\n').length+1;   // modelCode line 1 sits at this line of the executed code
  return new Promise((resolve,reject)=>{const id=++Engine.seq;
    Engine.job={id,reps,out:[],onProgress,resolve,reject:err=>reject(explainError(err,g,off,m))};armLimit();
    Engine.w.postMessage({type:'run',id,code,reps,seed,runLength,warmup,logFirst});});}
// Turn a Python traceback into "Block, line n: message" using the generator's line map.
function explainError(err,g,off,m){if(err.stopped)return err;const raw=String(err.message||err);
  const lines=[...raw.matchAll(/File "<(?:model|exec)>", line (\d+)/g)].map(x=>+x[1]-off);
  let where=null;for(let i=lines.length-1;i>=0;i--){if(g.lineMap[lines[i]]){where=g.lineMap[lines[i]];break;}}
  const last=raw.trim().split('\n').filter(Boolean).slice(-1)[0]||raw;
  const e=new Error(last.replace(/^\w*BlockError: /,''));e.raw=raw;
  if(where){const n=m.nodes.find(x=>x.id===where[0]);e.node=where[0];e.line=where[1];e.message=`${n?n.name:'Custom block'}, line ${where[1]}: ${e.message.replace(/ \(block '[^']*', /,' (')}`;}
  return e;}
function checkSyntax(src){if(!Engine.ready||Engine.job)return Promise.resolve('');const id=++Engine.seq;return new Promise(res=>{Engine.waits[id]=res;Engine.w.postMessage({type:'check',id,src});});}
$('#btnRun').onclick=async()=>{
  if(Engine.job){stopEngine('Stopped');return;}
  const iss=checkModel().filter(i=>i[0]==='err');if(iss.length){toast(iss[0][1]);select(null);return;}
  stopPlay();const s=model.settings;const btn=$('#btnRun'),lab=btn.querySelector('span');btn.classList.add('stop');lab.textContent='Stop';
  try{const reps=await simulate(model,{reps:Math.max(1,s.reps|0),seed:s.seed|0,runLength:+s.runLength,warmup:+s.warmup,onProgress:(k,n)=>{lab.textContent=`Stop ${k}/${n}`;}});
    results={reps,model:JSON.parse(JSON.stringify(model)),settings:{...s}};
    buildAnim();renderResults();$('#playbar').classList.add('on');
    toast(`${reps.length} replications done. Press play to watch, or open Results.`);
  }catch(err){console.error(err.raw||err);
    if(err.node){runError={node:err.node,line:err.line,msg:err.message};select({kind:'node',id:err.node});}
    toast(err.stopped?err.message:'Run failed: '+String(err.message||err).split('\n').filter(Boolean).slice(-1)[0],err.node||err.stopped?7000:4000);}
  finally{btn.classList.remove('stop');lab.textContent='Run';engineStatus(Engine.ready?'ok':'',Engine.ready?'Ready':'Starting Python');}};
let runError=null;

// ---------- file menu, tabs, loading ----------
function clockStr(t){const m=/^(\d{1,2}):(\d{2})$/.exec((model.settings||{}).clockStart||'');if(!m)return '';let tot=(+m[1])*60+(+m[2])+t;tot=((tot%1440)+1440)%1440;return String(Math.floor(tot/60)).padStart(2,'0')+':'+String(Math.floor(tot%60)).padStart(2,'0');}
function loadModel(m){stopPlay();model=m;sel=null;results=null;anim=null;
  model.settings=Object.assign({reps:10,seed:12345,runLength:480,warmup:0,clockStart:'08:00'},model.settings||{});
  model.pools=(model.pools||[]).map(p=>Object.assign({count:1,walk:{type:'constant',value:0},breaks:{enabled:false,first:120,every:120,duration:15,servers:1,stagger:0}},p));
  model.pools.forEach((p,i)=>{if(p.x==null){const xs=model.nodes.map(n=>n.x),ys=model.nodes.map(n=>n.y);p.x=(xs.length?Math.min(...xs):200)+i*180;p.y=(ys.length?Math.min(...ys):200)-110;}});
  for(const n of model.nodes){if(n.type==='custom')n.code=n.code??STARTER_CODE;
    if(n.type==='station'){n.staff=n.staff||{pool:'',units:1,until:''};n.breaks=n.breaks||{enabled:false,first:60,every:120,duration:10,servers:1,stagger:0};n.batch=n.batch||{enabled:false,min:10,max:20,timeout:10,mode:'individual'};n.queueCap=n.queueCap??'';n.pFail=n.pFail||0;n.maxAttempts=n.maxAttempts||1;}
    if(n.type==='source')n.types=n.types&&n.types.length?n.types:[{name:'Standard',p:1}];}
  for(const e of model.edges){e.cond=e.cond||'any';e.p=e.p??1;e.travel=e.travel||{type:'constant',value:0};}
  gEnt.innerHTML='';pool.length=0;if(gUnits)gUnits.innerHTML='';unitPool.length=0;$('#playbar').classList.remove('on');$('#legend').classList.remove('on');
  render();fitView();renderInspector();renderResults();saveLocal();}
function download(name,text,type='text/csv'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
function popMenu(menu,anchor){const r=anchor.getBoundingClientRect();menu.style.top=(r.bottom+6)+'px';menu.style.left=Math.min(r.left,innerWidth-menu.offsetWidth-240)+'px';menu.classList.toggle('on');}
document.addEventListener('mousedown',ev=>{document.querySelectorAll('.menu.on').forEach(m=>{if(!m.contains(ev.target)&&!ev.target.closest('[data-menu-anchor]'))m.classList.remove('on');});});
$('#btnFile').setAttribute('data-menu-anchor','');$('#btnFile').onclick=()=>popMenu($('#fileMenu'),$('#btnFile'));
$('#fileMenu').addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;$('#fileMenu').classList.remove('on');const a=b.dataset.a;
  if(['aft','mmc','blank'].includes(a)){loadModel(TEMPLATES(a));showView('model');}
  if(a==='open')$('#fileIn').click();
  if(a==='save'){model.studio=VERSION;download((model.name||'model').replace(/[^\w\-]+/g,'_')+'.json',JSON.stringify(model,null,2),'application/json');}
  if(a==='export')exportPy();});
$('#fileIn').onchange=e=>{const f=e.target.files[0];if(!f)return;f.text().then(t=>{try{loadModel(JSON.parse(t));toast('Model loaded');}catch(err){toast('Not a valid model file');}});e.target.value='';};
function showView(v){document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x.dataset.v===v));document.querySelectorAll('.view').forEach(x=>x.classList.toggle('on',x.id===v));
  if(v==='results')renderResults();if(v!=='model')stopPlay();if(v==='model')requestAnimationFrame(()=>{applyView();});}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>showView(b.dataset.v));
