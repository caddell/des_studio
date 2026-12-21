// Browser acceptance tests for v3 (headless Chrome). Usage: node browser_v3.js <puppeteer dir> <pyodide base URL>
const puppeteer = require(process.argv[2] ? process.argv[2] + '/node_modules/puppeteer-core' : 'puppeteer-core');
const fs = require('fs'), path = require('path');
const BASE = process.argv[3] || 'http://localhost:8765/';
const FILE = 'file://' + path.resolve(__dirname, '../dist/DES_Studio.html') + '?pyodide=' + BASE;
let ok = true; const check = (l, c, d = '') => { ok = ok && !!c; console.log((c ? 'PASS ' : 'FAIL ') + l + (d ? '  [' + d + ']' : '')); };
(async () => {
  const b = await puppeteer.launch({executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox']});
  const p = await b.newPage(); await p.setViewport({width: 1600, height: 950});
  p.on('pageerror', e => console.log('PAGEERR', e.message));
  await p.goto(FILE);
  await p.evaluate(() => { localStorage.clear(); loadModel(TEMPLATES('aft')); });
  await p.waitForFunction(() => /Ready|Offline/.test(document.querySelector('#pyTxt').textContent), {timeout: 120000});
  check('engine boots in a Web Worker', await p.evaluate(() => Engine.ready && !!Engine.w), await p.evaluate(() => Engine.ver));
  const runAndWait = async () => { await p.click('#btnRun'); await p.waitForFunction(() => !Engine.job && document.querySelector('#btnRun span').textContent === 'Run', {timeout: 180000}); };
  // AFT run
  const t0 = Date.now(); await runAndWait();
  const aft = await p.evaluate(() => ({tis: sysAgg(results.reps).tis.m, pools: poolAgg(results.reps).map(x => [x.name, x.util.m, x.Wq.m]), rec: recAgg(results.reps).map(r => [r.name, r.mean.m]), attr: results.reps[0].entities[0].attr}));
  check('AFT v3 runs with Graders pool and Scorecard', aft.pools.length === 1 && aft.rec.length === 1 && aft.attr.result, JSON.stringify(aft) + ` ${(Date.now() - t0) / 1000}s`);
  // T9: export reproduces browser numbers
  const py = await p.evaluate(() => { const g = CG.gen(model, {date: 'x'}); return g.header + '\n' + document.querySelector('#runtime-src').textContent.trim() + '\n\n\n' + g.modelCode + '\n' + g.main + '\n'; });
  fs.writeFileSync('/tmp/export_v3.py', py);
  fs.writeFileSync('/tmp/browser_tis.json', JSON.stringify(aft.tis));
  await p.evaluate(() => drawFrame(150, true)); await p.screenshot({path: '/tmp/b1_anim.png'});
  await p.evaluate(() => { inspTab = 'setup'; select(null); }); await p.screenshot({path: '/tmp/b2_model.png'});
  await p.evaluate(() => select({kind: 'node', id: 'hrp'})); await p.screenshot({path: '/tmp/b3_hrp.png'});
  await p.evaluate(() => select({kind: 'node', id: 'score'})); await new Promise(r => setTimeout(r, 900)); await p.screenshot({path: '/tmp/b4_score.png'});
  // syntax check in the editor
  await p.evaluate(() => { const ta = document.querySelector('.ced textarea'); ta.value = ta.value.replace('return next_block(s)', 'return next_block(s'); ta.dispatchEvent(new Event('input')); });
  await new Promise(r => setTimeout(r, 1500));
  const se = await p.evaluate(() => [document.querySelector('.cmsg').textContent, !!document.querySelector('.ced .ln.err')]);
  check('syntax check flags the line in the editor', /Line \d+/.test(se[0]) && se[1], se[0]);
  await p.screenshot({path: '/tmp/b5_syntax.png'});
  // T6 through the UI: runtime error maps to block and line
  await p.evaluate(() => { node('score').code = 'def step(s):\n    """x"""\n    s.attr["a"] = 1\n    return go(s, "Medic")\n'; changed(); });
  await p.click('#btnRun'); await p.waitForFunction(() => !Engine.job, {timeout: 60000}); await new Promise(r => setTimeout(r, 300));
  const re = await p.evaluate(() => [document.querySelector('#toast').textContent, runError && runError.line, sel && sel.id, document.querySelector('.cmsg') && document.querySelector('.cmsg').textContent]);
  check('T6 runtime error names block and line and selects it', /Scorecard, line 4/.test(re[0]) && re[1] === 4 && re[2] === 'score', JSON.stringify(re));
  await p.screenshot({path: '/tmp/b6_rterr.png'});
  // T8: infinite loop is stopped and the page stays responsive
  await p.evaluate(() => { node('score').code = 'def step(s):\n    while True:\n        pass\n'; changed(); });
  await p.evaluate(() => { document.querySelector('#btnRun').click(); });
  await new Promise(r => setTimeout(r, 2500));
  const t1 = Date.now(); const alive = await p.evaluate(() => { let x = 0; for (let i = 0; i < 1e5; i++) x += i; return [x, document.querySelector('#btnRun span').textContent]; }); const lag = Date.now() - t1;
  check('T8 page responsive during a stuck run', lag < 500 && /Stop/.test(alive[1]), `eval ${lag} ms, button "${alive[1]}"`);
  await p.evaluate(() => document.querySelector('#btnRun').click());
  await p.waitForFunction(() => /Ready/.test(document.querySelector('#pyTxt').textContent) && !Engine.job, {timeout: 120000});
  check('T8 Stop ends the run and the engine restarts', true, await p.evaluate(() => document.querySelector('#toast').textContent));
  // T4: deadlock warning
  await p.evaluate(() => { node('score').code = STARTER_CODE; node('hrp').staff.units = 9; changed(); select(null); });
  const iss = await p.evaluate(() => checkModel().map(i => i.join(': ')));
  check('T4 units needed > pool size is an error', iss.some(i => /needs 9 Graders but there are only 6/.test(i)), iss.join(' | '));
  await p.evaluate(() => { node('hrp').staff.units = 1; node('hrp').staff.until = 'r4'; changed(); });
  const iss2 = await p.evaluate(() => checkModel().map(i => i.join(': ')));
  check('T4 hold-until through another user of the pool warns', iss2.some(i => /deadlock/.test(i)), iss2.join(' | '));
  await p.evaluate(() => { node('hrp').staff.until = ''; changed(); });
  // copy / paste a custom block
  await p.evaluate(() => { select({kind: 'node', id: 'score'}); document.activeElement.blur(); });
  const pasted = await p.evaluate(() => { const dt = new DataTransfer(); const ce = new ClipboardEvent('copy', {clipboardData: dt}); document.dispatchEvent(ce); const pe = new ClipboardEvent('paste', {clipboardData: dt}); const before = model.nodes.length; document.dispatchEvent(pe); const n = model.nodes[model.nodes.length - 1]; return [model.nodes.length - before, n.name, n.code === node('score').code]; });
  check('copy and paste a Custom block with its code', pasted[0] === 1 && pasted[2], JSON.stringify(pasted));
  await p.evaluate(() => { model.nodes.pop(); changed(); render(); });
  // T10: no new buttons in the default view (v2: header + rail + inspector)
  const ctl = await p.evaluate(() => { select(null); const vis = e => e.offsetParent !== null; return {buttons: [...document.querySelectorAll('header button, #rail .tool, #insp button')].filter(vis).length, inputs: [...document.querySelectorAll('#insp input, #insp select')].filter(vis).length}; });
  console.log('T10 controls in default view', JSON.stringify(ctl));
  fs.writeFileSync('/tmp/controls_v3.json', JSON.stringify(ctl));
  // pool tray and results
  await p.evaluate(() => { loadModel(TEMPLATES('aft')); }); await runAndWait();
  await p.evaluate(() => drawFrame(95, true)); await p.screenshot({path: '/tmp/b7_tray.png'});
  await p.evaluate(() => showView('results')); await new Promise(r => setTimeout(r, 500)); await p.screenshot({path: '/tmp/b8_results.png', fullPage: true});
  // validate still works through the worker
  await p.evaluate(() => showView('validate')); await p.click('#vRun'); await p.waitForFunction(() => document.querySelector('#validate table'), {timeout: 180000});
  const cov = await p.evaluate(() => [...document.querySelectorAll('#validate .badge')].map(x => x.textContent));
  check('Validate tab (M/M/c vs Erlang C) runs through the worker', cov.length === 5, cov.join(','));
  await b.close(); process.exit(ok ? 0 : 1);
})();
