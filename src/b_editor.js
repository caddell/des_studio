// ---------- canvas editor ----------
const svg = $('#svg');
const view = {x:0, y:0, w:1500, h:820};
function applyView(){svg.setAttribute('viewBox',`${view.x} ${view.y} ${view.w} ${view.h}`);}
const gEdges = el('g',{},svg), gNodes = el('g',{},svg), gTemp = el('g',{},svg), gEnt = el('g',{},svg);
(function defs(){const d=el('defs',{},svg);svg.insertBefore(d,svg.firstChild);
  const p=el('pattern',{id:'grid',width:24,height:24,patternUnits:'userSpaceOnUse'},d);el('circle',{cx:1,cy:1,r:1.1,fill:'#d6d3cb'},p);
  const m=el('marker',{id:'arr',viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:7,markerHeight:7,orient:'auto-start-reverse'},d);el('path',{d:'M0,0 L10,5 L0,10 z',fill:'#9a9890'},m);
  const m2=el('marker',{id:'arrS',viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:7,markerHeight:7,orient:'auto-start-reverse'},d);el('path',{d:'M0,0 L10,5 L0,10 z',fill:'#c9a227'},m2);
  const sh=el('filter',{id:'shadow',x:'-20%',y:'-20%',width:'140%',height:'160%'},d);el('feDropShadow',{dx:0,dy:1.5,stdDeviation:2,'flood-color':'#000','flood-opacity':.10},sh);
  const bg=el('rect',{x:-20000,y:-20000,width:40000,height:40000,fill:'url(#grid)',id:'bg'});svg.insertBefore(bg,gEdges);})();

function node(id){return model.nodes.find(n=>n.id===id);}
function newNode(type,x,y){
  const cnt=model.nodes.filter(n=>n.type===type).length+1;
  const base={id:nid('n'),type,x,y,name:{source:'Arrivals',station:'Station',delay:'Delay',custom:'Custom',sink:'Exit'}[type]+' '+cnt};
  if(type==='custom')base.code=STARTER_CODE;
  if(type==='source')Object.assign(base,{interarrival:{type:'exponential',mean:5},batch:1,maxArrivals:'',firstAt:'',types:[{name:'Standard',p:1}]});
  if(type==='station')Object.assign(base,{servers:1,service:tri(2,4,7),queueCap:'',pFail:0,maxAttempts:1,breaks:{enabled:false,first:60,every:120,duration:10,servers:1,stagger:0},batch:{enabled:false,min:10,max:20,timeout:10,mode:'individual'}});
  if(type==='delay')Object.assign(base,{delay:{type:'constant',value:5}});
  model.nodes.push(base);return base;}
function svgPt(evt){const p=svg.createSVGPoint();p.x=evt.clientX;p.y=evt.clientY;return p.matrixTransform(svg.getScreenCTM().inverse());}
function boxOf(n){const [w,h]=SIZE[n.type];return {x:n.x-w/2,y:n.y-h/2,w,h};}
function clip(n,tx,ty){const b=boxOf(n),cx=n.x,cy=n.y,dx=tx-cx,dy=ty-cy;if(!dx&&!dy)return [cx,cy];const sx=(b.w/2+3)/Math.abs(dx||1e-9),sy=(b.h/2+3)/Math.abs(dy||1e-9),s=Math.min(sx,sy);return [cx+dx*s,cy+dy*s];}
function edgeGeom(e){
  const a=node(e.from),b=node(e.to);if(!a||!b)return null;
  if(a===b){const bx=boxOf(a);const p0=[a.x+20,bx.y-2],p3=[a.x-20,bx.y-2];return {cubic:true,p0,p1:[a.x+70,bx.y-90],p2:[a.x-70,bx.y-90],p3};}
  const rev=model.edges.some(f=>f.from===e.to&&f.to===e.from);
  const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy)||1;const off=rev?28:0;
  const c=[mx-dy/L*off,my+dx/L*off];const p0=clip(a,c[0],c[1]),p2=clip(b,c[0],c[1]);return {p0,p1:c,p2};}
function edgePoint(g,u){if(g.cubic){const v=1-u;const f=(i)=>v*v*v*g.p0[i]+3*v*v*u*g.p1[i]+3*v*u*u*g.p2[i]+u*u*u*g.p3[i];return [f(0),f(1)];}
  const v=1-u;return [v*v*g.p0[0]+2*v*u*g.p1[0]+u*u*g.p2[0],v*v*g.p0[1]+2*v*u*g.p1[1]+u*u*g.p2[1]];}
function edgePath(g){return g.cubic?`M${g.p0} C${g.p1} ${g.p2} ${g.p3}`:`M${g.p0} Q${g.p1} ${g.p2}`;}
function edgeLabel(e){
  const outs=model.edges.filter(f=>f.from===e.from);const parts=[];
  if(e.cond==='retest')parts.push('retest');else if(e.cond==='balk')parts.push('if full');else if(e.cond==='type')parts.push(e.ctype||'type?');
  const peers=outs.filter(f=>(f.cond||'any')===(e.cond||'any')&&(f.cond!=='type'||f.ctype===e.ctype));
  if(peers.length>1){const tot=peers.reduce((s,f)=>s+(+f.p||0),0)||1;parts.push(Math.round((+e.p||0)/tot*1000)/10+'%');}
  return parts.join(' · ');}

let nodeEls={};
let poolEls={};
function poolById(id){return (model.pools||[]).find(p=>p.id===id);}
function poolBox(p){const [w,h]=poolSize(p);return {x:p.x-w/2,y:p.y-h/2,w,h};}
function render(){
  gEdges.innerHTML='';gNodes.innerHTML='';nodeEls={};poolEls={};
  $('#emptyHint').style.display=model.nodes.length?'none':'grid';
  for(const e of model.edges){const g=edgeGeom(e);if(!g)continue;const s=sel&&sel.kind==='edge'&&sel.id===e.id;
    const gg=el('g',{},gEdges);
    el('path',{d:edgePath(g),class:'edge'+(s?' sel':''),'marker-end':s?'url(#arrS)':'url(#arr)','stroke-dasharray':e.cond==='balk'?'6 4':(e.cond==='retest'?'2 4':'')},gg);
    const hit=el('path',{d:edgePath(g),class:'edgehit'},gg);hit.addEventListener('mousedown',ev=>{ev.stopPropagation();select({kind:'edge',id:e.id});});
    const lab=edgeLabel(e);if(lab){const [lx,ly]=edgePoint(g,0.5);const lg=el('g',{class:'elab'},gg);const t=el('text',{x:lx,y:ly+3.5,'text-anchor':'middle'},lg);t.textContent=lab;
      const w=lab.length*5.9+12;const r=el('rect',{x:lx-w/2,y:ly-8,width:w,height:16,rx:8},lg);lg.insertBefore(r,t);lg.style.pointerEvents='none';}}
  for(const n of model.nodes){
    const b=boxOf(n),s=sel&&sel.kind==='node'&&sel.id===n.id;
    const g=el('g',{class:'node'+(s?' sel':''),transform:`translate(${b.x},${b.y})`},gNodes);
    const ne={g,b};const pill=n.type==='source'||n.type==='sink';
    if(s)el('rect',{x:-4,y:-4,width:b.w+8,height:b.h+8,rx:pill?(b.h+8)/2:11,fill:'none',stroke:'#c9a227','stroke-width':2.5},g);
    const fill=n.type==='source'?'#141414':'#ffffff', stroke=n.type==='delay'?'#8b8d91':'#141414';const isC=n.type==='custom';
    el('rect',{width:b.w,height:b.h,rx:pill?b.h/2:8,fill,stroke,'stroke-width':n.type==='source'?0:1.4,'stroke-dasharray':n.type==='delay'?'5 4':'',filter:'url(#shadow)'},g);
    if(n.type==='station')el('rect',{x:3,y:8,width:4,height:b.h-16,rx:2,fill:'#c9a227'},g);
    if(isC){el('path',{d:`M0,8 a8,8 0 0 1 8,-8 h${b.w-16} a8,8 0 0 1 8,8 v6 h-${b.w} z`,fill:'#141414'},g);const gl=el('text',{x:10,y:11,fill:'#c9a227','font-size':10,'font-weight':700,'font-family':'ui-monospace,Menlo,monospace'},g);gl.textContent='{ } python';
      if(runError&&runError.node===n.id)el('rect',{x:-3,y:-3,width:b.w+6,height:b.h+6,rx:10,fill:'none',stroke:'#ec4647','stroke-width':2},g);}
    const tx=n.type==='station'?b.w/2+2:b.w/2;
    const t=el('text',{x:tx,y:n.type==='station'?21:(n.type==='delay'?24:(isC?34:b.h/2-2)),'text-anchor':'middle',fill:n.type==='source'?'#ffffff':'#141414','font-weight':700,'font-size':12.5},g);t.textContent=n.name;
    let sub='';const isB=n.type==='station'&&n.batch&&n.batch.enabled;
    if(n.type==='source')sub=(+n.batch>1?n.batch+' per heat · ':'')+distLabel(n.interarrival);
    if(n.type==='delay')sub=distLabel(n.delay);
    if(n.type==='sink')sub='exit';
    if(isC){const m=/"""\s*([^\n"]+)/.exec(n.code||'');sub=m?m[1].trim():'custom code';if(sub.length>26)sub=sub.slice(0,25)+'\u2026';}
    const sg=CG.surge(n,model.pools);
    if(sg)sub=`${sg.own}\u2013${sg.max} lanes · `+distLabel(n.service);
    else if(n.type==='station')sub=n.servers+(isB?(+n.servers>1?' batch servers':' batch server'):(+n.servers>1?' lanes':' lane'))+' · '+distLabel(n.service);
    const st=el('text',{x:tx,y:n.type==='station'?37:(n.type==='delay'?40:(isC?50:b.h/2+13)),'text-anchor':'middle',fill:n.type==='source'?'#c9a227':'#6b6d71','font-size':11},g);st.textContent=sub;
    if(n.type==='station'){
      const c=sg?sg.max:Math.max(1,+n.servers||1);const slots=[];const maxS=Math.min(c,16);const sw=Math.min(14,(b.w-24)/maxS-3);const tot=maxS*(sw+3)-3;let x0=(b.w-tot)/2+2;
      if(isB){const nl=Math.min(c,16),bw=Math.max(2,Math.min(40,(b.w-28)/nl-4)),tw=nl*(bw+4)-4,bx=(b.w-tw)/2+2;for(let i=0;i<nl;i++)slots.push(el('rect',{x:bx+i*(bw+4),y:63,width:bw,height:5,rx:2.5,fill:'#e7e5df'},g));ne.batch=true;}
      else if(c<=16){for(let i=0;i<c;i++){slots.push(el('rect',{x:x0+i*(sw+3),y:49,width:sw,height:14,rx:3,...(sg&&i>=sg.own?{fill:'#ffffff',stroke:'#c9a227','stroke-width':1,'stroke-dasharray':'2 2'}:{fill:'#e7e5df'})},g));}}
      else{el('rect',{x:14,y:51,width:b.w-26,height:10,rx:5,fill:'#e7e5df'},g);ne.meter=el('rect',{x:14,y:51,width:0,height:10,rx:5,fill:'#c9a227'},g);}
      ne.slots=slots;ne.sw=sw;ne.total=c;ne.own=sg?sg.own:c;
      const badges=[];if(+n.pFail>0)badges.push('retest');if(n.queueCap!==''&&n.queueCap!=null)badges.push('limit '+n.queueCap);if(n.breaks&&n.breaks.enabled)badges.push('breaks');if(isB)badges.push('batch '+n.batch.min+'-'+n.batch.max);const pl=!isB&&n.staff&&(model.pools||[]).find(p=>p.id===n.staff.pool);if(sg)badges.push('+ '+pl.name);else if(pl)badges.push(pl.name+(+n.staff.units>1?' \u00d7'+n.staff.units:'')+(n.staff.until==='@busy'?' (stay)':''));
      if(badges.length){const bt=el('text',{x:b.w-8,y:b.h-5,'text-anchor':'end',fill:'#8b8d91','font-size':9.5},g);bt.textContent=badges.join(' · ');}
      ne.qtext=el('text',{x:b.w/2,y:b.h+15,'text-anchor':'middle',fill:'#8a6a00','font-size':11,'font-weight':700},g);
    }
    if(n.type!=='station')ne.count=el('text',{x:b.w/2,y:b.h+15,'text-anchor':'middle',fill:'#55575b','font-size':11,'font-weight':700},g);
    if(n.type!=='sink'){const p=el('circle',{class:'port',cx:b.w,cy:b.h/2,r:6.5},g);p.addEventListener('mousedown',ev=>{ev.stopPropagation();startConnect(n,ev);});}
    g.addEventListener('mousedown',ev=>startDrag(n,ev));
    nodeEls[n.id]=ne;
  }
  // shared resources: a pool icon with one cell per unit, dashed links to the stations it staffs
  for(const p of (model.pools||[])){if(p.x==null)continue;const b=poolBox(p),s=sel&&sel.kind==='pool'&&sel.id===p.id;
    for(const n of model.nodes){if(n.type!=='station'||!n.staff||n.staff.pool!==p.id||(n.batch&&n.batch.enabled))continue;
      const nb=boxOf(n),cx=Math.max(nb.x,Math.min(p.x,nb.x+nb.w)),cy=Math.max(nb.y,Math.min(p.y,nb.y+nb.h));
      const px=Math.max(b.x,Math.min(cx,b.x+b.w)),py=Math.max(b.y,Math.min(cy,b.y+b.h));
      el('line',{x1:px,y1:py,x2:cx,y2:cy,stroke:'#c9a227','stroke-width':1.5,'stroke-dasharray':'2 4','stroke-linecap':'round'},gEdges);}
    const g=el('g',{class:'node pool'+(s?' sel':''),transform:`translate(${b.x},${b.y})`},gNodes);
    if(s)el('rect',{x:-4,y:-4,width:b.w+8,height:b.h+8,rx:14,fill:'none',stroke:'#c9a227','stroke-width':2.5},g);
    el('rect',{width:b.w,height:b.h,rx:11,fill:'#fffaf0',stroke:'#c9a227','stroke-width':1.6,filter:'url(#shadow)'},g);
    const ic=el('g',{transform:'translate(12,9)'},g);el('circle',{cx:5,cy:4,r:3.4,fill:'#141414'},ic);el('path',{d:'M0,14 a5,5 0 0 1 10,0 z',fill:'#141414'},ic);
    const t=el('text',{x:28,y:20,fill:'#141414','font-weight':700,'font-size':12.5},g);t.textContent=p.name;
    const cnt=el('text',{x:b.w/2,y:b.h-8,'text-anchor':'middle',fill:'#8a6a00','font-size':10.5,'font-weight':700},g);
    const c=Math.max(1,Math.round(+p.count||1)),shown=Math.min(c,40),cells=[],x0=(b.w-Math.min(c,10)*14+4)/2;
    for(let i=0;i<shown;i++){const r=el('rect',{x:x0+(i%10)*14,y:31+Math.floor(i/10)*14,width:10,height:10,rx:2.5,transform:'',fill:'#c9a227',stroke:'#8a6a00','stroke-width':1},g);cells.push(r);}
    cnt.textContent=c>40?c+' units':(c+' idle');
    g.addEventListener('mousedown',ev=>{ev.stopPropagation();if(!(sel&&sel.kind==='pool'&&sel.id===p.id))select({kind:'pool',id:p.id});const q=svgPt(ev);drag={n:p,dx:q.x-p.x,dy:q.y-p.y,moved:false};});
    poolEls[p.id]={g,b,cells,cnt,c};}
  if(anim)drawFrame(anim.t,true);
}
let drag=null;
function startDrag(n,ev){ev.stopPropagation();if(!(sel&&sel.kind==='node'&&sel.id===n.id))select({kind:'node',id:n.id});const p=svgPt(ev);drag={n,dx:p.x-n.x,dy:p.y-n.y,moved:false};}
function startConnect(n,ev){const p=svgPt(ev);drag={connect:n};gTemp.innerHTML='';drag.line=el('line',{x1:n.x+SIZE[n.type][0]/2,y1:n.y,x2:p.x,y2:p.y,stroke:'#c9a227','stroke-width':2,'stroke-dasharray':'5 4'},gTemp);}
svg.addEventListener('mousedown',ev=>{drag={pan:true,sx:ev.clientX,sy:ev.clientY,vx:view.x,vy:view.y,moved:false};});
window.addEventListener('mousemove',ev=>{if(!drag)return;
  if(drag.pan){const dx=ev.clientX-drag.sx,dy=ev.clientY-drag.sy;if(Math.abs(dx)+Math.abs(dy)>3){drag.moved=true;svg.classList.add('panning');}
    if(drag.moved){const k=view.w/svg.clientWidth;const kk=Math.max(k,view.h/svg.clientHeight);view.x=drag.vx-dx*kk;view.y=drag.vy-dy*kk;applyView();}return;}
  const p=svgPt(ev);
  if(drag.connect){drag.line.setAttribute('x2',p.x);drag.line.setAttribute('y2',p.y);return;}
  drag.n.x=Math.round((p.x-drag.dx)/10)*10;drag.n.y=Math.round((p.y-drag.dy)/10)*10;drag.moved=true;render();});
window.addEventListener('mouseup',ev=>{if(!drag)return;svg.classList.remove('panning');
  if(drag.pan){if(!drag.moved&&sel)select(null);}
  else if(drag.connect){gTemp.innerHTML='';const p=svgPt(ev);const tgt=model.nodes.find(m=>{const b=boxOf(m);return p.x>=b.x-6&&p.x<=b.x+b.w+6&&p.y>=b.y-10&&p.y<=b.y+b.h+6;});
    if(tgt){if(tgt.type==='source')toast('Arrows cannot enter an arrivals block');
      else if(tgt===drag.connect&&tgt.type!=='station')toast('Only stations can loop back to themselves (retest)');
      else{const e={id:nid('e'),from:drag.connect.id,to:tgt.id,p:1,cond:tgt===drag.connect?'retest':'any',travel:{type:'constant',value:0}};model.edges.push(e);changed();select({kind:'edge',id:e.id});}}}
  else if(drag.moved){saveLocal();}
  drag=null;});
svg.addEventListener('wheel',ev=>{ev.preventDefault();const p=svgPt(ev);const f=Math.exp(ev.deltaY*0.0015);zoomAt(p.x,p.y,f);},{passive:false});
function zoomAt(px,py,f){const nw=Math.min(8000,Math.max(300,view.w*f));f=nw/view.w;view.x=px-(px-view.x)*f;view.y=py-(py-view.y)*f;view.w*=f;view.h*=f;applyView();}
$('#zIn').onclick=()=>zoomAt(view.x+view.w/2,view.y+view.h/2,0.8);$('#zOut').onclick=()=>zoomAt(view.x+view.w/2,view.y+view.h/2,1.25);$('#zFit').onclick=()=>fitView();
function fitView(){const st=$('#stage');const W=st.clientWidth||1100,H=st.clientHeight||700;
  if(!model||!model.nodes.length){view.x=0;view.y=0;view.w=1200;view.h=1200*H/W;applyView();return;}
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const n of [...model.nodes,...(model.pools||[]).filter(p=>p.x!=null).map(p=>({...p,_pool:1}))]){const b=n._pool?poolBox(n):boxOf(n);x0=Math.min(x0,b.x);y0=Math.min(y0,b.y);x1=Math.max(x1,b.x+b.w);y1=Math.max(y1,b.y+b.h);}
  x0-=60;x1+=60;y0-=70;y1+=90;let w=x1-x0,hh=y1-y0;if(w<800){x0-=(800-w)/2;w=800;}
  const ar=W/H;if(w/hh<ar){const nw=hh*ar;x0-=(nw-w)/2;w=nw;}else{const nh=w/ar;y0-=(nh-hh)/2;hh=nh;}
  Object.assign(view,{x:x0,y:y0,w,h:hh});applyView();}
window.addEventListener('keydown',ev=>{const typing=/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  if((ev.key==='Delete'||ev.key==='Backspace')&&sel&&!typing&&$('#model').classList.contains('on')){deleteSel();ev.preventDefault();}
  if(ev.key===' '&&!typing&&document.activeElement.tagName!=='BUTTON'&&$('#model').classList.contains('on')&&anim){togglePlay();ev.preventDefault();}
  if(ev.key==='Escape'&&sel&&!typing)select(null);});
function deleteSel(){if(!sel)return;
  if(sel.kind==='pool'){const id=sel.id;model.pools=(model.pools||[]).filter(p=>p.id!==id);model.nodes.forEach(n=>{if(n.staff&&n.staff.pool===id)n.staff={pool:'',units:1,until:''};});}
  else if(sel.kind==='node'){model.edges=model.edges.filter(e=>e.from!==sel.id&&e.to!==sel.id);model.nodes=model.nodes.filter(n=>n.id!==sel.id);}
  else model.edges=model.edges.filter(e=>e.id!==sel.id);sel=null;changed();render();renderInspector();}
document.querySelectorAll('.tool').forEach(p=>{p.addEventListener('dragstart',ev=>ev.dataTransfer.setData('text/plain',p.dataset.type));
  p.addEventListener('click',()=>addAt(p.dataset.type,Math.round((view.x+view.w/2)/10)*10,Math.round((view.y+view.h/2)/10)*10));});
function addAt(type,x,y){if(type==='pool'){model.pools=model.pools||[];const k=model.pools.length+1;const p={id:nid('p'),name:k===1?'Graders':'Resource '+k,count:4,x,y,breaks:{enabled:false,first:120,every:120,duration:15,servers:1,stagger:0}};model.pools.push(p);changed();select({kind:'pool',id:p.id});return;}
  const n=newNode(type,x,y);changed();select({kind:'node',id:n.id});}
$('#stage').addEventListener('dragover',ev=>ev.preventDefault());
$('#stage').addEventListener('drop',ev=>{ev.preventDefault();const t=ev.dataTransfer.getData('text/plain');if(!SIZE[t]&&t!=='pool')return;const p=svgPt(ev);addAt(t,Math.round(p.x/10)*10,Math.round(p.y/10)*10);});
function select(s){sel=s;render();renderInspector();}
function changed(){if(results)results.stale=true;runError=null;saveLocal();}
// copy / paste blocks (with their code) inside a model, across models and between computers
document.addEventListener('copy',ev=>{if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)||!sel||sel.kind!=='node'||!$('#model').classList.contains('on'))return;
  const n=node(sel.id);if(!n)return;ev.clipboardData.setData('text/plain',JSON.stringify({desStudioBlock:1,version:VERSION,node:n},null,1));ev.preventDefault();toast('Copied "'+n.name+'"');});
document.addEventListener('paste',ev=>{if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)||!$('#model').classList.contains('on'))return;
  let d=null;try{d=JSON.parse(ev.clipboardData.getData('text/plain'));}catch(e){return;}if(!d||!d.desStudioBlock||!d.node||!SIZE[d.node.type])return;ev.preventDefault();
  const n=JSON.parse(JSON.stringify(d.node));n.id=nid('n');const names=new Set(model.nodes.map(m=>m.name));if(names.has(n.name)){let i=2;while(names.has(n.name+' '+i))i++;n.name=n.name+' '+i;}
  const src=model.nodes.find(m=>m.id===d.node.id);n.x=src?src.x+40:Math.round((view.x+view.w/2)/10)*10;n.y=src?src.y+40:Math.round((view.y+view.h/2)/10)*10;
  if(n.staff&&!(model.pools||[]).some(p=>p.id===n.staff.pool))n.staff={pool:'',units:1,until:''};else if(n.staff&&n.staff.until&&n.staff.until!=='@busy'&&!node(n.staff.until))n.staff.until='';
  model.nodes.push(n);changed();select({kind:'node',id:n.id});toast('Pasted "'+n.name+'"');});
function saveLocal(){try{localStorage.setItem('desstudio.model.v2',JSON.stringify(model));}catch(e){}}
window.addEventListener('resize',()=>{if($('#model').classList.contains('on'))fitView();});
