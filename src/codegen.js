// ---------- SimPy code generation ----------
// The model is turned into a plain SimPy script. The same script runs in the
// browser (Pyodide) and is what the Code view and the export show.
const CG = (() => {
  const num = x => { const v = +x; return Number.isFinite(v) ? String(v) : '0'; };
  const str = s => JSON.stringify(String(s));
  const DL = d => { if (!d) return ''; const P = {exponential:['mean'],normal:['mean','sd'],triangular:['min','mode','max'],uniform:['min','max'],lognormal:['mean','sd'],constant:['value']}[d.type] || [];
    const ab = {exponential:'Exp',normal:'N',triangular:'Tri',uniform:'U',lognormal:'LogN',constant:'Const'}[d.type]; return ab + '(' + P.map(k => +(+d[k]).toFixed(3)).join(', ') + ')'; };
  function sample(d, r) {
    d = d || {type:'constant', value:0}; const g = k => num(d[k]);
    switch (d.type) {
      case 'exponential': return +d.mean > 0 ? `${r}.expovariate(1 / ${g('mean')})` : '0.0';
      case 'normal': return `max(0.0, ${r}.normalvariate(${g('mean')}, ${g('sd')}))`;
      case 'triangular': return `${r}.triangular(${g('min')}, ${g('max')}, ${g('mode')})`;
      case 'uniform': return `${r}.uniform(${g('min')}, ${g('max')})`;
      case 'lognormal': return +d.mean > 0 ? `lognormal(${r}, ${g('mean')}, ${g('sd')})` : '0.0';
      default: return g('value');
    }
  }
  // Own lanes plus helpers: returns null unless this station calls a shared resource when it is overrun.
  function surge(n, pools) {
    const sf = n.staff;
    if (n.type !== 'station' || !sf || sf.mode !== 'surge' || (n.batch && n.batch.enabled) || !(pools || []).some(p => p.id === sf.pool)) return null;
    const own = Math.max(1, Math.round(+n.servers || 1));
    return { own, max: Math.max(own, Math.round(+sf.max || own)), callAt: Math.max(1, Math.round(+sf.callAt || 1)), stay: sf.until === '@busy' };
  }
  const isZero = d => !d || (d.type === 'constant' && !(+d.value > 0));
  function keys(model) {
    const K = {}, used = new Set(['route']);
    for (const n of model.nodes) {
      const ab = /\(([A-Za-z][A-Za-z0-9 ]{0,10})\)/.exec(n.name || '');
      let k = String(ab ? ab[1] : (n.name || n.type)).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 28) || n.type;
      if (/^[0-9]/.test(k)) k = 'n_' + k;
      let kk = k, i = 2; while (used.has(kk)) kk = k + '_' + (i++);
      used.add(kk); K[n.id] = kk;
    }
    return K;
  }
  function order(model) {
    const seen = new Set(), out = [], q = model.nodes.filter(n => n.type === 'source').map(n => n.id);
    while (q.length) { const id = q.shift(); if (seen.has(id)) continue; seen.add(id); const n = model.nodes.find(m => m.id === id); if (n) out.push(n);
      model.edges.filter(e => e.from === id).forEach(e => q.push(e.to)); }
    model.nodes.forEach(n => { if (!seen.has(n.id)) out.push(n); });
    return out;
  }
  function poolKeys(model) {
    const P = {}, used = new Set();
    for (const p of (model.pools || [])) {
      let k = String(p.name || 'pool').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 28) || 'pool';
      if (/^[0-9]/.test(k)) k = 'p_' + k;
      let kk = k, i = 2; while (used.has(kk)) kk = k + '_' + (i++);
      used.add(kk); P[p.id] = kk;
    }
    return P;
  }
  // A Custom block's code, with step() renamed for this block and its random stream bound.
  // Returns the lines plus, for each line, the line number in the cadet's own code (0 = added by DES Studio).
  function customCode(n, k) {
    const src = String(n.code || '').replace(/\t/g, '    ').replace(/\s+$/, '').split('\n');
    const out = [], map = [];
    let found = false;
    for (let i = 0; i < src.length; i++) {
      const line = src[i];
      if (!found && /^def\s+step\s*\(/.test(line)) {
        found = true;
        out.push(line.replace(/^def\s+step\s*\(/, `def step_${k}(`)); map.push(i + 1);
        let j = i + 1;
        const ds = j < src.length ? src[j].trim() : '';
        if (/^("""|''')/.test(ds) && ds.length >= 6 && /("""|''')$/.test(ds)) { out.push(src[j]); map.push(j + 1); j++; }
        out.push(`    rng = R[${str(k)}]  # this block's random stream (added by DES Studio)`); map.push(0);
        i = j - 1;
        continue;
      }
      out.push(line); map.push(i + 1);
    }
    if (!found) {
      out.push('', `def step_${k}(s):  # added by DES Studio`, `    raise NameError(${str(n.name + ': the code must define a function called step(s)')})`);
      map.push(0, 0, 0);
    }
    return { out, map };
  }
  function breakLines(br, spawn, fname, doc, pre) {
    const every = +br.every || 0, g = Math.max(1, Math.round(+br.servers || 1)), stg = +br.stagger || 0;
    const sp = ind => g === 1 ? [`${ind}env.process(${spawn}(${num(br.duration)}))`] : [`${ind}for j in range(${g}):`, `${ind}    env.process(${spawn}(${num(br.duration)}, delay=j * ${num(stg)}))`];
    const L = ['', `def ${fname}():`, doc, ...pre];
    if (every > 0) L.push(`    t = ${num(br.first)}`, '    while t < sim.T:', '        yield env.timeout(t - env.now)', ...sp('        '), `        t += ${num(every)}`);
    else L.push(`    yield env.timeout(${num(br.first)})`, ...sp('    '));
    return L;
  }
  function gen(model, opts = {}) {
    const K = keys(model), byId = Object.fromEntries(model.nodes.map(n => [n.id, n]));
    const PK = poolKeys(model), poolById = Object.fromEntries((model.pools || []).map(p => [p.id, p]));
    const name = id => byId[id] ? byId[id].name : '?';
    const go = (n, e) => isZero(e.travel) ? str(K[e.to]) : `(yield from walk(s, ${str(K[n.id])}, ${str(K[e.to])}, ${str(e.id)}, ${sample(e.travel, 'R["route"]')}))`;
    function choose(n, edges, ind) {
      if (edges.length === 1) return [`${ind}return ${go(n, edges[0])}${' '.repeat(Math.max(1, 2))}# to ${name(edges[0].to)}`];
      let tot = edges.reduce((s, e) => s + Math.max(0, +e.p || 0), 0); const w = e => tot > 0 ? Math.max(0, +e.p || 0) / tot : 1 / edges.length;
      const L = [`${ind}u = R["route"].random()`]; let c = 0;
      edges.forEach((e, i) => { const p = w(e); const pct = Math.round(p * 1000) / 10 + '%';
        if (i < edges.length - 1) { c += p; L.push(`${ind}if u < ${+c.toFixed(6)}:  # ${pct} to ${name(e.to)}`); L.push(`${ind}    return ${go(n, e)}`); }
        else L.push(`${ind}return ${go(n, e)}  # ${pct} to ${name(e.to)}`); });
      return L;
    }
    function routing(n) {
      const outs = model.edges.filter(e => e.from === n.id);
      const typed = outs.filter(e => e.cond === 'type'), any = outs.filter(e => !e.cond || e.cond === 'any' || e.cond === 'pass');
      const L = [];
      const types = [...new Set(typed.map(e => e.ctype))];
      for (const t of types) { L.push(`    if s.type == ${str(t)}:`); L.push(...choose(n, typed.filter(e => e.ctype === t), '        ')); }
      if (any.length) L.push(...choose(n, any, '    '));
      else { L.push(`    sim.leave(s, ${str(K[n.id])}, ${str('deadend@' + n.name)}, "deadend")  # no route out`); L.push('    return None'); }
      return L;
    }
    const blocks = {}, buildLines = [], startLines = [], cmap = {};
    const doc = t => `    """${t.replace(/"""/g, "'''")}"""`;
    for (const n of order(model)) {
      const k = K[n.id], L = [];
      L.push(`# ${'-'.repeat(3)} ${{source:'Arrivals', station:'Station', delay:'Delay', custom:'Custom', sink:'Exit'}[n.type] || n.type}: ${n.name} ${'-'.repeat(Math.max(3, 44 - n.name.length))}`);
      if (n.type === 'source') {
        const types = (n.types && n.types.length ? n.types : [{name:'Standard', p:1}]);
        const bs = Math.max(1, Math.round(+n.batch || 1)), mx = (n.maxArrivals === '' || n.maxArrivals == null || +n.maxArrivals <= 0) ? null : Math.round(+n.maxArrivals);
        const ia = sample(n.interarrival, `R[${str(k)}]`);
        L.push(`TYPES_${k} = [${types.map(t => `(${str(t.name)}, ${num(t.p)})`).join(', ')}]`, '');
        L.push(`def source_${k}():`);
        L.push(doc(`${n.name}: ${bs > 1 ? 'heats of ' + bs + ' soldiers' : 'one soldier at a time'}, ${DL(n.interarrival)} min apart${mx ? ', ' + mx + ' soldiers in total' : ', no limit'}.`));
        const first = (n.firstAt === '' || n.firstAt == null) ? ia : num(n.firstAt);
        L.push(`    yield env.timeout(${first})  # first arrival`);
        const spawn = ind => [`${ind}s = sim.new_soldier(${str(k)}, ${str(n.name)}, heat, TYPES_${k})`, `${ind}env.process(soldier(s, ${str(k)}, STEPS))`];
        if (mx) {
          const heats = Math.ceil(mx / bs), even = mx % bs === 0;
          if (!even) L.push('    made = 0');
          L.push(`    for heat in range(1, ${heats + 1}):`);
          L.push('        if heat > 1:', `            yield env.timeout(${ia})  # time between ${bs > 1 ? 'heats' : 'arrivals'}`);
          if (bs === 1) L.push(...spawn('        '));
          else { L.push(`        for _ in range(${even ? bs : `min(${bs}, ${mx} - made)`}):`); if (!even) L.push('            made += 1'); L.push(...spawn('            ')); }
          L.push('    sim.source_done()');
        } else {
          L.push('    heat = 0', '    while True:', '        heat += 1');
          if (bs === 1) L.push(...spawn('        ')); else { L.push(`        for _ in range(${bs}):`); L.push(...spawn('            ')); }
          L.push(`        yield env.timeout(${ia})  # time between ${bs > 1 ? 'heats' : 'arrivals'}`);
        }
        L.push('', `def step_${k}(s):`, doc(`Route a new soldier out of ${n.name}.`), ...routing(n));
        startLines.push(`    env.process(source_${k}())`);
      }
      if (n.type === 'station') {
        const B = n.batch && n.batch.enabled ? n.batch : null;
        const svc = sample(n.service, `R[${str(k)}]`);
        const cap = (n.queueCap === '' || n.queueCap == null) ? null : Math.max(0, Math.round(+n.queueCap));
        const pf = +n.pFail || 0, ma = Math.max(1, Math.round(+n.maxAttempts || 1));
        const fargs = pf > 0 ? `, p_fail=${num(pf)}, max_attempts=${ma}` : '';
        let ctor = `Station(${str(k)}, ${str(n.name)}, servers=${Math.max(1, Math.round(+n.servers || 1))}`;
        const sg = surge(n, model.pools), pname = sg ? poolById[n.staff.pool].name : '';
        if (sg) ctor = `SurgeStation(${str(k)}, ${str(n.name)}, servers=${sg.own}, max_lanes=${sg.max}, pool=pools[${str(PK[n.staff.pool])}], call_at=${sg.callAt}, stay=${sg.stay ? 'True' : 'False'}`;
        if (cap != null) ctor += `, queue_cap=${cap}`;
        if (B) { const T = (B.timeout === '' || B.timeout == null) ? 'None' : num(B.timeout);
          ctor += `, batch=Batch(min=${Math.max(1, Math.round(+B.min || 1))}, max=${Math.max(Math.round(+B.min || 1), Math.round(+B.max || 1))}, timeout=${T}${B.mode === 'common' ? `, common_time=lambda: ${svc}` : ''})`; }
        ctor += ')';
        buildLines.push(`        ${str(k)}: ${ctor},`);
        L.push(`# built in build():  ${ctor}`, '');
        L.push(`def step_${k}(s):`);
        L.push(doc(`${n.name}: ${n.servers} ${B ? 'batch server' : 'lane'}${+n.servers > 1 ? 's' : ''}, service ${DL(n.service)} min${B ? `, batches of ${B.min} to ${B.max}${B.timeout !== '' && B.timeout != null ? ', max wait ' + B.timeout + ' min' : ''}` : ''}.`));
        if (sg) L.push(`    # ${pname} help when ${sg.callAt} ${sg.callAt > 1 ? 'are' : 'is'} waiting, up to ${sg.max} lanes in all`);
        else if (!B && n.staff && poolById[n.staff.pool]) L.push(`    # staffed by the shared resource ${poolById[n.staff.pool].name}`);
        L.push(`    st = stations[${str(k)}]`);
        if (cap != null) {
          const balk = model.edges.filter(e => e.from === n.id && e.cond === 'balk');
          L.push(`    if st.full():  # queue already holds ${cap}: balk`, '        st.balk(s)');
          if (balk.length) L.push(...choose(n, balk, '        '));
          else L.push(`        sim.leave(s, ${str(k)}, ${str('balked@' + n.name)}, "balk")`, '        return None');
        }
        L.push('    tq = st.arrive(s)  # join the queue');
        if (B) {
          L.push(`    lane, group, d = yield from st.join_batch(s)  # wait for ${B.min} soldiers${B.timeout !== '' && B.timeout != null ? ' or ' + B.timeout + ' min' : ''}`);
          if (B.mode !== 'common') L.push(`    d = ${svc}  # each soldier's own time`);
          L.push('    yield env.timeout(d)', `    ${pf > 0 && ma > 1 ? 'outcome = ' : ''}st.finish_batch(s, lane, group, tq, d${fargs})`);
        } else if (sg) {
          L.push(`    lane = yield from st.get_lane(s)  # wait for an own lane or one opened by ${pname}`,
            `    d = ${svc}  # service time`, '    yield env.timeout(d)',
            `    ${pf > 0 && ma > 1 ? 'outcome = ' : ''}st.finish(s, lane, tq, d${fargs})  # helpers ${sg.stay ? 'leave once no one is waiting' : 'go back after each soldier'}`);
        } else {
          const sf = n.staff && n.staff.pool && poolById[n.staff.pool] ? n.staff : null;
          const pref = sf ? `pools[${str(PK[sf.pool])}]` : '';
          const units = sf ? Math.max(1, Math.round(+sf.units || 1)) : 0;
          L.push('    with st.lanes.request(priority=1) as req:', '        yield req  # wait for a free lane');
          const stay = sf && sf.until === '@busy';
          if (sf) L.push(`        units = yield from ${pref}.seize(s, ${units}${stay ? ', stay_at=st' : ''})  # wait for ${units} of ${poolById[sf.pool].name}`);
          L.push('        lane = st.start(s)',
            `        d = ${svc}  # service time`, '        yield env.timeout(d)', `        ${pf > 0 && ma > 1 ? 'outcome = ' : ''}st.finish(s, lane, tq, d${fargs})`);
          if (sf) {
            if (stay) L.push(`        ${pref}.release(s, units, stay_at=st)  # ${poolById[sf.pool].name} stay here while soldiers are waiting`);
            else if (sf.until && byId[sf.until]) L.push(`        s.hold(${pref}, units, until=${str(K[sf.until])})  # ${poolById[sf.pool].name} stay with the soldier until ${name(sf.until)}`);
            else L.push(`        ${pref}.release(s, units)  # hand ${poolById[sf.pool].name} back`);
          }
        }
        if (pf > 0 && ma > 1) {
          const rt = model.edges.filter(e => e.from === n.id && e.cond === 'retest');
          L.push(`    if outcome == "retest":  # failed attempt, ${ma - 1} retest${ma > 2 ? 's' : ''} allowed`);
          if (rt.length) L.push(...choose(n, rt, '        ')); else L.push(`        return ${str(k)}  # rejoin this queue`);
        }
        L.push(...routing(n));
        const br = n.breaks;
        if (br && br.enabled) {
          const every = +br.every || 0, g = Math.max(1, Math.round(+br.servers || 1)), stg = +br.stagger || 0;
          L.push(...breakLines(br, 'st.grader_break', `breaks_${k}`, doc(`Grader breaks: ${g} grader${g > 1 ? 's' : ''} for ${br.duration} min, first at ${br.first} min${every > 0 ? ', every ' + every + ' min' : ''}${g > 1 && stg ? ', staggered ' + stg + ' min' : ''}.`), [`    st = stations[${str(k)}]`]));
          startLines.push(`    env.process(breaks_${k}())`);
        }
      }
      if (n.type === 'delay') {
        L.push(`def step_${k}(s):`, doc(`${n.name}: delay ${DL(n.delay)} min, no capacity limit.`), `    sim.delay(s, ${str(k)})`,
          `    yield env.timeout(${sample(n.delay, `R[${str(k)}]`)})`, ...routing(n));
      }
      if (n.type === 'custom') {
        const outs = model.edges.filter(e => e.from === n.id);
        L.push(`def route_${k}(s):`, doc(`Arrows out of ${n.name}. next_block(s) calls this.`), ...routing(n));
        L.push(`ROUTES[${str(k)}] = route_${k}`);
        const arr = outs.map(e => `${str(name(e.to))}: ${isZero(e.travel) ? str(K[e.to]) : `lambda s: walk(s, ${str(k)}, ${str(K[e.to])}, ${str(e.id)}, ${sample(e.travel, 'R["route"]')})`}`);
        L.push(`ARROWS[${str(k)}] = {${arr.join(', ')}}  # used by go(s, "Block name")`, '');
        L.push('# your code', '');
        const cc = customCode(n, k);
        cmap[n.id] = { at: L.length, map: cc.map };
        L.push(...cc.out);
      }
      if (n.type === 'sink') {
        L.push(`def step_${k}(s):`, doc(`${n.name}: soldiers leave the system here.`), `    sim.leave(s, ${str(k)}, ${str(n.name)})`, '    return None');
      }
      blocks[n.id] = L.join('\n');
    }
    const nSrc = model.nodes.filter(n => n.type === 'source').length;
    const pools = model.pools || [];
    const poolLines = [], poolCode = {};
    if (pools.length) {
      poolLines.push('# ' + '-'.repeat(3) + ' Shared resources ' + '-'.repeat(40), '',
        'def build_pools():', '    """Create every shared resource for one replication."""', '    return {',
        ...pools.map(p => `        ${str(PK[p.id])}: Pool(${str(PK[p.id])}, ${str(p.name)}, count=${Math.max(1, Math.round(+p.count || 1))}${isZero(p.walk) ? '' : `, walk=lambda r: ${sample(p.walk, 'r')}`}),`), '    }');
      for (const p of pools) { const br = p.breaks;
        poolCode[p.id] = ['# built in build_pools():', `#     ${str(PK[p.id])}: Pool(${str(PK[p.id])}, ${str(p.name)}, count=${Math.max(1, Math.round(+p.count || 1))}${isZero(p.walk) ? '' : `, walk=lambda r: ${sample(p.walk, 'r')}`})`, ...(isZero(p.walk) ? [] : ['# walk: minutes for a grader to walk between the pool and a station, each way']), '', '# a station borrows units like this:', `#     units = yield from pools[${str(PK[p.id])}].seize(s, 1)`, `#     ...`, `#     pools[${str(PK[p.id])}].release(s, units)`];
        if (br && br.enabled) { const every = +br.every || 0, g = Math.max(1, Math.round(+br.servers || 1));
          poolLines.push(...breakLines(br, 'pool.grader_break', `breaks_${PK[p.id]}`, doc(`${p.name} breaks: ${g} at a time for ${br.duration} min, first at ${br.first} min${every > 0 ? ', every ' + every + ' min' : ''}.`), [`    pool = pools[${str(PK[p.id])}]`]));
          poolCode[p.id].push(...breakLines(br, 'pool.grader_break', `breaks_${PK[p.id]}`, doc(`${p.name} breaks: ${g} at a time for ${br.duration} min, first at ${br.first} min${every > 0 ? ', every ' + every + ' min' : ''}.`), [`    pool = pools[${str(PK[p.id])}]`]));
          startLines.push(`    env.process(breaks_${PK[p.id]}())`); } }
      poolLines.push('', '');
    }
    const customKeys = model.nodes.filter(n => n.type === 'custom').map(n => str(K[n.id]));
    const setup = [
      '# ' + '='.repeat(77), '# Wiring: element table, stations and one replication', '# ' + '='.repeat(77),
      `STEPS = {${model.nodes.map(n => `${str(K[n.id])}: step_${K[n.id]}`).join(', ')}}`,
      `TITLES.update({${model.nodes.map(n => `${str(K[n.id])}: ${str(n.name)}`).join(', ')}})`,
      `NODES = [${model.nodes.map(n => str(K[n.id])).join(', ')}]  # order used by the event log`, '',
      'def build():', '    """Create every station (queue + lanes) for one replication."""', '    return {', ...buildLines, '    }', '',
      'def run_replication(seed, rep, run_length, warmup, log_on=False):',
      '    """Run one replication and return its statistics."""',
      '    global env, R, sim, stations, pools',
      '    sim = Sim(NODES, seed, rep, run_length, warmup, log_on)',
      '    env, R = sim.env, sim.R',
      ...(customKeys.length ? [`    sim.custom = {${customKeys.join(', ')}}`] : []),
      `    pools = ${pools.length ? 'build_pools()' : '{}'}`,
      '    stations = build()',
      `    sim.open_sources = ${nSrc}`, ...startLines, '    return sim.run()'].join('\n');
    const S = model.settings || {};
    const header = `"""\n${model.name || 'Model'}\nSimPy model generated by DES Studio${opts.date ? ' on ' + opts.date : ''}. Times are in minutes.\nRun it with:   pip install simpy   then   python this_file.py\n"""`;
    const main = ['', 'if __name__ == "__main__":', `    REPS, SEED, RUN_LENGTH, WARMUP = ${num(S.reps || 10)}, ${num(S.seed || 1)}, ${num(S.runLength || 480)}, ${num(S.warmup || 0)}`,
      '    results = [run_replication(SEED, r, RUN_LENGTH, WARMUP) for r in range(REPS)]', '    print_summary(results)'].join('\n');
    // assemble, keeping track of where each Custom block's own lines land
    const ML = ['# ' + '='.repeat(77), '# Model elements (one block per element on the canvas)', '# ' + '='.repeat(77), ''];
    const lineMap = {};   // 1-based line in modelCode -> [node id, line in the cadet's code]
    for (const n of order(model)) {
      const start = ML.length, c = cmap[n.id];
      if (c) c.map.forEach((u, i) => { if (u) lineMap[start + c.at + i + 1] = [n.id, u]; });
      ML.push(...blocks[n.id].split('\n'), '', '');
    }
    if (poolLines.length) ML.push(...poolLines);
    ML.push(...setup.split('\n'));
    const modelCode = ML.join('\n');
    return { blocks, setup, modelCode, header, main, keys: K, poolKeys: PK, lineMap, poolCode };
  }
  return { gen, sample, surge };
})();
if (typeof module !== 'undefined') module.exports = CG;
