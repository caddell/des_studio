"""Engine acceptance tests T1, T2, T3, T5, T6, T7. Run: python3 tests/test_engine.py (needs node and simpy)."""
import json, math, pathlib, statistics, subprocess, sys

HERE = pathlib.Path(__file__).parent


def load(name):
    code = subprocess.run(['node', str(HERE / 'models.js'), name], capture_output=True, text=True, check=True).stdout
    ns = {}
    exec(compile(code, name, 'exec'), ns)
    return ns


def reps(name, n, T, W, seed=11, log=False):
    run = load(name)['run_replication']
    return [run(seed, r, T, W, log) for r in range(n)]


def ci(xs):
    m, n = statistics.fmean(xs), len(xs)
    return m, 2.262 * statistics.stdev(xs) / math.sqrt(n) if n == 10 else 1.96 * statistics.stdev(xs) / math.sqrt(n)


ok = True
def check(label, cond, detail=''):
    global ok
    ok &= bool(cond)
    print(('PASS ' if cond else 'FAIL ') + label + (f'  [{detail}]' if detail else ''))


# T1: pooled M/M/1, rho 0.6, Wq 1.5
R = reps('t1', 10, 20000, 1000)
u, uh = ci([r['pools'][0]['util'] for r in R]); w, wh = ci([r['pools'][0]['Wq'] for r in R])
check('T1 pool utilization covers 0.6', abs(u - 0.6) <= uh, f'{u:.4f} +/- {uh:.4f}')
check('T1 pool wait covers 1.5', abs(w - 1.5) <= wh, f'{w:.4f} +/- {wh:.4f}')

# T2: own lanes vs pool of the same size give identical results
a = reps('t2own', 3, 2000, 0); b = reps('t2pool', 3, 2000, 0)
same = all(abs(x['summary']['tis'] - y['summary']['tis']) < 1e-9 and abs(x['stations'][0]['Wq'] - y['stations'][0]['Wq']) < 1e-9 for x, y in zip(a, b))
check('T2 three lanes == three lanes staffed by a pool of 3', same, f"{a[0]['summary']['tis']:.6f} vs {b[0]['summary']['tis']:.6f}")

# T3: hold until the exit: each soldier keeps the grader exactly 5 min
r = reps('t3', 1, 200, 0, log=True)[0]
seize = [row for row in r['log'] if row[1] == 12]; rel = [row for row in r['log'] if row[1] == 13]
held = [b[0] - a[0] for a, b in zip(seize, rel)]
check('T3 grader held exactly service + walk (5 min) for 5 soldiers', len(held) == 5 and all(abs(h - 5) < 1e-9 for h in held), str(held))
check('T3 pool utilization = 25 / run end', abs(r['pools'][0]['util'] - 25 / r['summary']['end']) < 1e-9, f"{r['pools'][0]['util']:.6f}")

# T5: starter Custom code reproduces a U(1,2) delay exactly
a = reps('t5delay', 3, 1000, 0, log=True); b = reps('t5custom', 3, 1000, 0, log=True)
check('T5 starter Custom block == Uniform(1,2) delay (summary, stations, event log)',
      all(json.dumps([x['summary'], x['stations'], x['log']]) == json.dumps([y['summary'], y['stations'], y['log']]) for x, y in zip(a, b)))

# T6: go() to a missing arrow names the block, the target and the arrows that exist
try:
    reps('t6', 1, 100, 0); check('T6 go() error raised', False)
except Exception as e:
    msg = str(e)
    check('T6 go() error is specific', "no arrow from 'Sort' to 'Medic'" in msg and "'out'" in msg and 'soldier 1' in msg, msg)

# T7: record() tallies and s.attr export
r = reps('t7', 1, 100, 0)[0]
rec = r['records'].get('id squared', {})
check('T7 record() mean of id^2 over 20 soldiers', rec.get('n') == 20 and abs(rec['mean'] - sum(i * i for i in range(1, 21)) / 20) < 1e-9, str(rec))
check('T7 s.attr exported per soldier', [e['attr'].get('go') for e in r['entities']][:4] == [False, True, False, True])

sys.exit(0 if ok else 1)
