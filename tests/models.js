// Small models used by the engine tests. Run: node models.js <name>  -> prints generated Python
const CG = require('../src/codegen.js');
const fs = require('fs'), path = require('path');
const exp = mean => ({type: 'exponential', mean}), K = value => ({type: 'constant', value});
const E = (from, to, o = {}) => Object.assign({id: 'e_' + from + '_' + to, from, to, p: 1, cond: 'any', travel: K(0)}, o);
const src = (id, ia, extra = {}) => Object.assign({id, type: 'source', name: id, interarrival: ia, batch: 1, maxArrivals: '', firstAt: '', types: [{name: 'Standard', p: 1}]}, extra);
const stn = (id, servers, service, extra = {}) => Object.assign({id, type: 'station', name: id, servers, service, queueCap: '', pFail: 0, maxAttempts: 1,
  breaks: {enabled: false}, batch: {enabled: false}}, extra);
const sink = id => ({id, type: 'sink', name: id});
const STARTER = 'def step(s):\n    """Describe what happens here."""\n    yield env.timeout(rng.uniform(1, 2))   # rng = this block\'s random stream\n    return next_block(s)\n';
const M = {
  // T1: two Poisson streams (0.3/min each) share one server with exp(1): M/M/1 with rho 0.6, Wq 1.5
  t1: {name: 't1', pools: [{id: 'p', name: 'Server', count: 1}], nodes: [src('a', exp(1 / 0.3)), src('b', exp(1 / 0.3)),
    stn('A', 50, exp(1), {staff: {pool: 'p', units: 1, until: ''}}), stn('B', 50, exp(1), {staff: {pool: 'p', units: 1, until: ''}}), sink('out')],
    edges: [E('a', 'A'), E('b', 'B'), E('A', 'out'), E('B', 'out')]},
  // T2: 3 own lanes vs 3 lanes staffed by a pool of 3
  t2own: {name: 't2', pools: [], nodes: [src('a', exp(1)), stn('S', 3, exp(2.5)), sink('out')], edges: [E('a', 'S'), E('S', 'out')]},
  t2pool: {name: 't2', pools: [{id: 'p', name: 'Crew', count: 3}], nodes: [src('a', exp(1)), stn('S', 3, exp(2.5), {staff: {pool: 'p', units: 1, until: ''}}), sink('out')], edges: [E('a', 'S'), E('S', 'out')]},
  // T3: grader holds until the soldier reaches the exit: busy 2 + 3 = 5 min per soldier
  t3: {name: 't3', pools: [{id: 'p', name: 'Grader', count: 1}], nodes: [src('a', K(10), {maxArrivals: 5, firstAt: 0}),
    stn('S', 1, K(2), {staff: {pool: 'p', units: 1, until: 'out'}}), {id: 'd', type: 'delay', name: 'walk', delay: K(3)}, sink('out')],
    edges: [E('a', 'S'), E('S', 'd'), E('d', 'out')]},
  // T11: "stay while soldiers wait" on a single station equals its own lanes
  t11stay: {name: 't2', pools: [{id: 'p', name: 'Crew', count: 3}], nodes: [src('a', exp(1)), stn('S', 3, exp(2.5), {staff: {pool: 'p', units: 1, until: '@busy'}}), sink('out')], edges: [E('a', 'S'), E('S', 'out')]},
  // T12: two stations share 2 graders; A is busy. Plain release vs A keeps its graders while busy.
  t12plain: {name: 't12', pools: [{id: 'p', name: 'Graders', count: 2}], nodes: [src('a', exp(0.8), {maxArrivals: 300}), src('b', exp(3), {maxArrivals: 80}),
    stn('A', 4, exp(1), {staff: {pool: 'p', units: 1, until: ''}}), stn('B', 4, exp(1), {staff: {pool: 'p', units: 1, until: ''}}), sink('out')],
    edges: [E('a', 'A'), E('b', 'B'), E('A', 'out'), E('B', 'out')]},
  t12stay: {name: 't12', pools: [{id: 'p', name: 'Graders', count: 2}], nodes: [src('a', exp(0.8), {maxArrivals: 300}), src('b', exp(3), {maxArrivals: 80}),
    stn('A', 4, exp(1), {staff: {pool: 'p', units: 1, until: '@busy'}}), stn('B', 4, exp(1), {staff: {pool: 'p', units: 1, until: ''}}), sink('out')],
    edges: [E('a', 'A'), E('b', 'B'), E('A', 'out'), E('B', 'out')]},
  // T13: grader walks 1 min each way: soldier waits 1 min for the walk, grader busy 1 + 2 + 1 min
  t13: {name: 't13', pools: [{id: 'p', name: 'Grader', count: 1, walk: K(1)}], nodes: [src('a', K(10), {maxArrivals: 5, firstAt: 0}),
    stn('S', 1, K(2), {staff: {pool: 'p', units: 1, until: ''}}), sink('out')], edges: [E('a', 'S'), E('S', 'out')]},
  // T14: 1 own lane + 2 helpers called at 1 waiting is an M/M/3 queue
  t14: {name: 't2', pools: [{id: 'p', name: 'Crew', count: 3}], nodes: [src('a', exp(1)), stn('S', 1, exp(2.5), {staff: {mode: 'surge', pool: 'p', units: 1, max: 3, callAt: 1, until: '@busy'}}), sink('out')], edges: [E('a', 'S'), E('S', 'out')]},
  // T15: 1 own lane, 1 helper called at 3 waiting who stays until no one is waiting (Markov chain in test_engine.py)
  t15: {name: 't15', pools: [{id: 'p', name: 'Crew', count: 1}], nodes: [src('a', exp(1 / 0.9)), stn('S', 1, exp(1), {staff: {mode: 'surge', pool: 'p', units: 1, max: 2, callAt: 3, until: '@busy'}}), sink('out')], edges: [E('a', 'S'), E('S', 'out')]},
  // T16: two stations compete for 3 walking helpers, with own-grader breaks, pool breaks, retests and a pool-staffed station
  ...Object.fromEntries(['@busy', ''].map((until, i) => ['t16' + 'ab'[i], {name: 't16', pools: [{id: 'p', name: 'Graders', count: 3, walk: {type: 'uniform', min: 0.2, max: 0.8}, breaks: {enabled: true, first: 50, every: 100, duration: 10, servers: 1, stagger: 0}}],
    nodes: [src('a', exp(6), {batch: 10, maxArrivals: 400}), src('b', exp(3), {maxArrivals: 100}),
      stn('A', 3, exp(2), {pFail: 0.1, maxAttempts: 2, breaks: {enabled: true, first: 30, every: 60, duration: 10, servers: 2, stagger: 5}, staff: {mode: 'surge', pool: 'p', units: 1, max: 5, callAt: 4, until}}),
      stn('B', 2, exp(2), {staff: {mode: 'surge', pool: 'p', units: 1, max: 4, callAt: 2, until}}),
      stn('C', 2, exp(1), {staff: {pool: 'p', units: 1, until: ''}}), sink('out')],
    edges: [E('a', 'A'), E('A', 'B'), E('b', 'C'), E('B', 'out'), E('C', 'out')]}])),
  // T5: starter Custom code vs a U(1,2) delay with the same name and position
  t5delay: {name: 't5', nodes: [src('a', exp(2)), {id: 'x', type: 'delay', name: 'Work', delay: {type: 'uniform', min: 1, max: 2}}, stn('S', 1, exp(1.5)), sink('out')],
    edges: [E('a', 'x'), E('x', 'S'), E('S', 'out')]},
  t5custom: {name: 't5', nodes: [src('a', exp(2)), {id: 'x', type: 'custom', name: 'Work', code: STARTER}, stn('S', 1, exp(1.5)), sink('out')],
    edges: [E('a', 'x'), E('x', 'S'), E('S', 'out')]},
  // T6: go() to a block with no arrow
  t6: {name: 't6', nodes: [src('a', exp(2)), {id: 'x', type: 'custom', name: 'Sort', code: 'def step(s):\n    """Send everyone to the medic."""\n    return go(s, "Medic")\n'}, sink('out')],
    edges: [E('a', 'x'), E('x', 'out')]},
  // T7: record() and s.attr
  t7: {name: 't7', nodes: [src('a', K(1), {maxArrivals: 20, firstAt: 0}), {id: 'x', type: 'custom', name: 'Score',
    code: 'def step(s):\n    s.attr["go"] = s.id % 2 == 0\n    record("id squared", s.id ** 2)\n    return next_block(s)\n'}, sink('out')],
    edges: [E('a', 'x'), E('x', 'out')]},
};
if (require.main === module) {
  const m = M[process.argv[2]];
  const g = CG.gen(m);
  process.stdout.write(fs.readFileSync(path.join(__dirname, '../src/runtime.py'), 'utf8') + '\n\n' + g.modelCode + '\n');
}
module.exports = {M, STARTER};
