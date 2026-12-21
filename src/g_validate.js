// ---------- verification ----------
function erlangC(lam,mu,c){const a=lam/mu,rho=a/c;if(rho>=1)return null;let s=0,t=1;for(let k=0;k<c;k++){if(k>0)t*=a/k;s+=t;}const tc=t*a/c/(1-rho);const P=tc/(s+tc);const Lq=P*rho/(1-rho);const Wq=Lq/lam;return {rho,P,Lq,Wq,W:Wq+1/mu,L:Lq+a};}
function renderVerify(){const V=$('#validate');V.innerHTML='';
  V.appendChild(h('div',{style:'font-size:20px;font-weight:700;margin-bottom:4px'},'Verify the engine against M/M/c theory'));
  V.appendChild(h('p',{class:'lead'},'This runs a single-queue model with Poisson arrivals, exponential service and c parallel servers through the same SimPy engine the editor uses, then compares long-run estimates with the Erlang C closed form. A sound engine should cover the analytic value with its 95% interval about 95% of the time.'));
  const box=h('div',{class:'card'});V.appendChild(box);
  const inp={lam:1,mu:0.4,c:3,len:10000,warm:1000,reps:10,seed:2024};
  const g=h('div',{class:'vin'});box.appendChild(g);
  [['lam','Arrival rate λ (per min)'],['mu','Service rate μ (per server per min)'],['c','Servers c'],['len','Run length (min)'],['warm','Warm-up (min)'],['reps','Replications'],['seed','Seed']].forEach(([k,l])=>{const lb=h('label',{},l);const i=h('input',{type:'number',step:'any'});i.value=inp[k];i.oninput=()=>inp[k]=+i.value;lb.appendChild(i);g.appendChild(lb);});
  const bar=h('div',{style:'display:flex;gap:10px;align-items:center'});const run=h('button',{class:'btn dark',id:'vRun'},'Run verification');run.disabled=!Engine.ready;
  const open=h('button',{class:'btn'},'Open as model in editor');const msg=h('span',{class:'sub'});bar.append(run,open,msg);box.appendChild(bar);
  const out=h('div',{style:'margin-top:14px'});box.appendChild(out);
  const mk=()=>{const m=TEMPLATES('mmc');m.name=`M/M/${inp.c} (λ=${inp.lam}, μ=${inp.mu})`;m.nodes[0].interarrival={type:'exponential',mean:1/inp.lam};m.nodes[1].servers=inp.c;m.nodes[1].name=inp.c+' servers';m.nodes[1].service={type:'exponential',mean:1/inp.mu};m.settings={reps:inp.reps,seed:inp.seed,runLength:inp.len,warmup:inp.warm,clockStart:'00:00'};return m;};
  open.onclick=()=>{loadModel(mk());showView('model');toast('M/M/c model loaded in editor');};
  run.onclick=async()=>{const th=erlangC(inp.lam,inp.mu,inp.c);if(!th){msg.innerHTML='<span class="err">Unstable: λ/(cμ) must be below 1.</span>';return;}
    run.disabled=true;const t0=performance.now();
    try{const reps=await simulate(mk(),{reps:inp.reps,seed:inp.seed,runLength:inp.len,warmup:inp.warm,logFirst:false,onProgress:(k,n)=>msg.textContent=`Replication ${k} of ${n}`});
      msg.textContent=`${reps.length} replications in ${((performance.now()-t0)/1000).toFixed(1)} s`;
      const S=reps.map(r=>r.stations[0]),Y=reps.map(r=>r.summary);
      const rows=[['Utilization ρ',th.rho,ci(S.map(s=>s.util))],['Avg number in queue Lq',th.Lq,ci(S.map(s=>s.Lq))],['Avg wait in queue Wq (min)',th.Wq,ci(S.map(s=>s.Wq))],['Avg time in system W (min)',th.W,ci(Y.map(s=>s.tis))],['Avg number in system L',th.L,ci(Y.map(s=>s.wip))]];
      out.innerHTML=`<table><thead><tr><th>Measure</th><th>Analytic</th><th>Simulated mean</th><th>95% CI</th><th>Rel. error</th><th>CI covers analytic</th></tr></thead><tbody>${rows.map(([n,a,c])=>{const cov=Math.abs(c.m-a)<=c.hw;return `<tr><td>${n}</td><td>${fmt(a,4)}</td><td>${fmt(c.m,4)}</td><td>${fmt(c.m-c.hw,4)} to ${fmt(c.m+c.hw,4)}</td><td>${fmt((c.m-a)/a*100,2)}%</td><td><span class="badge ${cov?'pass':'fail'}">${cov?'yes':'no'}</span></td></tr>`;}).join('')}</tbody></table>
      <p class="sub" style="margin-top:10px">P(wait) from Erlang C = ${fmt(th.P,4)}. ρ = λ/(cμ) = ${fmt(th.rho,4)}. With five measures at 95% each, an occasional "no" is expected; repeated misses at long run lengths would indicate a problem. Heavier traffic (ρ near 1) needs longer runs and warm-ups.</p>`;}
    catch(err){msg.innerHTML='<span class="err">'+esc(String(err))+'</span>';}finally{run.disabled=false;}};}

