// ---------- statistics ----------
const TT=[0,12.706,4.303,3.182,2.776,2.571,2.447,2.365,2.306,2.262,2.228,2.201,2.179,2.160,2.145,2.131,2.120,2.110,2.101,2.093,2.086,2.080,2.074,2.069,2.064,2.060,2.056,2.052,2.048,2.045,2.042];
function tcrit(df){if(df<1)return NaN;if(df<=30)return TT[df];const z=1.959964;return z+(z**3+z)/(4*df)+(5*z**5+16*z**3+3*z)/(96*df*df);}
function ci(xs){const n=xs.length;const m=xs.reduce((a,b)=>a+b,0)/(n||1);if(n<2)return {m,hw:NaN,sd:NaN,n};const sd=Math.sqrt(xs.reduce((a,b)=>a+(b-m)**2,0)/(n-1));return {m,sd,n,hw:tcrit(n-1)*sd/Math.sqrt(n)};}
function pm(c,d=2){return `${fmt(c.m,d)}${isNaN(c.hw)?'':` <span class="hw">&plusmn; ${fmt(c.hw,d)}</span>`}`;}
function stationAgg(reps){const names=reps[0].stations.map(s=>s.name);return reps[0].stations.map((s0,j)=>{const g=k=>ci(reps.map(r=>r.stations[j][k]));return {name:s0.name,c:s0.c,isBatch:!!s0.isBatch,batches:g('batches'),bsize:g('bsize'),timeouts:g('timeouts'),bsizes:reps.flatMap(r=>r.stations[j].bsizes||[]),util:g('util'),brk:g('brk'),Lq:g('Lq'),Wq:g('Wq'),maxq:g('maxq'),served:g('served'),balked:g('balked'),retests:g('retests'),nogo:g('nogo'),svc:g('svc'),...(s0.max_lanes?{max_lanes:s0.max_lanes,help:g('help'),helped:g('helped')}:{})};});}
function poolAgg(reps){return (reps[0].pools||[]).map((p0,j)=>{const g=k=>ci(reps.map(r=>r.pools[j][k]));return {name:p0.name,c:p0.c,util:g('util'),brk:g('brk'),Lq:g('Lq'),Wq:g('Wq'),seizes:g('seizes')};});}
function recAgg(reps){const names=[...new Set(reps.flatMap(r=>Object.keys(r.records||{})))];return names.map(k=>{const v=reps.map(r=>(r.records||{})[k]).filter(Boolean);return {name:k,mean:ci(v.map(x=>x.mean)),n:ci(v.map(x=>x.n)),min:Math.min(...v.map(x=>x.min)),max:Math.max(...v.map(x=>x.max))};});}
function sysAgg(reps){const g=k=>ci(reps.map(r=>r.summary[k]));return {tis:g('tis'),makespan:g('makespan'),thru:g('thru'),wip:g('wip'),exited:g('exited'),balked:g('balked'),nogo:g('nogo'),created:g('created')};}

// ---------- charts ----------
const tip=$('#tip');function showTip(ev,html){tip.innerHTML=html;tip.style.display='block';const x=Math.min(ev.clientX+14,innerWidth-tip.offsetWidth-8);tip.style.left=x+'px';tip.style.top=(ev.clientY+14)+'px';}function hideTip(){tip.style.display='none';}
function niceMax(v){if(v<=0)return 1;const p=10**Math.floor(Math.log10(v));const f=v/p;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p;}
function hbar(container,rows,{unit='',pct=false,color='#3a3b3e'}={}){
  const W=container.clientWidth||600,lw=170,rh=26,H=rows.length*rh+30,pr=60;
  const s=el('svg',{viewBox:`0 0 ${W} ${H}`,height:H});container.innerHTML='';container.appendChild(s);
  const vmax=niceMax(Math.max(...rows.map(r=>r.m+(isNaN(r.hw)?0:r.hw)),pct?1:0.0001));const xs=v=>lw+(W-lw-pr)*v/vmax;
  for(let i=0;i<=4;i++){const v=vmax*i/4;el('line',{x1:xs(v),x2:xs(v),y1:4,y2:H-22,class:'gridl'},s);const t=el('text',{x:xs(v),y:H-6,'text-anchor':'middle'},s);t.textContent=pct?Math.round(v*100)+'%':+v.toFixed(2);}
  rows.forEach((r,i)=>{const y=8+i*rh;const t=el('text',{x:lw-10,y:y+13,'text-anchor':'end',fill:'#141414'},s);t.textContent=r.name;
    const w=Math.max(0,xs(r.m)-lw);el('rect',{x:lw,y:y+3,width:w,height:rh-10,rx:4,fill:color},s);
    if(!isNaN(r.hw)&&r.hw>0){const a=xs(Math.max(0,r.m-r.hw)),b=xs(r.m+r.hw),cy=y+3+(rh-10)/2;el('line',{x1:a,x2:b,y1:cy,y2:cy,stroke:'#141414','stroke-width':1.5},s);el('line',{x1:a,x2:a,y1:cy-5,y2:cy+5,stroke:'#141414','stroke-width':1.5},s);el('line',{x1:b,x2:b,y1:cy-5,y2:cy+5,stroke:'#141414','stroke-width':1.5},s);}
    const vt=el('text',{x:xs(r.m+(isNaN(r.hw)?0:r.hw))+8,y:y+13},s);vt.textContent=pct?(r.m*100).toFixed(1)+'%':fmt(r.m)+unit;
    const hit=el('rect',{x:0,y:y,width:W,height:rh,fill:'transparent'},s);
    hit.addEventListener('mousemove',ev=>showTip(ev,`<b>${esc(r.name)}</b><br>mean ${pct?(r.m*100).toFixed(1)+'%':fmt(r.m)+unit}${isNaN(r.hw)?'':`<br>95% CI ${pct?((r.m-r.hw)*100).toFixed(1)+'% to '+((r.m+r.hw)*100).toFixed(1)+'%':fmt(r.m-r.hw)+' to '+fmt(r.m+r.hw)}`}`));hit.addEventListener('mouseleave',hideTip);});}
function lineChart(container,series,{xlab='',ylab='',step=true,xfmt=v=>fmt(v,0)}={}){
  const W=container.clientWidth||700,H=260,ml=46,mr=14,mt=10,mb=34;container.innerHTML='';
  const s=el('svg',{viewBox:`0 0 ${W} ${H}`,height:H});container.appendChild(s);
  if(!series.length){const t=el('text',{x:W/2,y:H/2,'text-anchor':'middle'},s);t.textContent='Select a station';return;}
  const xmax=Math.max(...series.map(se=>se.pts.length?se.pts[se.pts.length-1][0]:0))||1;const ymax=niceMax(Math.max(1,...series.flatMap(se=>se.pts.map(p=>p[1]))));
  const X=v=>ml+(W-ml-mr)*v/xmax,Y=v=>mt+(H-mt-mb)*(1-v/ymax);
  for(let i=0;i<=4;i++){const v=ymax*i/4;el('line',{x1:ml,x2:W-mr,y1:Y(v),y2:Y(v),class:'gridl'},s);const t=el('text',{x:ml-6,y:Y(v)+4,'text-anchor':'end'},s);t.textContent=+v.toFixed(1);}
  for(let i=0;i<=6;i++){const v=xmax*i/6;const t=el('text',{x:X(v),y:H-16,'text-anchor':'middle'},s);t.textContent=xfmt(v);}
  const xl=el('text',{x:(W+ml)/2,y:H-2,'text-anchor':'middle'},s);xl.textContent=xlab;
  for(const se of series){let d='';se.pts.forEach((p,i)=>{if(i===0)d+=`M${X(p[0])},${Y(p[1])}`;else d+=step?`H${X(p[0])}V${Y(p[1])}`:`L${X(p[0])},${Y(p[1])}`;});if(se.pts.length)d+=`H${X(xmax)}`;el('path',{d,fill:'none',stroke:se.color,'stroke-width':2,'stroke-linejoin':'round'},s);}
  const cross=el('line',{y1:mt,y2:H-mb,stroke:'#8b8d91','stroke-dasharray':'3 3',visibility:'hidden'},s);
  const hit=el('rect',{x:ml,y:mt,width:W-ml-mr,height:H-mt-mb,fill:'transparent'},s);
  hit.addEventListener('mousemove',ev=>{const p=s.createSVGPoint();p.x=ev.clientX;p.y=ev.clientY;const q=p.matrixTransform(s.getScreenCTM().inverse());const xv=(q.x-ml)/(W-ml-mr)*xmax;cross.setAttribute('x1',q.x);cross.setAttribute('x2',q.x);cross.setAttribute('visibility','visible');
    const rows=series.map(se=>{let v=0;for(const pt of se.pts){if(pt[0]<=xv)v=pt[1];else break;}return `<div><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${se.color};margin-right:6px"></i>${esc(se.name)}: <b>${v}</b></div>`;}).join('');
    showTip(ev,`<div style="color:var(--text3)">${xfmt(xv)}</div>${rows}`);});
  hit.addEventListener('mouseleave',()=>{cross.setAttribute('visibility','hidden');hideTip();});}
function histChart(container,xs,{xlab='minutes'}={}){
  const W=container.clientWidth||600,H=240,ml=46,mr=14,mt=10,mb=34;container.innerHTML='';const s=el('svg',{viewBox:`0 0 ${W} ${H}`,height:H});container.appendChild(s);
  if(!xs.length){const t=el('text',{x:W/2,y:H/2,'text-anchor':'middle'},s);t.textContent='No completed entities after warm-up';return;}
  const lo=Math.min(...xs),hi=Math.max(...xs);const nb=Math.min(40,Math.max(8,Math.ceil(Math.sqrt(xs.length))));const bw=(hi-lo)/nb||1;const bins=new Array(nb).fill(0);xs.forEach(x=>{bins[Math.min(nb-1,Math.floor((x-lo)/bw))]++;});
  const ymax=niceMax(Math.max(...bins));const X=v=>ml+(W-ml-mr)*(v-lo)/((hi-lo)||1),Y=v=>mt+(H-mt-mb)*(1-v/ymax);
  for(let i=0;i<=4;i++){const v=ymax*i/4;el('line',{x1:ml,x2:W-mr,y1:Y(v),y2:Y(v),class:'gridl'},s);const t=el('text',{x:ml-6,y:Y(v)+4,'text-anchor':'end'},s);t.textContent=Math.round(v);}
  bins.forEach((c,i)=>{const x0=X(lo+i*bw)+1,x1=X(lo+(i+1)*bw)-1;const r=el('rect',{x:x0,y:Y(c),width:Math.max(1,x1-x0),height:Y(0)-Y(c),rx:2,fill:'#c9a227'},s);
    r.addEventListener('mousemove',ev=>showTip(ev,`${fmt(lo+i*bw,1)} to ${fmt(lo+(i+1)*bw,1)} min<br><b>${c}</b> soldiers`));r.addEventListener('mouseleave',hideTip);});
  for(let i=0;i<=5;i++){const v=lo+(hi-lo)*i/5;const t=el('text',{x:X(v),y:H-16,'text-anchor':'middle'},s);t.textContent=fmt(v,0);}
  const m=xs.reduce((a,b)=>a+b,0)/xs.length;el('line',{x1:X(m),x2:X(m),y1:mt,y2:H-mb,stroke:'#8a6a00','stroke-width':1.5,'stroke-dasharray':'4 3'},s);const mt_=el('text',{x:X(m)+5,y:mt+12,fill:'#8a6a00'},s);mt_.textContent='mean '+fmt(m,1);
  const xl=el('text',{x:(W+ml)/2,y:H-2,'text-anchor':'middle'},s);xl.textContent=xlab;}

function batchChart(container,bs){const W=container.clientWidth||500,H=200,ml=40,mr=10,mt=10,mb=34;container.innerHTML='';const s=el('svg',{viewBox:`0 0 ${W} ${H}`,height:H});container.appendChild(s);
  if(!bs.length){const t=el('text',{x:W/2,y:H/2,'text-anchor':'middle'},s);t.textContent='No batches after warm-up';return;}
  const mx=Math.max(...bs.map(x=>x[0])),mn=Math.min(...bs.map(x=>x[0]));const q=new Array(mx+1).fill(0),to=new Array(mx+1).fill(0);bs.forEach(([n,f])=>{(f?to:q)[n]++;});
  const ymax=niceMax(Math.max(...q.map((v,i)=>v+to[i])));const n=mx-mn+1;const bw=(W-ml-mr)/n;const X=i=>ml+(i-mn)*bw,Y=v=>mt+(H-mt-mb)*(1-v/ymax);
  for(let i=0;i<=4;i++){const v=ymax*i/4;el('line',{x1:ml,x2:W-mr,y1:Y(v),y2:Y(v),class:'gridl'},s);const t=el('text',{x:ml-6,y:Y(v)+4,'text-anchor':'end'},s);t.textContent=Math.round(v);}
  for(let k=mn;k<=mx;k++){const x=X(k)+1,w=Math.max(1,bw-2);if(to[k]){el('rect',{x,y:Y(to[k]),width:w,height:Y(0)-Y(to[k]),rx:2,fill:'var(--s2)'},s);}
    if(q[k]){el('rect',{x,y:Y(to[k]+q[k]),width:w,height:Y(to[k])-Y(to[k]+q[k])-(to[k]?2:0),rx:2,fill:'#3a3b3e'},s);}
    const hit=el('rect',{x:X(k),y:mt,width:bw,height:H-mt-mb,fill:'transparent'},s);hit.addEventListener('mousemove',ev=>showTip(ev,`Batch size <b>${k}</b><br>${q[k]} by quorum<br>${to[k]} by timeout`));hit.addEventListener('mouseleave',hideTip);
    if(n<=20||(k-mn)%Math.ceil(n/12)===0){const t=el('text',{x:X(k)+bw/2,y:H-18,'text-anchor':'middle'},s);t.textContent=k;}}
  const xl=el('text',{x:(W+ml)/2,y:H-2,'text-anchor':'middle'},s);xl.textContent='soldiers per batch';}
// ---------- analysis ----------
let aState={metric:'util',qsel:null};
function queueSeries(){const r0=results.reps[0];const ids=results.model.nodes;const stn=results.model.nodes.map((n,i)=>[n,i]).filter(([n])=>n.type==='station');const per={};
  stn.forEach(([n,i])=>per[i]={n,q:0,pts:[[0,0]]});
  for(const row of r0.log){const [t,code,eid,ni]=row;const p=per[ni];if(!p)continue;if(code===1)p.q++;else if(code===2)p.q--;else continue;const last=p.pts[p.pts.length-1];if(last[0]===t)last[1]=p.q;else p.pts.push([t,p.q]);}
  return Object.values(per);}
function renderResults(){
  const A=$('#results');A.innerHTML='';
  if(!results){A.appendChild(h('div',{class:'empty'},'No results yet. Press <b>Run</b> to simulate the model.'));return;}
  const R=results.reps,st=stationAgg(R),sy=sysAgg(R),S=results.settings;
  const head=h('div',{class:'rhead'});
  head.innerHTML=`<div style="flex:1"><h1>${esc(results.model.name)}</h1><div class="sub">${R.length} replications · seed ${S.seed} · ${S.runLength} min run · ${S.warmup} min warm-up · &plusmn; values are 95% confidence intervals${results.stale?' · <b style="color:var(--warn)">model edited since this run</b>':''}</div></div>`;
  const dl=h('button',{class:'btn dark','data-menu-anchor':''},'Download data');head.appendChild(dl);A.appendChild(head);
  let menu=$('#dlMenu');if(!menu){menu=h('div',{class:'menu',id:'dlMenu'});document.body.appendChild(menu);
    [['Soldiers (one row each)',()=>exportEntities()],['Stations by replication',()=>exportStationReps()],['Summary with CIs',()=>exportSummary()],['Event log, replication 1',()=>exportLog()]].forEach(([l,f])=>{const b=h('button',{},l+'<small>CSV</small>');b.onclick=()=>{menu.classList.remove('on');f();};menu.appendChild(b);});}
  dl.onclick=()=>{menu.classList.toggle('on');const r=dl.getBoundingClientRect();menu.style.top=(r.bottom+6)+'px';menu.style.left=(r.right-menu.offsetWidth)+'px';};
  const k=h('div',{class:'grid kpis'});A.appendChild(k);
  const kpi=(l,c,u,d=1,sub='')=>{k.appendChild(h('div',{class:'kpi'},`<div class="l">${l}</div><div class="v">${fmt(c.m,d)} <small>${u}</small></div><div class="d">${isNaN(c.hw)?'1 replication':'&plusmn; '+fmt(c.hw,d)}${sub}</div>`));};
  kpi('Avg time in system',sy.tis,'min');kpi('Finish time',sy.makespan,'min',1,clockStr(sy.makespan.m)?` · ends ${clockStr(sy.makespan.m)}`:'');kpi('Throughput',sy.thru,'per hour');kpi('Avg soldiers on site',sy.wip,'');
  A.appendChild(h('div',{class:'minor'},`<b>${fmt(sy.exited.m,1)}</b> exited · <b>${fmt(sy.balked.m,1)}</b> balked and left · <b>${fmt(sy.nogo.m,1)}</b> with a NO-GO (per replication)`));
  const g1=h('div',{class:'grid two',style:'margin-top:14px'});A.appendChild(g1);
  const c1=h('div',{class:'card'});g1.appendChild(c1);c1.innerHTML='<h3>Station performance</h3><div class="sub">Mean across replications, whiskers are 95% CIs</div>';
  const seg=h('div',{class:'rseg'});const ch1=h('div',{class:'chart'});
  const metrics=[['util','Utilization'],['Lq','Avg queue length'],['Wq','Avg wait (min)'],['maxq','Max queue'],['brk','On break']];
  metrics.forEach(([m,l])=>{const b=h('button',{class:aState.metric===m?'on':''},l);b.onclick=()=>{aState.metric=m;seg.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));drawM();};seg.appendChild(b);});
  c1.append(seg,ch1);const drawM=()=>{const m=aState.metric;hbar(ch1,st.map(s=>({name:s.name,...s[m]})),{pct:m==='util'||m==='brk',unit:m==='Wq'?' min':'',color:m==='brk'?'var(--s7)':'#3a3b3e'});};
  const c2=h('div',{class:'card'});g1.appendChild(c2);c2.innerHTML='<h3>Time in system</h3><div class="sub">Completed soldiers, all replications</div>';const ch2=h('div',{class:'chart'});c2.appendChild(ch2);
  const c3=h('div',{class:'card',style:'margin-top:14px'});A.appendChild(c3);c3.innerHTML='<h3>Queue length over time</h3><div class="sub">Replication 1, number waiting (not in service)</div>';
  const qs=queueSeries();if(!aState.qsel||!aState.qsel.every(n=>qs.some(q=>q.n.name===n))){const top=[...qs].sort((a,b)=>Math.max(...b.pts.map(p=>p[1]))-Math.max(...a.pts.map(p=>p[1]))).slice(0,3);aState.qsel=top.map(q=>q.n.name);}
  const chips=h('div',{class:'chips'});const ch3=h('div',{class:'chart'});c3.append(chips,ch3);
  const qColor=q=>SERIES[qs.indexOf(q)%8];
  const drawQ=()=>{chips.innerHTML='';qs.forEach(q=>{const on=aState.qsel.includes(q.n.name);const b=h('button',{class:'qchip'+(on?' on':'')},`<i style="background:${on?qColor(q):'transparent'};border:1px solid ${qColor(q)}"></i>${esc(q.n.name)}`);
      b.onclick=()=>{if(on)aState.qsel=aState.qsel.filter(x=>x!==q.n.name);else aState.qsel.push(q.n.name);drawQ();};chips.appendChild(b);});
    lineChart(ch3,qs.filter(q=>aState.qsel.includes(q.n.name)).map(q=>({name:q.n.name,color:qColor(q),pts:q.pts})),{xlab:'simulated time',xfmt:v=>clockStr(v)||fmt(v,0)});};
  const bst=st.filter(s=>s.isBatch);const bcharts=[];
  if(bst.length){const cb=h('div',{class:'card',style:'margin-top:14px'});A.appendChild(cb);cb.innerHTML='<h3>Batch formation</h3><div class="sub">Batch sizes across all replications. Dark bars met the start size a; orange bars were released by the time limit.</div>';
    const gg=h('div',{class:'grid two'});cb.appendChild(gg);bst.forEach(s=>{const c=h('div');c.innerHTML=`<div style="font-weight:600;margin-bottom:4px">${esc(s.name)}</div><div class="sub" style="margin-bottom:6px">${fmt(s.batches.m,1)} batches per rep · avg size ${fmt(s.bsize.m,1)} · ${s.bsizes.length?fmt(s.bsizes.filter(x=>x[1]).length/s.bsizes.length*100,0):0}% timeout releases</div>`;const ch=h('div',{class:'chart'});c.appendChild(ch);gg.appendChild(c);bcharts.push([ch,s]);});}
  const c4=h('div',{class:'card',style:'margin-top:14px'});A.appendChild(c4);c4.innerHTML='<h3>Station summary</h3><div class="sub">Mean &plusmn; 95% CI half-width across replications</div>';
  const anyHelp=st.some(s=>s.max_lanes);const tb=h('table');tb.innerHTML=`<thead><tr><th>Station</th><th>Servers</th><th>Utilization</th><th>On break</th><th>Avg queue</th><th>Avg wait</th><th>Max queue</th><th>Served</th><th>Retests</th><th>NO-GO</th><th>Balked</th><th>Batches</th><th>Avg batch</th><th>Timeout releases</th>${anyHelp?'<th>Avg helper lanes</th><th>Served by helpers</th>':''}</tr></thead><tbody>${st.map(s=>`<tr><td>${esc(s.name)}</td><td>${s.max_lanes?s.c+' to '+s.max_lanes:s.c}</td><td>${pm({m:s.util.m*100,hw:s.util.hw*100},1)}%</td><td>${pm({m:s.brk.m*100,hw:s.brk.hw*100},1)}%</td><td>${pm(s.Lq)}</td><td>${pm(s.Wq)}</td><td>${pm(s.maxq,1)}</td><td>${pm(s.served,1)}</td><td>${pm(s.retests,1)}</td><td>${pm(s.nogo,1)}</td><td>${pm(s.balked,1)}</td><td>${s.isBatch?pm(s.batches,1):'-'}</td><td>${s.isBatch?pm(s.bsize,1):'-'}</td><td>${s.isBatch?pm(s.timeouts,1):'-'}</td>${anyHelp?(s.max_lanes?`<td>${pm(s.help)}</td><td>${pm(s.helped,1)}</td>`:'<td>-</td><td>-</td>'):''}</tr>`).join('')}</tbody>`;
  const wrap=h('div',{style:'overflow:auto'});wrap.appendChild(tb);c4.appendChild(wrap);
  const pa=poolAgg(R);if(pa.length){const cp=h('div',{class:'card',style:'margin-top:14px'});A.appendChild(cp);cp.innerHTML='<h3>Shared resources</h3><div class="sub">Mean &plusmn; 95% CI half-width across replications. Wait is the time from asking for a unit until it arrives.</div>';
    const t=h('table');t.innerHTML=`<thead><tr><th>Resource</th><th>Units</th><th>Utilization</th><th>On break</th><th>Avg waiting for a unit</th><th>Avg wait (min)</th><th>Times used</th></tr></thead><tbody>${pa.map(p=>`<tr><td>${esc(p.name)}</td><td>${p.c}</td><td>${pm({m:p.util.m*100,hw:p.util.hw*100},1)}%</td><td>${pm({m:p.brk.m*100,hw:p.brk.hw*100},1)}%</td><td>${pm(p.Lq)}</td><td>${pm(p.Wq)}</td><td>${pm(p.seizes,1)}</td></tr>`).join('')}</tbody>`;cp.appendChild(t);}
  const ra=recAgg(R);if(ra.length){const cr=h('div',{class:'card',style:'margin-top:14px'});A.appendChild(cr);cr.innerHTML='<h3>Recorded values</h3><div class="sub">From record() in Custom blocks. The CI is across replication means.</div>';
    const t=h('table');t.innerHTML=`<thead><tr><th>Name</th><th>Mean</th><th>Count per replication</th><th>Min</th><th>Max</th></tr></thead><tbody>${ra.map(r=>`<tr><td>${esc(r.name)}</td><td>${pm(r.mean)}</td><td>${pm(r.n,1)}</td><td>${fmt(r.min)}</td><td>${fmt(r.max)}</td></tr>`).join('')}</tbody>`;cr.appendChild(t);}
  const c5=h('details',{class:'card more',style:'margin-top:14px'});A.appendChild(c5);c5.innerHTML='<summary>Per-replication results</summary>';
  const tb2=h('table');tb2.innerHTML=`<thead><tr><th>Rep</th><th>Arrived</th><th>Completed</th><th>Balked</th><th>NO-GO</th><th>Avg time in system</th><th>Makespan</th><th>WIP</th><th>Throughput/hr</th></tr></thead><tbody>${R.map(r=>{const s=r.summary;return `<tr><td>${s.rep+1}</td><td>${s.created}</td><td>${s.exited}</td><td>${s.balked}</td><td>${s.nogo}</td><td>${fmt(s.tis)}</td><td>${fmt(s.makespan,1)}</td><td>${fmt(s.wip)}</td><td>${fmt(s.thru)}</td></tr>`;}).join('')}</tbody>`;
  const w2=h('div',{style:'overflow:auto;max-height:340px'});w2.appendChild(tb2);c5.appendChild(w2);
  requestAnimationFrame(()=>{drawM();const W=+S.warmup;bcharts.forEach(([ch,s])=>batchChart(ch,s.bsizes));histChart(ch2,R.flatMap(r=>r.entities.filter(e=>e.how==='exit'&&e.arrive>=W).map(e=>e.exit-e.arrive)));drawQ();});}
window.addEventListener('resize',()=>{if($('#results').classList.contains('on'))renderResults();});

// ---------- CSV ----------
function csv(rows,cols){const q=v=>{if(v==null)return '';const s=String(v);return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};return cols.join(',')+'\n'+rows.map(r=>cols.map(c=>q(r[c])).join(',')).join('\n')+'\n';}
function base(){return (results.model.name||'model').replace(/[^\w\-]+/g,'_');}
function exportEntities(){const stn=results.model.nodes.filter(n=>n.type==='station').map(n=>n.name);const rows=[],attrs=new Set();
  for(const r of results.reps)for(const e of r.entities){const o={rep:e.rep+1,entity:e.eid,heat:e.heat,type:e.type,source:e.source,arrive:e.arrive,exit:e.exit,time_in_system:e.exit==null?'':+(e.exit-e.arrive).toFixed(4),outcome:e.how,sink:e.sink,nogo_events:e.nogo};
    stn.forEach(s=>{o['wait_'+s]=e.wait[s]??'';o['svc_'+s]=e.svc[s]??'';});for(const k in (e.attr||{})){o['attr_'+k]=e.attr[k];attrs.add('attr_'+k);}rows.push(o);}
  const cols=['rep','entity','heat','type','source','arrive','exit','time_in_system','outcome','sink','nogo_events',...stn.flatMap(s=>['wait_'+s,'svc_'+s]),...attrs];download(base()+'_entities.csv',csv(rows,cols));}
function exportStationReps(){const rows=[];for(const r of results.reps)for(const s of r.stations)rows.push({rep:r.summary.rep+1,...s});download(base()+'_station_reps.csv',csv(rows.map(r=>{const o={...r};delete o.bsizes;return o;}),['rep','name','c','util','brk','Lq','Wq','maxq','served','retests','nogo','balked','svc','isBatch','batches','bsize','timeouts','max_lanes','help','helped']));}
function exportSummary(){const rows=[];const st=stationAgg(results.reps),sy=sysAgg(results.reps);
  for(const [k,c] of Object.entries(sy))rows.push({scope:'system',name:'',metric:k,mean:c.m,sd:c.sd,n:c.n,ci95_half_width:c.hw,ci_low:c.m-c.hw,ci_high:c.m+c.hw});
  for(const s of st)for(const k of ['util','brk','Lq','Wq','maxq','served','retests','nogo','balked','svc',...(s.isBatch?['batches','bsize','timeouts']:[]),...(s.max_lanes?['help','helped']:[])]){const c=s[k];rows.push({scope:'station',name:s.name,metric:k,mean:c.m,sd:c.sd,n:c.n,ci95_half_width:c.hw,ci_low:c.m-c.hw,ci_high:c.m+c.hw});}
  for(const p of poolAgg(results.reps))for(const k of ['util','brk','Lq','Wq','seizes']){const c=p[k];rows.push({scope:'resource',name:p.name,metric:k,mean:c.m,sd:c.sd,n:c.n,ci95_half_width:c.hw,ci_low:c.m-c.hw,ci_high:c.m+c.hw});}
  for(const r of recAgg(results.reps)){const c=r.mean;rows.push({scope:'record',name:r.name,metric:'mean',mean:c.m,sd:c.sd,n:c.n,ci95_half_width:c.hw,ci_low:c.m-c.hw,ci_high:c.m+c.hw});}
  download(base()+'_summary.csv',csv(rows,['scope','name','metric','mean','sd','n','ci95_half_width','ci_low','ci_high']));}
function exportLog(){const names=results.model.nodes.map(n=>n.name);const codes=['create','join_queue','start_service','end_service','start_delay','travel','exit','balk','break_start','break_end','batch_start','batch_end','resource_seize','resource_release','resource_break_start','resource_break_end','helper_lane_open','helper_lane_close'];const pn=(results.model.pools||[]).map(p=>p.name);
  const rows=results.reps[0].log.map(r=>({time:r[0],event:codes[r[1]],entity:r[2]<0?'':r[2],node:r[1]>=12&&r[1]<=15?pn[r[3]]:names[r[3]],detail:r[1]===5?names[r[4]]+' ('+r[5]+' min)':(r[1]===2||r[1]===8||r[1]===9||r[1]>=16?'slot '+r[4]:(r[1]===3?['pass','retest','nogo'][r[5]]:(r[1]===10?'slot '+r[4]+', size '+r[5]+(r[6]?', timeout release':', quorum'):(r[1]===11?'slot '+r[4]:(r[1]===12||r[1]===13?r[4]+' unit(s)':'')))))}));
  download(base()+'_eventlog_rep1.csv',csv(rows,['time','event','entity','node','detail']));}

