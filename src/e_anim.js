// ---------- animation ----------
const pool=[];let playing=false,lastTs=0;
function buildAnim(){
  const r0=results.reps[0];const ids=results.model.nodes.map(n=>n.id);const ents=new Map();const brk={};const pev={};const flights=[],park={},help={};
  const ensure=eid=>{let e=ents.get(eid);if(!e){e={eid,ts:[],st:[],flags:0,flagT:[],t0:Infinity,t1:Infinity};ents.set(eid,e);}return e;};
  for(const row of r0.log){const [t,code,eid,ni]=row;const nodeId=ids[ni];
    if(code===10||code===11){const k=nodeId+'#b'+row[4];(brk[k]=brk[k]||[]);if(code===10)brk[k].push([t,Infinity,row[5],row[6]]);else{const a=brk[k];if(a.length)a[a.length-1][1]=t;}continue;}
    if(code===16||code===17){const k=nodeId+'#'+row[4],a=(help[k]=help[k]||[]);if(code===16)a.push([t,Infinity,t+(row[5]>0?0:FLY)]);else if(a.length)a[a.length-1][1]=t;continue;}
    if(code===12||code===13){const e=eid<0?{}:ensure(eid),k=row[4],local=!!row[5],at=ids[row[6]];
      // a unit from the pool flies to the station first; one handed over at the station appears at once
      const dur=+row[7]>0?+row[7]:FLY;   // real walk time when set, otherwise a short animation-only flight
      (e.hold=e.hold||[]).push(code===12?[local?t:t+dur,k]:[t,-k]);
      if(!local&&at)flights.push([t,ni,at,code===12?1:-1,k,dur]);
      if(local&&at)(park[at]=park[at]||[]).push([t,code===13?k:-k]);
      (pev[ni]=pev[ni]||[]).push([t,local?0:(code===12?k:-k),0,(!local&&code===13)?k:0,dur]);continue;}
    if(code===14||code===15){(pev[ni]=pev[ni]||[]).push([t,0,code===14?1:-1,0]);continue;}
    if(code===8||code===9){const k=nodeId+'#'+row[4];(brk[k]=brk[k]||[]);if(code===8)brk[k].push([t,Infinity]);else{const a=brk[k];if(a.length)a[a.length-1][1]=t;}continue;}
    const e=ensure(eid);let s=null;
    switch(code){case 0:e.t0=t;e.heat=row[4];e.tidx=row[5];s={k:'src',n:nodeId};break;
      case 1:s={k:'q',n:nodeId,tq:t};break;case 2:s={k:'svc',n:nodeId,slot:row[4]};break;
      case 3:if(row[5]===1){e.flagT.push([t,1]);}else if(row[5]===2){e.flagT.push([t,2]);}s={k:'post',n:nodeId};break;
      case 4:s={k:'dly',n:nodeId,tq:t};break;case 5:s={k:'trv',from:nodeId,to:ids[row[4]],dur:row[5],edge:row[6]};break;
      case 6:s={k:'gone',n:nodeId};e.t1=t;break;case 7:s={k:'balk',n:nodeId};break;}
    if(s){e.ts.push(t);e.st.push(s);}}
  const list=[...ents.values()].sort((a,b)=>a.t0-b.t0);
  const sinkT={};list.forEach(e=>{if(e.t1<Infinity){const s=e.st[e.st.length-1].n;(sinkT[s]=sinkT[s]||[]).push(e.t1);}});Object.values(sinkT).forEach(a=>a.sort((x,y)=>x-y));
  const tEnd=r0.summary.end;
  const pools=(results.model.pools||[]).map((p,i)=>{const ev=pev[i]||[];const ts=[],busy=[],brk=[],back=[];let b=0,k=0;for(const [t,db,dk,rb,du] of ev){b+=db;k+=dk;ts.push(t);busy.push(b);brk.push(k);if(rb)back.push([t,rb,du||FLY]);}return {id:p.id,name:p.name,c:Math.max(1,Math.round(+p.count||1)),ts,busy,brk,back};});
  list.forEach(e=>{if(e.hold)e.hold.sort((a,b)=>a[0]-b[0]);});
  const parked={};for(const id in park){let c=0;const ts=[],n=[];for(const [t,d] of park[id]){c+=d;ts.push(t);n.push(c);}parked[id]={ts,n};}
  anim={list,brk,help,sinkT,tEnd,t:0,pools,flights,parked,truncated:r0.log.length>=250000};
  $('#scrub').max=1000;$('#scrub').value=0;buildLegend();drawFrame(0,true);}
function bs(a,t){let lo=0,hi=a.length-1,r=-1;while(lo<=hi){const m=(lo+hi)>>1;if(a[m]<=t){r=m;lo=m+1;}else hi=m-1;}return r;}
let colorBy='type';
function entColor(e){const by=colorBy;if(by==='heat')return SERIES[((e.heat||1)-1)%8];return SERIES[(e.tidx||0)%8];}
function buildLegend(){const L=$('#legend');if(!anim){L.classList.remove('on');return;}let items=[];
  if(colorBy==='type'){const src=model.nodes.find(n=>n.type==='source');items=(src?src.types:[]).map((t,i)=>[t.name,`background:${SERIES[i%8]}`]);}
  else{const H=Math.max(0,...anim.list.map(e=>e.heat||0));items=Array.from({length:Math.min(H,8)},(_,i)=>['Heat '+(i+1),`background:${SERIES[i]}`]);if(H>8)items.push(['Colors repeat after 8','background:transparent']);}
  items.push(['Retested','border:2px solid #f47230;background:#fff'],['NO-GO recorded','border:2px solid #ec4647;background:#fff'],['Grader on break','background:#6a4ce2;border-radius:2px']);
  L.innerHTML=`<div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;font-weight:600;color:var(--ink)">Color by <select class="mini" id="colorBy"><option value="type"${colorBy==='type'?' selected':''}>soldier type</option><option value="heat"${colorBy==='heat'?' selected':''}>heat</option></select></div>`+
    items.map(([n,st])=>`<div class="li"><i style="${st}"></i>${esc(n)}</div>`).join('')+(anim.pools.length?`<div class="li"><i style="background:#c9a227;border:1px solid #141414;border-radius:2px;transform:rotate(45deg) scale(.75)"></i>${esc(anim.pools.map(p=>p.name).join(', '))} in use</div>`:'');
  L.classList.add('on');$('#colorBy').onchange=ev=>{colorBy=ev.target.value;buildLegend();drawFrame(anim.t,true);};}
const unitPool=[];let gUnits=null;function getUnit(i){if(!gUnits)gUnits=el('g',{},svg);let u=unitPool[i];if(!u){u=el('rect',{x:-3.2,y:-3.2,width:6.4,height:6.4,rx:1.2,fill:'#c9a227',stroke:'#141414','stroke-width':1.1},gUnits);unitPool[i]=u;}return u;}
const FLY=1.5;   // minutes of simulated time a unit takes to fly between its pool and a station (animation only)
function diamond(x,y){const u=getUnit(kuG++);u.setAttribute('transform',`translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(45)`);u.setAttribute('visibility','visible');}let kuG=0;
function getCircle(i){let c=pool[i];if(!c){c=el('circle',{r:5,'stroke-width':2},gEnt);pool[i]=c;}return c;}
function drawFrame(t,force){
  if(!anim)return;anim.t=t;let k=0;kuG=0;const qs={},ds={},busy={},srcs={},bsv={};const edgesById={};model.edges.forEach(e=>edgesById[e.id]=e);
  const place=(e,x,y,r=5)=>{const c=getCircle(k++);c.setAttribute('r',r);c.setAttribute('cx',x.toFixed(1));c.setAttribute('cy',y.toFixed(1));c.setAttribute('fill',entColor(e));
    let fl=0;for(const [ft,f] of e.flagT){if(ft<=t)fl=Math.max(fl,f);}c.setAttribute('stroke',fl===2?'#ec4647':(fl===1?'#f47230':'#ffffff'));c.setAttribute('visibility','visible');
    if(e.hold){let hd=0;for(const [ht,d] of e.hold){if(ht<=t)hd+=d;else break;}hd=Math.max(0,hd);for(let j=0;j<Math.min(hd,3);j++){const u=getUnit(kuG++);u.setAttribute('transform',`translate(${(x+(j-(Math.min(hd,3)-1)/2)*6).toFixed(1)},${(y-r-4.5).toFixed(1)}) rotate(45)`);u.setAttribute('visibility','visible');}}};
  for(const e of anim.list){if(e.t0>t)break;if(e.t1<=t)continue;const i=bs(e.ts,t);if(i<0)continue;const s=e.st[i];
    if(s.k==='q'){(qs[s.n]=qs[s.n]||[]).push([s.tq,e]);}
    else if(s.k==='dly'){(ds[s.n]=ds[s.n]||[]).push([s.tq,e]);}
    else if(s.k==='svc'&&nodeEls[s.n]&&nodeEls[s.n].batch){(bsv[s.n]=bsv[s.n]||[]).push([e.ts[i],e,s.slot]);busy[s.n]=(busy[s.n]||0)+1;}
    else if(s.k==='svc'){const ne=nodeEls[s.n],n=node(s.n);if(!ne||!n)continue;busy[s.n]=(busy[s.n]||0)+1;
      if(ne.slots&&ne.slots[s.slot]){const r=ne.slots[s.slot];place(e,ne.b.x+(+r.getAttribute('x'))+ne.sw/2,ne.b.y+56);}
      else{const c=ne.total;place(e,ne.b.x+14+(ne.b.w-28)*((s.slot+0.5)/c),ne.b.y+57);}}
    else if(s.k==='trv'){const ed=edgesById[s.edge];const g=ed?edgeGeom(ed):null;const u=Math.min(1,Math.max(0,(t-e.ts[i])/(s.dur||1)));
      if(g){const [x,y]=edgePoint(g,u);place(e,x,y);}else{const a=node(s.from),b=node(s.to);if(a&&b)place(e,a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u);}}
    else if(s.k==='src'||s.k==='post'||s.k==='balk'){(srcs[s.n]=srcs[s.n]||[]).push(e);}}
  for(const nId in qs){const ne=nodeEls[nId];if(!ne)continue;const arr=qs[nId].sort((a,b)=>a[0]-b[0]);const perRow=14,maxShow=perRow*3;
    arr.slice(0,maxShow).forEach(([_,e],j)=>{const r=Math.floor(j/perRow),c=j%perRow;place(e,ne.b.x+8+c*11,ne.b.y-12-r*11);});}
  for(const nId in bsv){const ne=nodeEls[nId];if(!ne)continue;const arr=bsv[nId].sort((a,b)=>a[2]-b[2]||a[0]-b[0]);const cols=16;
    arr.slice(0,cols*2).forEach(([_,e],j)=>{const r=Math.floor(j/cols),c=j%cols;place(e,ne.b.x+(ne.b.w-cols*9)/2+4.5+c*9,ne.b.y+47+r*8,3.4);});}
  for(const nId in ds){const ne=nodeEls[nId];if(!ne)continue;const arr=ds[nId].sort((a,b)=>a[0]-b[0]);const cols=Math.floor((ne.b.w-16)/10);
    arr.slice(0,cols*2).forEach(([_,e],j)=>{const r=Math.floor(j/cols),c=j%cols;place(e,ne.b.x+13+c*10,ne.b.y+ne.b.h-12-r*10);});}
  for(const nId in srcs){const ne=nodeEls[nId];if(!ne)continue;srcs[nId].slice(0,30).forEach((e,j)=>place(e,ne.b.x+ne.b.w-10-(j%10)*9,ne.b.y+ne.b.h+6+Math.floor(j/10)*9));}
  for(let i=k;i<pool.length;i++)pool[i].setAttribute('visibility','hidden');
  // units parked at a station (staying while soldiers wait) and units flying to or from their pool
  for(const id in anim.parked){const ne=nodeEls[id],P=anim.parked[id];if(!ne)continue;const i=bs(P.ts,t);const c=i<0?0:Math.min(P.n[i],6);for(let j=0;j<c;j++)diamond(ne.b.x+ne.b.w-10-j*8,ne.b.y+9);}
  // a helper stands above the lane it opened
  for(const n of model.nodes){const ne=nodeEls[n.id];if(!ne||!ne.slots||ne.batch)continue;for(let i=ne.own;i<ne.slots.length;i++){if((anim.help[n.id+'#'+i]||[]).some(([a,b,s])=>s<=t&&t<b))diamond(ne.b.x+(+ne.slots[i].getAttribute('x'))+ne.sw/2,ne.b.y+46);}}
  for(const [t0,pi,at,dir,,du] of anim.flights){if(t0>t)break;if(t>=t0+du)continue;const rp=(results.model.pools||[])[pi];const pe=rp&&poolEls[rp.id],ne=nodeEls[at];if(!pe||!ne)continue;
    const a=[pe.b.x+pe.b.w/2,pe.b.y+pe.b.h/2],z=[ne.b.x+ne.b.w/2,ne.b.y+ne.b.h/2];let u=(t-t0)/du;u=u*u*(3-2*u);if(dir<0)u=1-u;
    const lift=-28*Math.sin(Math.PI*u);diamond(a[0]+(z[0]-a[0])*u,a[1]+(z[1]-a[1])*u+lift);}
  for(let i=kuG;i<unitPool.length;i++)unitPool[i].setAttribute('visibility','hidden');
  (results.model.pools||[]).forEach((rp,pi)=>{const pe=poolEls[rp.id],ap=anim.pools[pi];if(!pe||!ap)return;const i=bs(ap.ts,t);const b=i<0?0:ap.busy[i],kb=i<0?0:ap.brk[i];let fly=0;for(const [bt,n,du] of ap.back){if(bt>t)break;if(t<bt+du)fly+=n;}const idle=Math.max(0,pe.c-b-kb-fly);
    pe.cells.forEach((r,j)=>{const x=j*pe.c/pe.cells.length;const st=x<idle?'idle':(x<idle+kb?'brk':'out');r.setAttribute('fill',st==='idle'?'#c9a227':(st==='brk'?'#6a4ce2':'#ffffff'));r.setAttribute('stroke',st==='brk'?'#6a4ce2':(st==='idle'?'#8a6a00':'#d9c27a'));r.setAttribute('stroke-dasharray',st==='out'?'2 2':'');});
    pe.cnt.textContent=`${idle} in pool · ${b} out`+(kb?` · ${kb} on break`:'');});
  for(const n of model.nodes){const ne=nodeEls[n.id];if(!ne)continue;
    if(n.type==='station'){const q=(qs[n.id]||[]).length;ne.qtext.textContent=q?('Queue '+q+(q>42?' (showing 42)':'')):'';
      if(ne.batch){const B=n.batch;const old=q?Math.min(...qs[n.id].map(x=>x[0])):null;const run=(bsv[n.id]||[]).length;
        ne.qtext.textContent=q?`Forming ${q}/${B.min}`+(B.timeout!==''&&B.timeout!=null?` · ${fmt(t-old,1)}/${B.timeout} min`:''):(run?run+' running':'');
        ne.slots.forEach((r,i)=>{const bi=(anim.brk[n.id+'#b'+i]||[]).find(([a,b])=>a<=t&&t<b);const onB=(anim.brk[n.id+'#'+i]||[]).some(([a,b])=>a<=t&&t<b);r.setAttribute('fill',onB?'#6a4ce2':(bi?(bi[3]?'#f47230':'#c9a227'):'#e7e5df'));});continue;}
      const c=ne.total;
      if(ne.slots)ne.slots.forEach((r,i)=>{if(i>=ne.own){const on=(anim.help[n.id+'#'+i]||[]).find(([a,b])=>a<=t&&t<b);r.setAttribute('fill',on?'#f0dc9a':'#ffffff');r.setAttribute('stroke-dasharray',on?'':'2 2');return;}
        const ivs=anim.brk[n.id+'#'+i]||[];const onB=ivs.some(([a,b])=>a<=t&&t<b);r.setAttribute('fill',onB?'#6a4ce2':'#e7e5df');});
      if(ne.meter){ne.meter.setAttribute('width',(ne.b.w-24)*Math.min(1,(busy[n.id]||0)/c));}
}
    if((n.type==='delay'||n.type==='custom')&&ne.count){const d=(ds[n.id]||[]).length;ne.count.textContent=d?d+(n.type==='delay'?' resting':' inside'):'';}
    if(n.type==='sink'&&ne.count){const a=anim.sinkT[n.id]||[];const c=bs(a,t)+1;ne.count.textContent=c+' out';}}
  const S=$('#scrub');if(force||!S._drag)S.value=Math.round(t/anim.tEnd*1000);
  $('#clock').innerHTML=`<b>${clockStr(t)||fmt(t,0)}</b>${fmt(t,0)} / ${fmt(anim.tEnd,0)} min${anim.truncated?' (log truncated)':''}`;}
function loop(ts){if(!playing)return;const dt=Math.min(0.1,(ts-lastTs)/1000);lastTs=ts;let t=anim.t+dt*(+$('#pbSpeed').value);if(t>=anim.tEnd){t=anim.tEnd;drawFrame(t);stopPlay();return;}drawFrame(t);requestAnimationFrame(loop);}
function togglePlay(){if(!anim){toast('Press Run first');return;}if(playing)return stopPlay();if(anim.t>=anim.tEnd)anim.t=0;playing=true;$('#pbIcon').innerHTML='<rect x="1" y="0" width="3.5" height="14" fill="#fff"/><rect x="7.5" y="0" width="3.5" height="14" fill="#fff"/>';lastTs=performance.now();requestAnimationFrame(loop);}
function stopPlay(){playing=false;$('#pbIcon').innerHTML='<path d="M1 0L12 7L1 14z" fill="#fff"/>';}
$('#pbPlay').onclick=togglePlay;
$('#scrub').addEventListener('input',e=>{if(!anim)return;e.target._drag=true;drawFrame(e.target.value/1000*anim.tEnd);e.target._drag=false;});
