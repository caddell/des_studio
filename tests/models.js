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
