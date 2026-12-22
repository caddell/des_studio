// ---------- inspector (setup + SimPy code) ----------
let inspTab='setup', showRuntime=false;
const DNAMES={exponential:'Exponential',normal:'Normal',triangular:'Triangular',uniform:'Uniform',lognormal:'Lognormal',constant:'Constant'};
const PNAMES={mean:'Mean',sd:'Std dev',min:'Min',mode:'Mode',max:'Max',value:'Value'};
function onEdit(){changed();render();if(inspTab==='code')drawCode();}
function F(parent,label,input){const r=h('div',{class:'f'});r.appendChild(h('label',{},label));r.appendChild(input);parent.appendChild(r);return input;}
function numIn(obj,key,o={}){const i=h('input',{type:'number',step:o.step||'any'});if(o.min!=null)i.min=o.min;i.value=obj[key]??'';if(o.ph)i.placeholder=o.ph;
  i.oninput=()=>{obj[key]=i.value===''?(o.blank??''):+i.value;if(o.int&&obj[key]!=='')obj[key]=Math.round(obj[key]);onEdit();o.after&&o.after();};return i;}
function selIn(obj,key,opts,after){const s=h('select');opts.forEach(([v,l])=>{const o=h('option',{value:v},esc(l));if(obj[key]===v)o.selected=true;s.appendChild(o);});s.onchange=()=>{obj[key]=s.value;onEdit();after&&after();};return s;}
function distEditor(parent,obj,key,title){
  const g=h('div',{class:'grp'});g.appendChild(h('div',{class:'gl'},title));parent.appendChild(g);
  const box=h('div');g.appendChild(box);
  const draw=()=>{box.innerHTML='';const d=obj[key];
    const s=h('select');Object.keys(DIST_PARAMS).forEach(k=>{const o=h('option',{value:k},DNAMES[k]);if(k===d.type)o.selected=true;s.appendChild(o);});
    s.onchange=()=>{const m=distMoments(obj[key])[0]||5;obj[key]=defaultDist(s.value,+m.toFixed(2));onEdit();draw();};F(box,'Distribution',s);
    const row=h('div',{class:'params'});box.appendChild(row);
    const cv=h('canvas',{class:'hist'}),meta=h('div',{class:'dmeta'});
    const upd=()=>{const [m,sd]=distMoments(obj[key]);meta.textContent=`mean ${fmt(m)} min · sd ${fmt(sd)}`;drawHist(cv,obj[key]);};
    for(const p of DIST_PARAMS[d.type]){const pin=h('label',{class:'pin'},PNAMES[p]);pin.appendChild(numIn(d,p,{min:0,after:upd}));row.appendChild(pin);}
    if(d.type!=='constant')box.appendChild(cv);box.appendChild(meta);requestAnimationFrame(upd);};
  draw();}
function option(parent,title,on,summary,build,toggle){
  const o=h('div',{class:'opt'});const hd=h('div',{class:'oh'});const sw=h('div',{class:'sw'+(on?' on':'')});
  hd.append(h('span',{},title),h('em',{},on?summary:''),sw);o.appendChild(hd);const body=h('div',{class:'ob'});if(on){build(body);o.appendChild(body);}
  hd.onclick=()=>{toggle(!on);onEdit();renderInspector();};parent.appendChild(o);}
function allTypes(){const s=new Set();model.nodes.filter(n=>n.type==='source').forEach(n=>(n.types||[]).forEach(t=>s.add(t.name)));return [...s];}
const blankish=v=>v===''||v==null;

function renderInspector(){
  const I=$('#insp');I.innerHTML='';const selN=sel&&sel.kind==='node'?node(sel.id):null;I.classList.toggle('code',inspTab==='code'||!!(selN&&selN.type==='custom'));
  const head=h('div',{class:'ihead'});I.appendChild(head);const body=h('div',{class:'ibody'});I.appendChild(body);
  const title=h('div',{class:'ititle'});head.appendChild(title);
  let obj=null,kind='',chip='';
  if(!sel){obj=model;chip='model';}
  else if(sel.kind==='node'){obj=node(sel.id);if(!obj){sel=null;return renderInspector();}chip={source:'arrivals',station:'station',delay:'delay',custom:'python',sink:'exit'}[obj.type];}
  else if(sel.kind==='pool'){obj=poolById(sel.id);if(!obj){sel=null;return renderInspector();}chip='resource';}
  else{obj=model.edges.find(e=>e.id===sel.id);if(!obj){sel=null;return renderInspector();}chip='route';}
  if(sel&&sel.kind==='edge'){title.appendChild(h('div',{style:'flex:1;font-size:16px;font-weight:700'},esc(node(obj.from)?.name||'?')+' &rarr; '+esc(node(obj.to)?.name||'?')));}
  else{const ni=h('input',{type:'text'});ni.value=obj.name||'';ni.oninput=()=>{obj.name=ni.value;onEdit();};title.appendChild(ni);}
  title.appendChild(h('span',{class:'chip'},chip));
  if(sel){const del=h('button',{class:'btn sm',title:'Delete (Del)'},'Delete');del.onclick=deleteSel;title.appendChild(del);}
  const seg=h('div',{class:'seg'});[['setup','Setup'],['code','SimPy code']].forEach(([k,l])=>{const b=h('button',{class:inspTab===k?'on':''},l);b.onclick=()=>{inspTab=k;renderInspector();};seg.appendChild(b);});head.appendChild(seg);
  if(inspTab==='code'){drawCode(body);return;}
  if(!sel)return modelSetup(body);
  if(sel.kind==='edge')return edgeSetup(body,obj);
  if(sel.kind==='pool')return poolSetup(body,obj);
  nodeSetup(body,obj);
}

function modelSetup(B){
  const iss=checkModel();
  if(iss.length)iss.forEach(i=>B.appendChild(h('div',{class:'issue '+i[0]},esc(i[1]))));
  else if(model.nodes.length)B.appendChild(h('div',{class:'okline',style:'margin-bottom:10px'},'Model is ready to run.'));
  const g=h('div',{class:'grp',style:'border:0;padding-top:4px'});B.appendChild(g);g.appendChild(h('div',{class:'gl'},'Run settings'));
  const S=model.settings;const sIn=(k,o)=>{const i=numIn(S,k,o);i.oninput=()=>{S[k]=i.value===''?0:+i.value;saveLocal();};return i;};
  F(g,'Replications',sIn('reps',{min:1,int:true}));F(g,'Random seed',sIn('seed',{int:true}));F(g,'Run length (min)',sIn('runLength',{min:1}));F(g,'Warm-up (min)',sIn('warmup',{min:0}));
  const c=h('input',{type:'text',placeholder:'06:30'});c.value=S.clockStart||'';c.oninput=()=>{S.clockStart=c.value;saveLocal();if(anim)drawFrame(anim.t,true);};F(g,'Clock starts at',c);
  B.appendChild(h('div',{class:'note',style:'margin-top:12px'},'Times are in minutes. Click any block or arrow to edit it, or open SimPy code to read the model as Python.'));
}

const isZeroDist=d=>!d||(d.type==='constant'&&!(+d.value>0));
function poolSetup(B,p){
  p.breaks=p.breaks||{enabled:false,first:120,every:120,duration:15,servers:1,stagger:0};
  const g=h('div',{class:'grp',style:'border:0;padding-top:4px'});B.appendChild(g);
  F(g,'How many',numIn(p,'count',{min:1,int:true,blank:1}));
  const users=model.nodes.filter(n=>n.type==='station'&&n.staff&&n.staff.pool===p.id);
  const u=h('div',{class:'grp'});B.appendChild(u);u.appendChild(h('div',{class:'gl'},'Staffs these stations'));
  if(!users.length)u.appendChild(h('div',{class:'note',style:'margin:0'},'None yet. Select a station and choose this resource under "Staffed by".'));
  users.forEach(n=>{const r=h('div',{class:'o'});const sp=h('span',{},esc(n.name)+(CG.surge(n,model.pools)?' <em class="chip">helps when busy</em>':+n.staff.units>1?` <em class="chip">${n.staff.units} each</em>`:''));sp.onclick=()=>select({kind:'node',id:n.id});r.appendChild(sp);u.appendChild(r);});
  const o=h('div',{class:'grp'});B.appendChild(o);o.appendChild(h('div',{class:'gl'},'Options'));
  const wk=!isZeroDist(p.walk);
  option(o,'Walk time',wk,wk?distLabel(p.walk)+' min each way':'',b=>{distEditor(b,p,'walk','Minutes between the pool and a station, each way');b.appendChild(h('div',{class:'note'},'Soldiers wait while a grader walks over, and the grader is unavailable while walking back. Handing off at the same station takes no walk.'));},v=>{p.walk=v?{type:'uniform',min:0.5,max:1.5}:{type:'constant',value:0};});
  const br=p.breaks;option(o,'Breaks',br.enabled,br.enabled?`${br.duration} min every ${br.every||'-'}`:'',b=>{F(b,'First break at',numIn(br,'first',{min:0}));F(b,'Repeat every',numIn(br,'every',{min:0,ph:'once'}));F(b,'Break length',numIn(br,'duration',{min:0}));F(b,'How many at a time',numIn(br,'servers',{min:1,int:true,blank:1}));F(b,'Stagger (min)',numIn(br,'stagger',{min:0}));
    b.appendChild(h('div',{class:'note'},'A unit finishes its current soldier, then goes on break.'));},v=>{br.enabled=v;});
  B.appendChild(h('div',{class:'note',style:'margin-top:10px'},'Gold cells are idle units waiting in the pool. When a station borrows one, it travels with the soldier and the cell empties until it comes back.'));
}

// stations downstream of n (for "Hold until")
function downstream(n){const seen=new Set(),st=model.edges.filter(e=>e.from===n.id).map(e=>e.to);while(st.length){const x=st.pop();if(seen.has(x)||x===n.id)continue;seen.add(x);model.edges.filter(e=>e.from===x).forEach(e=>st.push(e.to));}return model.nodes.filter(m=>seen.has(m.id));}

function customSetup(B,n){
  const top=h('div',{class:'codebar'});top.appendChild(h('div',{class:'note'},'Write what happens to a soldier here as a SimPy step. It runs exactly as written.'));B.appendChild(top);
  const wrap=h('div',{class:'ced'});const pre=h('pre',{class:'code'});const ta=h('textarea',{spellcheck:'false',autocapitalize:'off',autocomplete:'off',wrap:'off','aria-label':'Python code'});
  ta.value=n.code||'';wrap.append(pre,ta);B.appendChild(wrap);
  const msg=h('div',{class:'cmsg'});B.appendChild(msg);
  let bad=0,timer=null;
  const paint=()=>{const src=ta.value;pre.innerHTML=hl(src+'\n').split('\n').slice(0,-1).map((l,i)=>`<span class="ln${i+1===bad?' err':''}" data-n="${i+1}">${l||' '}</span>`).join('');};
  const show=(line,text,kind)=>{bad=line;msg.className='cmsg'+(kind?' '+kind:'');msg.textContent=text;paint();};
  const check=async()=>{const r=await checkSyntax(ta.value);if(ta.value!==n.code)return;if(r){const [ln,...m]=r.split('|');show(+ln,`Line ${ln}: ${m.join('|')}`,'err');}else if(!/^def\s+step\s*\(/m.test(ta.value))show(0,'Define a function called step(s).','err');else show(0,'');};
  if(runError&&runError.node===n.id)show(runError.line,runError.msg,'err');else{paint();check();}
  ta.addEventListener('input',()=>{n.code=ta.value;bad=0;msg.textContent='';msg.className='cmsg';paint();onEditQuiet();clearTimeout(timer);timer=setTimeout(check,500);});
  ta.addEventListener('keydown',ev=>{const v=ta.value,a=ta.selectionStart,z=ta.selectionEnd;
    if(ev.key==='Tab'){ev.preventDefault();if(ev.shiftKey){const ls=v.lastIndexOf('\n',a-1)+1;if(v.slice(ls,ls+4)==='    '){ta.value=v.slice(0,ls)+v.slice(ls+4);ta.selectionStart=ta.selectionEnd=Math.max(ls,a-4);}}
      else{ta.setRangeText('    ',a,z,'end');}ta.dispatchEvent(new Event('input'));}
    else if(ev.key==='Enter'){ev.preventDefault();const ls=v.lastIndexOf('\n',a-1)+1;const line=v.slice(ls,a);let ind=(/^ */.exec(line)[0]);if(/:\s*(#.*)?$/.test(line))ind+='    ';ta.setRangeText('\n'+ind,a,z,'end');ta.dispatchEvent(new Event('input'));}});
  const cs=h('details',{class:'cheat'});cs.innerHTML=`<summary>What can I use here?</summary><table>
<tr><td><code>yield env.timeout(t)</code></td><td>wait t minutes</td></tr>
<tr><td><code>rng.uniform(a, b)</code>, <code>rng.expovariate(1 / mean)</code>, <code>rng.random()</code></td><td>random numbers from this block's own stream</td></tr>
<tr><td><code>return next_block(s)</code></td><td>follow this block's arrows (weights, soldier types)</td></tr>
<tr><td><code>return go(s, "Block name")</code></td><td>take the arrow to that block</td></tr>
<tr><td><code>return leave(s)</code></td><td>the soldier leaves the system here</td></tr>
<tr><td><code>s.type</code>, <code>s.heat</code>, <code>s.id</code>, <code>s.arrive</code>, <code>s.nogo</code></td><td>what the soldier carries</td></tr>
<tr><td><code>s.attr["name"] = value</code></td><td>your own attribute, saved in the soldiers CSV</td></tr>
<tr><td><code>record("name", value)</code></td><td>tally a value; Results shows its mean and CI</td></tr>
<tr><td><code>units = yield from pools["graders"].seize(s, 1)</code><br><code>pools["graders"].release(s, units)</code></td><td>borrow and return a shared resource</td></tr>
<tr><td><code>env.now</code>, <code>stations["mdl"].nq</code></td><td>the clock, a station's queue length</td></tr>
</table><div class="note">A step without <code>yield</code> takes no time. Python's standard library can be imported.</div>`;
  B.appendChild(cs);
}
function onEditQuiet(){changed();render();}

function edgeSetup(B,e){
  const g=h('div',{class:'grp',style:'border:0;padding-top:4px'});B.appendChild(g);
  F(g,'Take this route',selIn(e,'cond',[['any','Always / by weight'],['type','Only a soldier type'],['retest','On a failed attempt'],['balk','When the queue is full']],()=>{if(e.cond==='type'&&!e.ctype)e.ctype=allTypes()[0]||'';render();renderInspector();}));
  if(e.cond==='type'){const ts=allTypes();if(!ts.includes(e.ctype))e.ctype=ts[0]||'';F(g,'Soldier type',selIn(e,'ctype',ts.map(t=>[t,t])));}
  F(g,'Weight',numIn(e,'p',{min:0}));
  g.appendChild(h('div',{class:'note'},'Routes out of the same block with the same rule split by weight (0.7 and 0.3, or 7 and 3).'));
  if(!e.travel)e.travel={type:'constant',value:0};
  distEditor(B,e,'travel','Walking time on this arrow');
}

function nodeSetup(B,n){
  const g=h('div',{class:'grp',style:'border:0;padding-top:4px'});B.appendChild(g);
  if(n.type==='source'){
    F(g,'Soldiers per heat',numIn(n,'batch',{min:1,int:true,blank:1}));
    F(g,'Total soldiers',numIn(n,'maxArrivals',{min:0,int:true,ph:'no limit'}));
    F(g,'First heat at (min)',numIn(n,'firstAt',{min:0,ph:'random'}));
    distEditor(B,n,'interarrival',+n.batch>1?'Time between heats':'Time between arrivals');
    const t=h('div',{class:'grp'});B.appendChild(t);t.appendChild(h('div',{class:'gl'},'Soldier types'));
    const drawT=()=>{t.querySelectorAll('.trow,.lnk').forEach(x=>x.remove());
      n.types.forEach((ty,i)=>{const r=h('div',{class:'trow'});const nm=h('input',{type:'text'});nm.value=ty.name;
        nm.oninput=()=>{const old=ty.name;ty.name=nm.value;model.edges.forEach(e=>{if(e.cond==='type'&&e.ctype===old)e.ctype=ty.name;});onEdit();buildLegend();};
        const w=numIn(ty,'p',{min:0});w.className='w';w.title='weight';const x=h('button',{class:'btn sm',title:'Remove'},'&times;');x.onclick=()=>{if(n.types.length>1){n.types.splice(i,1);onEdit();drawT();}};
        r.append(nm,w,x);t.appendChild(r);});
      const add=h('button',{class:'lnk'},'+ Add a type');add.onclick=()=>{n.types.push({name:'Type '+(n.types.length+1),p:0.1});onEdit();drawT();};t.appendChild(add);};
    drawT();}
  if(n.type==='station'){
    F(g,n.batch&&n.batch.enabled?'Batch servers':CG.surge(n,model.pools)?'Own lanes (servers)':'Lanes (servers)',numIn(n,'servers',{min:1,int:true,blank:1}));
    if(!(n.batch&&n.batch.enabled)&&(model.pools||[]).length){
      n.staff=n.staff||{pool:'',units:1,until:''};const sf=n.staff;
      const pick={v:sf.pool&&sf.mode==='surge'?'+'+sf.pool:sf.pool};
      const setStaff=()=>{const sg=pick.v[0]==='+',was=sf.mode==='surge';sf.pool=sg?pick.v.slice(1):pick.v;
        if(sg){const own=Math.max(1,+n.servers||1),p=poolById(sf.pool);Object.assign(sf,{mode:'surge',units:1,until:'@busy',max:sf.max||own+Math.min(2,+p.count||1),callAt:sf.callAt||Math.max(2,own)});}
        else{delete sf.mode;if(was)sf.until='';}
        onEdit();renderInspector();};
      F(g,'Staffed by',selIn(pick,'v',[['','Its own lanes only'],...model.pools.map(p=>['+'+p.id,'Own lanes + '+p.name]),...model.pools.map(p=>[p.id,p.name+' only (shared)'])],setStaff));
      if(sf.pool&&sf.mode==='surge'){const pr=h('div',{class:'params'});const pin=(l,i)=>{const p=h('label',{class:'pin'},l);p.appendChild(i);pr.appendChild(p);};
        pin('Call help at (waiting)',numIn(sf,'callAt',{min:1,int:true,blank:1}));pin('Max lanes in all',numIn(sf,'max',{min:1,int:true,blank:1}));g.appendChild(pr);
        F(g,'Back to the pool',selIn(sf,'until',[['@busy','when no one is waiting here'],['','after each soldier']]));
        g.appendChild(h('div',{class:'note',style:'margin:2px 0 0'},'When enough soldiers are waiting, a helper comes and opens one more lane, up to the maximum. If the pool is empty, the call waits until a unit is free or the line gets shorter.'));}
      else if(sf.pool){const pr=h('div',{class:'params'});const p1=h('label',{class:'pin'},'Units needed');p1.appendChild(numIn(sf,'units',{min:1,int:true,blank:1}));pr.appendChild(p1);
        const p2=h('label',{class:'pin',style:'flex:2'},'Back to the pool');p2.appendChild(selIn(sf,'until',[['','after each soldier'],['@busy','when no one is waiting here'],...downstream(n).map(m=>[m.id,'when the soldier reaches '+m.name])],()=>renderInspector()));pr.appendChild(p2);g.appendChild(pr);
        g.appendChild(h('div',{class:'note',style:'margin:2px 0 0'},sf.until==='@busy'?'Graders stay at this station while anyone is waiting here, then go back. Other stations may wait longer.':'A soldier takes a lane, then waits for a free unit. Lanes limit how many can test at once; the pool limits how many graders there are.'));}}
    distEditor(B,n,'service','Service time per soldier');
    const o=h('div',{class:'grp'});B.appendChild(o);o.appendChild(h('div',{class:'gl'},'Options'));
    const cap=!blankish(n.queueCap);
    option(o,'Queue limit',cap,cap?`max ${n.queueCap}`:'',b=>{F(b,'Max in queue',numIn(n,'queueCap',{min:0,int:true,blank:0}));b.appendChild(h('div',{class:'note'},'When full, soldiers take a "when the queue is full" arrow, or leave if there is none.'));},v=>{n.queueCap=v?5:'';});
    const rt=+n.pFail>0;
    option(o,'Fail and retest',rt,rt?`${Math.round(n.pFail*100)}%, ${n.maxAttempts} tries`:'',b=>{F(b,'Chance an attempt fails',numIn(n,'pFail',{min:0,step:0.01}));F(b,'Attempts allowed',numIn(n,'maxAttempts',{min:1,int:true,blank:1}));
      b.appendChild(h('div',{class:'note'},'A failed attempt with tries left goes back in line (or along a retest arrow). Failing the last try records a NO-GO.'));},v=>{n.pFail=v?0.1:0;n.maxAttempts=v?2:1;});
    const br=n.breaks;
    option(o,'Grader breaks',br.enabled,br.enabled?`${br.duration} min every ${br.every||'-'}`:'',b=>{F(b,'First break at',numIn(br,'first',{min:0}));F(b,'Repeat every',numIn(br,'every',{min:0,ph:'once'}));F(b,'Break length',numIn(br,'duration',{min:0}));
      F(b,'Graders at a time',numIn(br,'servers',{min:1,int:true,blank:1}));F(b,'Stagger (min)',numIn(br,'stagger',{min:0}));
      b.appendChild(h('div',{class:'note'},'A grader finishes the current soldier, then that lane closes for the break.'));},v=>{br.enabled=v;});
    const bt=n.batch;
    if(!(n.staff&&n.staff.pool))option(o,'Batch start',bt.enabled,bt.enabled?`${bt.min} to ${bt.max}${blankish(bt.timeout)?'':', '+bt.timeout+' min'}`:'',b=>{
      const pr=h('div',{class:'params'});[['min','Start at (a)'],['max','At most (b)'],['timeout','Or after (min)']].forEach(([k,l])=>{const p=h('label',{class:'pin'},l);p.appendChild(numIn(bt,k,{min:k==='timeout'?0:1,int:k!=='timeout',ph:k==='timeout'?'never':''}));pr.appendChild(p);});b.appendChild(pr);
      F(b,'Timing',selIn(bt,'mode',[['individual','Each soldier own time (mass start)'],['common','One time for the batch']]));
      b.appendChild(h('div',{class:'note'},'A batch starts when a soldiers are waiting (up to b), or when the first has waited the time limit.'));},v=>{bt.enabled=v;});
  }
  if(n.type==='delay'){distEditor(B,n,'delay','Delay time');g.appendChild(h('div',{class:'note',style:'margin:0'},'No capacity limit. Use for rest, transitions and warm-up.'));}
  if(n.type==='sink'){g.appendChild(h('div',{class:'note'},'Soldiers leave the system here and their time in system is recorded.'));}
  if(n.type==='custom'){g.remove();customSetup(B,n);}
  if(n.type!=='sink'){const outs=model.edges.filter(e=>e.from===n.id);const r=h('div',{class:'grp outs'});B.appendChild(r);r.appendChild(h('div',{class:'gl'},'Routes out'));
    if(!outs.length)r.appendChild(h('div',{class:'issue warn'},'No route out. Drag from the dot on the right edge of this block.'));
    outs.forEach(e=>{const row=h('div',{class:'o'});const sp=h('span',{},'&rarr; '+esc(node(e.to)?.name||'?')+(e.cond&&e.cond!=='any'?` <em class="chip">${esc(e.cond==='type'?e.ctype:e.cond)}</em>`:''));sp.onclick=()=>select({kind:'edge',id:e.id});
      const w=numIn(e,'p',{min:0});w.title='weight';row.append(sp,w);r.appendChild(row);});}
}

// ---------- code view ----------
function hl(src){
  const re=/(#[^\n]*)|("""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|\b(def|class|return|yield|from|with|as|if|else|elif|for|in|while|not|and|or|None|True|False|global|lambda|import|pass|try|except|break|continue)\b|\b(\d+(?:\.\d+)?)\b/g;
  let out='',last=0,m,afterDef=false;
  while((m=re.exec(src))){out+=escDef(src.slice(last,m.index));last=re.lastIndex;
    if(m[1])out+=`<span class="c">${esc(m[1])}</span>`;else if(m[2])out+=`<span class="s">${esc(m[2])}</span>`;else if(m[3]){out+=`<span class="k">${m[3]}</span>`;}else out+=`<span class="n">${m[4]}</span>`;}
  out+=escDef(src.slice(last));return out;
  function escDef(t){return esc(t).replace(/^(\s*)([A-Za-z_][A-Za-z0-9_]*)(?=\()/,'$1$2');}}
function codeLines(src,mark){const lines=hl(src).split('\n');return lines.map((l,i)=>`<span class="ln${mark&&mark(src.split('\n')[i])?' hl':''}">${l||' '}</span>`).join('');}
function exportPy(){const g=CG.gen(model,{date:new Date().toISOString().slice(0,10)});const txt=g.header+'\n'+$('#runtime-src').textContent.trim()+'\n\n\n'+g.modelCode+'\n'+g.main+'\n';
  download((model.name||'model').replace(/[^\w\-]+/g,'_')+'.py',txt,'text/x-python');}
function drawCode(target){
  const B=target||$('#insp .ibody');if(!B)return;B.innerHTML='';
  const g=CG.gen(model);let src='',mark=null,note='';
  if(sel&&sel.kind==='node'){src=g.blocks[sel.id]||'';note='This is the code that runs for this block. It updates as you edit.';}
  else if(sel&&sel.kind==='edge'){const e=model.edges.find(x=>x.id===sel.id);src=g.blocks[e.from]||'';const to=JSON.stringify(g.keys[e.to]);mark=l=>l.includes(to)&&/return|walk/.test(l);note='Routing lives in the block the arrow leaves. Highlighted lines are this arrow.';}
  else if(sel&&sel.kind==='pool'){src=(g.poolCode[sel.id]||[]).join('\n');note='A shared resource is a SimPy Resource that any station can borrow from.';}
  else if(showRuntime){src=$('#runtime-src').textContent.trim();note='Runtime library shared by every model: statistics, event log, batch rule.';}
  else{src=g.modelCode;note='The whole model. Export adds the runtime library and a main block.';}
  const bar=h('div',{class:'codebar'});bar.appendChild(h('div',{class:'note'},note));
  const cp=h('button',{class:'btn sm'},'Copy');cp.onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(src).then(()=>toast('Copied'));};
  const ex=h('button',{class:'btn sm dark'},'Export .py');ex.onclick=exportPy;bar.append(cp,ex);B.appendChild(bar);
  const pre=h('pre',{class:'code'});pre.innerHTML=codeLines(src,mark);B.appendChild(pre);
  if(!sel){const l=h('button',{class:'lnk',style:'margin-top:10px'},showRuntime?'Show model code':'Show runtime library');l.onclick=()=>{showRuntime=!showRuntime;drawCode();};B.appendChild(l);}
  const hlLine=pre.querySelector('.hl');if(hlLine)hlLine.scrollIntoView({block:'center'});
}

function checkModel(){
  const iss=[];const N=model.nodes;
  if(!N.length)return iss;
  if(!N.some(n=>n.type==='source'))iss.push(['err','Add an Arrivals block.']);
  if(!N.some(n=>n.type==='sink'))iss.push(['warn','Add an Exit block.']);
  for(const n of N){if(n.type==='sink')continue;const outs=model.edges.filter(e=>e.from===n.id);
    if(!outs.length&&n.type==='custom'){if(!/leave\(/.test(n.code||''))iss.push(['warn',`"${n.name}" has no arrows out, so its code must call leave(s).`]);}
    else if(!outs.length)iss.push(['err',`"${n.name}" has no route out.`]);
    else if(!outs.some(e=>(e.cond||'any')==='any'||e.cond==='type'))iss.push(['err',`"${n.name}" has no normal route out.`]);
    const types=outs.filter(e=>e.cond==='type');
    if(types.length&&!outs.some(e=>(e.cond||'any')==='any')){for(const t of allTypes())if(!types.some(e=>e.ctype===t))iss.push(['warn',`Soldier type "${t}" has no route out of "${n.name}".`]);}}
  const seen=new Set(),st=N.filter(n=>n.type==='source').map(n=>n.id);while(st.length){const x=st.pop();if(seen.has(x))continue;seen.add(x);model.edges.filter(e=>e.from===x).forEach(e=>st.push(e.to));}
  N.filter(n=>!seen.has(n.id)).forEach(n=>iss.push(['warn',`"${n.name}" can't be reached.`]));
  const P=model.pools||[];
  for(const n of N){
    if(n.type==='custom'&&!/^def\s+step\s*\(/m.test(n.code||''))iss.push(['err',`"${n.name}" needs a function called step(s).`]);
    if(n.type!=='station'||!n.staff||!n.staff.pool||(n.batch&&n.batch.enabled))continue;
    const p=P.find(x=>x.id===n.staff.pool);if(!p){iss.push(['err',`"${n.name}" is staffed by a resource that no longer exists.`]);continue;}
    const sg=CG.surge(n,P);
    if(sg){if(sg.max<=sg.own)iss.push(['warn',`"${n.name}" never gets help: its maximum lanes must be more than its own ${sg.own}.`]);
      if(!blankish(n.queueCap)&&+n.queueCap<sg.callAt)iss.push(['warn',`"${n.name}" never gets help: its queue limit (${n.queueCap}) is below the ${sg.callAt} waiting that calls it.`]);continue;}
    if((+n.staff.units||1)>(+p.count||1))iss.push(['err',`"${n.name}" needs ${n.staff.units} ${p.name} but there are only ${p.count}. Soldiers would wait forever.`]);
    if(n.staff.until==='@busy'){}
    else if(n.staff.until&&!downstream(n).some(m=>m.id===n.staff.until))iss.push(['warn',`"${n.name}" keeps ${p.name} until a block soldiers can't reach from there.`]);
    else if(n.staff.until){const dn=downstream(n);const mid=N.filter(m=>m!==n&&m.type==='station'&&m.staff&&m.staff.pool===p.id&&!CG.surge(m,P)&&dn.some(d=>d.id===m.id)&&(m.id===n.staff.until?false:downstream(m).some(d=>d.id===n.staff.until)));
      if(mid.length)iss.push(['warn',`Soldiers keep ${p.name} from "${n.name}" and need more at "${mid[0].name}" on the way. With a small pool that can deadlock.`]);}}
  return iss;}
