# =============================================================================
# DES Studio runtime library
# Bookkeeping that every model shares: random-number streams, the event log
# used for animation, and time-weighted statistics. The model-specific SimPy
# logic (what each soldier does at each element) is generated below it.
# =============================================================================
import simpy, random, math, json, statistics

env = None        # simpy.Environment for the current replication
R = None          # dict of random-number streams, one per element (+ "route")
sim = None        # Sim object: log + system statistics
stations = None   # dict of Station objects for the current replication
pools = None      # dict of Pool objects (shared resources) for the current replication


class Soldier:
    """One entity moving through the model, with its attributes."""
    def __init__(self, sid, source, heat, stype, tidx, now):
        self.id, self.source, self.heat, self.type, self.tidx = sid, source, heat, stype, tidx
        self.arrive, self.exit, self.sink, self.how = now, None, '', ''
        self.wait, self.svc, self.attempts, self.nogo = {}, {}, {}, []
        self.attr = {}     # your own attributes, set in Custom blocks; exported to CSV
        self.at = None     # key of the block the soldier is in now
        self.held = []     # shared-resource units carried to a later block: (pool, units, until)

    def hold(self, pool, units, until):
        """Keep `units` of `pool` until this soldier reaches block `until`."""
        self.held.append((pool, units, until))

    def release_held(self, where=None):
        """Give back units held until block `where` (all of them when where is None)."""
        keep = []
        for pool, units, until in self.held:
            if where is None or until == where:
                pool.release(self, units)
            else:
                keep.append((pool, units, until))
        self.held = keep


class Sim:
    """Event log, random streams and system-level statistics for one replication."""
    def __init__(self, nodes, seed, rep, run_length, warmup, log_on, log_cap=250000):
        self.env = simpy.Environment()
        base = int(seed) * 1000003 + int(rep) * 7919
        self.base = base
        self.R = {k: random.Random(base + 101 * (i + 1)) for i, k in enumerate(nodes)}
        self.R['route'] = random.Random(base + 17)
        self.idx = {k: i for i, k in enumerate(nodes)}
        self.rep, self.T, self.W = rep, float(run_length), float(warmup)
        self.log_on, self.log_cap, self.rows = log_on, log_cap, []
        self.soldiers, self.n, self.area, self.last = [], 0, 0.0, 0.0
        self.open_sources = 0
        self.all_done = self.env.event()
        self.npools = 0
        self.custom = set()      # keys of Custom blocks (logged like a delay for animation)
        self.tallies = {}        # record(name, value) observations after warm-up

    def log(self, *row):
        if self.log_on and len(self.rows) < self.log_cap:
            self.rows.append([round(row[0], 4)] + list(row[1:]))

    def _acc(self):
        t0 = max(self.last, self.W)
        if self.env.now > t0:
            self.area += self.n * (self.env.now - t0)
        self.last = self.env.now

    def new_soldier(self, key, source, heat, types):
        """Create a soldier at a source; its type is drawn from `types` [(name, weight), ...]."""
        u, ti = self.R[key].random() * sum(w for _, w in types), 0
        for j, (_, w) in enumerate(types):
            u -= w
            if u <= 0:
                ti = j
                break
        s = Soldier(len(self.soldiers) + 1, source, heat, types[ti][0], ti, self.env.now)
        self.soldiers.append(s)
        self._acc(); self.n += 1
        self.log(self.env.now, 0, s.id, self.idx[key], heat, ti)
        return s

    def source_done(self):
        self.open_sources -= 1
        self._check_done()

    def _check_done(self):
        if self.open_sources == 0 and self.n == 0 and not self.all_done.triggered:
            self.all_done.succeed()

    def leave(self, s, key, sink, how='exit'):
        """Soldier leaves the system (exit, balk with nowhere to go, or dead end)."""
        self.log(self.env.now, 6, s.id, self.idx[key])
        s.exit, s.sink, s.how = self.env.now, sink, how
        s.release_held()
        self._acc(); self.n -= 1
        self._check_done()

    def delay(self, s, key):
        self.log(self.env.now, 4, s.id, self.idx[key])

    def run(self):
        env = self.env
        env.run(until=simpy.AnyOf(env, [env.timeout(self.T), self.all_done]))
        return self.results()

    def results(self):
        end, W = self.env.now, self.W
        for st in stations.values():
            st.acc()
        for p in pools.values():
            p.acc()
        self._acc()
        span = max(end - W, 1e-9)
        sts = [st.summary(span) for st in stations.values()]
        done = [s for s in self.soldiers if s.exit is not None]
        tis = [s.exit - s.arrive for s in done if s.arrive >= W and s.how == 'exit']
        summary = {
            'rep': self.rep, 'end': end, 'created': len(self.soldiers),
            'exited': sum(1 for s in done if s.how == 'exit'),
            'balked': sum(1 for s in done if s.how == 'balk'),
            'wip': self.area / span, 'tis': (sum(tis) / len(tis)) if tis else 0.0,
            'makespan': max((s.exit for s in done), default=0.0),
            'thru': len(tis) / span * 60.0, 'nogo': sum(1 for s in self.soldiers if s.nogo),
        }
        ents = [{'eid': s.id, 'rep': self.rep, 'heat': s.heat, 'type': s.type, 'source': s.source,
                 'arrive': round(s.arrive, 4), 'exit': None if s.exit is None else round(s.exit, 4),
                 'sink': s.sink, 'how': s.how or 'in_system',
                 'wait': {k: round(v, 4) for k, v in s.wait.items()},
                 'svc': {k: round(v, 4) for k, v in s.svc.items()}, 'nogo': '|'.join(s.nogo)}
                for s in self.soldiers]
        for e, s in zip(ents, self.soldiers):
            e['attr'] = {k: (v if isinstance(v, (int, float, str, bool)) or v is None else str(v)) for k, v in s.attr.items()}
        recs = {k: {'n': len(v), 'mean': statistics.fmean(v) if v else 0.0,
                    'sd': statistics.stdev(v) if len(v) > 1 else 0.0,
                    'min': min(v) if v else 0.0, 'max': max(v) if v else 0.0}
                for k, v in self.tallies.items()}
        return {'summary': summary, 'stations': sts, 'pools': [p.summary(span) for p in pools.values()],
                'records': recs, 'entities': ents, 'log': self.rows}


def walk(s, frm, to, edge, t):
    """Move a soldier along an arrow that takes t minutes."""
    if t > 0:
        sim.log(env.now, 5, s.id, sim.idx[frm], sim.idx[to], round(t, 4), edge)
        yield env.timeout(t)
    return to


def soldier(s, where, steps):
    """A soldier's whole life: run each element's step until one returns None."""
    while where is not None:
        s.at = where
        s.release_held(where)          # hand back shared units held "until" this block
        if where in sim.custom:
            sim.delay(s, where)        # show the soldier inside the Custom block
        try:
            r = steps[where](s)
            while hasattr(r, 'send'):  # a step (or next_block with walking time) may be a generator
                r = yield from r
        except BlockError:
            raise
        except Exception as err:
            raise BlockError(f"{type(err).__name__}: {err} (block {TITLES.get(where, where)!r}, soldier {s.id}, t = {env.now:.2f} min)",
                             where, s.id, env.now) from err
        where = r


class BlockError(Exception):
    """An error inside a block, with the block, soldier and time it happened."""
    def __init__(self, msg, key=None, sid=None, t=None):
        super().__init__(msg)
        self.key, self.sid, self.t = key, sid, t


# --- helpers for Custom blocks ----------------------------------------------
ROUTES = {}   # block key -> function choosing the next block from its arrows
ARROWS = {}   # block key -> {target block name: target key}
TITLES = {}   # block key -> block name


def next_block(s):
    """Follow this block's arrows (weights, soldier types) to the next block."""
    return ROUTES[s.at](s)


def go(s, name):
    """Send the soldier along the arrow to the block called `name`."""
    arrows = ARROWS.get(s.at, {})
    if name not in arrows:
        have = ", ".join(repr(n) for n in arrows) or "none"
        raise ValueError(f"go(): no arrow from {TITLES.get(s.at, s.at)!r} to {name!r}. Arrows out: {have}")
    return arrows[name]


def leave(s):
    """The soldier leaves the system from this block (counted as completed)."""
    sim.leave(s, s.at, TITLES.get(s.at, s.at))
    return None


def record(name, value):
    """Save one observation of `value` under `name`; Results shows its mean and CI."""
    if env.now >= sim.W:
        sim.tallies.setdefault(str(name), []).append(float(value))


class Batch:
    """General bulk service rule (a, b) with a timeout T."""
    def __init__(self, min=1, max=1, timeout=None, common_time=None):
        self.a, self.b, self.T, self.common_time = min, max, timeout, common_time


class Station:
    """A queue in front of `servers` identical lanes, with statistics."""
    def __init__(self, key, name, servers=1, queue_cap=None, batch=None):
        self.key, self.name, self.c = key, name, servers
        self.queue_cap, self.batch = queue_cap, batch
        self.dispatches = batch is not None   # True: _dispatch() hands out lanes instead of self.lanes
        self.lanes = simpy.PriorityResource(env, capacity=servers)   # priority 0 = break, 1 = soldier
        self.free = list(range(servers))
        self.nq = self.nb = self.nbrk = 0
        self.aq = self.ab = self.abrk = 0.0
        self.last, self.maxq = 0.0, 0
        self.waits, self.svcs, self.bsizes = [], [], []
        self.served = self.balked = self.retests = self.nogo = 0
        self.bq, self.pending_breaks = [], []
        self.kept, self.unit_waiters = [], []   # shared-resource units staying at this station

    # --- time-weighted statistics -------------------------------------------
    def acc(self):
        t0 = max(self.last, sim.W)
        if env.now > t0:
            dt = env.now - t0
            self.aq += self.nq * dt; self.ab += self.nb * dt; self.abrk += self.nbrk * dt
        self.last = env.now

    # --- queue --------------------------------------------------------------
    def full(self):
        if self.queue_cap is None:
            return False
        return self.nq >= self.queue_cap and (self.batch is not None or self.nb + self.nbrk >= self.c)

    def balk(self, s):
        if env.now >= sim.W:
            self.balked += 1
        sim.log(env.now, 7, s.id, sim.idx[self.key])

    def arrive(self, s):
        self.acc(); self.nq += 1; self.maxq = max(self.maxq, self.nq)
        sim.log(env.now, 1, s.id, sim.idx[self.key])
        return env.now

    # --- one soldier per lane -----------------------------------------------
    def start(self, s):
        self.acc(); self.nq -= 1; self.nb += 1
        lane = self.free.pop(0)
        sim.log(env.now, 2, s.id, sim.idx[self.key], lane)
        return lane

    def finish(self, s, lane, tq, d, p_fail=0.0, max_attempts=1):
        """Record service, free the lane, and decide pass / retest / NO-GO."""
        self.acc(); self.nb -= 1
        self.free.append(lane); self.free.sort()
        return self._record(s, lane, tq, d, p_fail, max_attempts)

    def _record(self, s, lane, tq, d, p_fail, max_attempts):
        wait = env.now - d - tq
        if tq >= sim.W:
            self.waits.append(wait); self.svcs.append(d); self.served += 1
        s.wait[self.name] = s.wait.get(self.name, 0.0) + wait
        s.svc[self.name] = s.svc.get(self.name, 0.0) + d
        s.attempts[self.key] = s.attempts.get(self.key, 0) + 1
        outcome, code = 'pass', 0
        if p_fail > 0 and sim.R[self.key].random() < p_fail:
            if s.attempts[self.key] < max_attempts:
                outcome, code = 'retest', 1
                if tq >= sim.W:
                    self.retests += 1
            else:
                s.nogo.append(self.name); code = 2
                if tq >= sim.W:
                    self.nogo += 1
        sim.log(env.now, 3, s.id, sim.idx[self.key], lane, code)
        return outcome

    # --- batches ------------------------------------------------------------
    def join_batch(self, s):
        """Wait until the batch rule releases this soldier. Returns (lane, batch, common time)."""
        ev = env.event()
        self.bq.append((s, env.now, ev))
        if self.batch.T is not None:
            env.process(self._timer())
        self._dispatch()
        lane, group, d = yield ev
        sim.log(env.now, 2, s.id, sim.idx[self.key], lane)
        return lane, group, d

    def _timer(self):
        yield env.timeout(self.batch.T)
        self._dispatch()

    def _dispatch(self):
        B = self.batch
        while self.free:
            if self.pending_breaks:
                self.pending_breaks.pop(0).succeed(self.free.pop(0))
                continue
            if not self.bq:
                break
            timed_out = B.T is not None and env.now - self.bq[0][1] >= B.T - 1e-9
            if len(self.bq) < B.a and not timed_out:
                break
            take, self.bq = self.bq[:B.b], self.bq[B.b:]
            lane = self.free.pop(0)
            self.acc(); self.nq -= len(take); self.nb += 1
            flag = 1 if len(take) < B.a else 0
            if env.now >= sim.W:
                self.bsizes.append([len(take), flag])
            sim.log(env.now, 10, -1, sim.idx[self.key], lane, len(take), flag)
            d = B.common_time() if B.common_time else None
            group = {'left': len(take)}
            for (_s, _tq, ev) in take:
                ev.succeed((lane, group, d))

    def finish_batch(self, s, lane, group, tq, d, p_fail=0.0, max_attempts=1):
        """The batch's lane frees up when its last soldier finishes."""
        group['left'] -= 1
        if group['left'] == 0:
            self.acc(); self.nb -= 1
            self.free.append(lane); self.free.sort()
            sim.log(env.now, 11, -1, sim.idx[self.key], lane)
            self._dispatch()
        return self._record(s, lane, tq, d, p_fail, max_attempts)

    # --- grader breaks --------------------------------------------------------
    def grader_break(self, duration, delay=0):
        """One grader goes on break: finishes the current soldier, then the lane closes."""
        yield env.timeout(delay)
        if self.dispatches:
            ev = env.event(); self.pending_breaks.append(ev); self._dispatch()
            lane = yield ev
            req = None
        else:
            req = self.lanes.request(priority=0)
            yield req
            lane = self.free.pop(0)
        self.acc(); self.nbrk += 1
        sim.log(env.now, 8, -1, sim.idx[self.key], lane)
        yield env.timeout(duration)
        self.acc(); self.nbrk -= 1
        self.free.append(lane); self.free.sort()
        sim.log(env.now, 9, -1, sim.idx[self.key], lane)
        if req is not None:
            self.lanes.release(req)
        else:
            self._dispatch()

    def summary(self, span):
        b = self.bsizes
        return {'id': self.key, 'name': self.name, 'c': self.c,
                'util': self.ab / (self.c * span), 'brk': self.abrk / (self.c * span),
                'Lq': self.aq / span, 'Wq': (sum(self.waits) / len(self.waits)) if self.waits else 0.0,
                'maxq': self.maxq, 'served': self.served, 'balked': self.balked,
                'retests': self.retests, 'nogo': self.nogo,
                'svc': (sum(self.svcs) / len(self.svcs)) if self.svcs else 0.0,
                'isBatch': self.batch is not None, 'batches': len(b),
                'bsize': (sum(x[0] for x in b) / len(b)) if b else 0.0,
                'timeouts': sum(x[1] for x in b), 'bsizes': b}



class SurgeStation(Station):
    """A station with its own lanes that calls helpers from a shared pool when it is overrun.

    call_at   : call a helper when this many soldiers are waiting. Helpers already on the way
                count against the line, so the station calls one helper per soldier over the limit.
    max_lanes : most lanes open at once, own lanes plus helpers. Each helper opens one lane.
    stay      : True  = a helper stays until no one is waiting here
                False = a helper goes back after each soldier"""
    def __init__(self, key, name, servers, max_lanes, pool, call_at, stay=True, queue_cap=None):
        super().__init__(key, name, servers=servers, queue_cap=queue_cap)
        self.dispatches = True
        self.pool, self.max_lanes, self.call_at, self.stay = pool, max(servers, max_lanes), call_at, stay
        self.closed = list(range(servers, self.max_lanes))   # lanes only a helper can open
        self.here = {}       # open helper lane -> the pool unit working it
        self.line = []       # one event per waiting soldier, first come first served
        self.calls = []      # requests for helpers who have not arrived yet
        self.ahelp, self.helped = 0.0, 0
        self.id, self.at = -1, key   # lets the pool log a helper's trip under this station

    def acc(self):
        t0 = max(self.last, sim.W)
        if env.now > t0:
            self.ahelp += len(self.here) * (env.now - t0)
        super().acc()

    def full(self):
        return (self.queue_cap is not None and self.nq >= self.queue_cap
                and self.nb + self.nbrk >= self.c + len(self.here))

    def get_lane(self, s):
        """Wait for a lane (own lanes first, then helper lanes) and start service."""
        ev = env.event()
        self.line.append(ev)
        self._dispatch()
        lane = yield ev
        self.acc(); self.nq -= 1; self.nb += 1
        sim.log(env.now, 2, s.id, sim.idx[self.key], lane)
        return lane

    def finish(self, s, lane, tq, d, p_fail=0.0, max_attempts=1):
        """Record service, then give the lane to the next soldier or send the helper back."""
        self.acc(); self.nb -= 1
        outcome = self._record(s, lane, tq, d, p_fail, max_attempts)
        if lane in self.here and tq >= sim.W:
            self.helped += 1
        self.free.append(lane); self.free.sort()
        if lane in self.here and not self.stay:
            self._send_back(lane)
        self._dispatch()
        return outcome

    def _dispatch(self):
        while self.pending_breaks and self.free and self.free[0] < self.c:   # only own graders take breaks here
            self.pending_breaks.pop(0).succeed(self.free.pop(0))
        while self.line and self.free:
            self.line.pop(0).succeed(self.free.pop(0))
        for lane in [x for x in self.free if x in self.here]:                # no one waiting: helper goes back
            self._send_back(lane)
        want = max(0, min(len(self.line) - self.call_at + 1, len(self.closed)))
        while len(self.calls) < want:
            self._call()
        for req in [r for r in reversed(self.calls) if not r.triggered][:len(self.calls) - want]:
            self.calls.remove(req)                                           # line got shorter: withdraw the call
            req.cancel()
            self.pool.acc(); self.pool.nwait -= 1

    def _call(self):
        req = self.pool.res.request(priority=1)
        self.calls.append(req)
        self.pool.acc(); self.pool.nwait += 1
        env.process(self._come(req))

    def _come(self, req):
        """One helper: wait until the pool has a free unit, walk over, open a lane."""
        t0, p = env.now, self.pool
        yield req
        p.acc(); p.nbusy += 1
        d = p.walk(p.rng) if p.walk else 0.0
        sim.log(env.now, 12, -1, p.idx, 1, 0, sim.idx[self.key], round(d, 4))
        if d > 0:
            yield env.timeout(d)
        p.acc(); p.nwait -= 1
        if t0 >= sim.W:
            p.waits.append(env.now - t0); p.seizes += 1
        self.acc()
        self.calls.remove(req)
        lane = self.closed.pop(0)
        self.here[lane] = req
        sim.log(env.now, 16, -1, sim.idx[self.key], lane, round(d, 4))
        self.free.append(lane); self.free.sort()
        self._dispatch()

    def _send_back(self, lane):
        self.acc()
        self.free.remove(lane)
        self.closed.append(lane); self.closed.sort()
        sim.log(env.now, 17, -1, sim.idx[self.key], lane)
        self.pool.release(self, [self.here.pop(lane)])

    def summary(self, span):
        r = super().summary(span)
        r['util'] = self.ab / (self.c * span + self.ahelp)    # busy lane time / open lane time
        r.update(max_lanes=self.max_lanes, help=self.ahelp / span, helped=self.helped)
        return r


class Pool:
    """A shared resource: `count` identical units (graders, medics) that stations borrow."""
    def __init__(self, key, name, count, walk=None):
        self.key, self.name, self.c = key, name, count
        self.idx = sim.npools; sim.npools += 1   # position in the event log
        self.walk = walk                          # optional: walk(rng) = minutes between the pool and a station
        self.rng = random.Random(sim.base + 7907 * (self.idx + 1) + 3)
        self.res = simpy.PriorityResource(env, capacity=count)   # priority 0 = break, 1 = soldier
        self.nbusy = self.nbrk = self.nwait = 0
        self.abusy = self.abrk = self.aw = 0.0
        self.last, self.waits, self.seizes = 0.0, [], 0

    def acc(self):
        t0 = max(self.last, sim.W)
        if env.now > t0:
            dt = env.now - t0
            self.abusy += self.nbusy * dt; self.abrk += self.nbrk * dt; self.aw += self.nwait * dt
        self.last = env.now

    def seize(self, s, units=1, stay_at=None):
        """Wait until `units` are free, then take them. Use: units = yield from pool.seize(s, 1)

        stay_at: a Station whose graders stay while soldiers wait there. A soldier at that
        station first takes a unit the station is keeping, or one handed over by a soldier
        who just finished, before asking the pool."""
        t0 = env.now
        self.acc(); self.nwait += 1
        st = stay_at
        if st is not None and len(st.kept) >= units:
            reqs, src = [st.kept.pop(0) for _ in range(units)], 1        # a grader already here
        else:
            w = {'k': units, 'ev': env.event(), 'reqs': [], 'dead': False}
            if st is not None:
                st.unit_waiters.append(w)
            env.process(self._fetch(w))
            src, reqs = yield w['ev']
        d = self.walk(self.rng) if (src == 0 and self.walk) else 0.0
        if src == 0:
            self.nbusy += units                                            # came from the pool
        sim.log(env.now, 12, s.id, self.idx, units, src, sim.idx.get(s.at, -1), round(d, 4))
        if d > 0:
            yield env.timeout(d)                                           # the grader walks over
        self.acc(); self.nwait -= 1
        if t0 >= sim.W:
            self.waits.append(env.now - t0); self.seizes += 1
        return reqs

    def _fetch(self, w):
        """Ask the pool for w['k'] units, unless a grader at the station hands one over first."""
        for _ in range(w['k']):
            req = self.res.request(priority=1)
            w['reqs'].append(req)
            yield req
            if w['dead']:
                return
        w['dead'] = True
        w['ev'].succeed((0, w['reqs']))

    def release(self, s, reqs, stay_at=None):
        """Hand the units back to the pool, or keep them at `stay_at` if soldiers are waiting there."""
        st = stay_at
        node = sim.idx.get(s.at, -1)
        if st is not None:
            while st.unit_waiters and st.unit_waiters[0]['dead']:
                st.unit_waiters.pop(0)
            if st.unit_waiters:                                            # hand straight to the next soldier
                w = st.unit_waiters.pop(0)
                w['dead'] = True
                for r in w['reqs']:
                    if r.triggered:
                        self.res.release(r)
                    else:
                        r.cancel()
                sim.log(env.now, 13, s.id, self.idx, len(reqs), 1, node)
                w['ev'].succeed((1, reqs))
                return
            if st.nq > len(st.kept) // max(1, len(reqs)):                  # someone will need it soon
                st.kept.extend(reqs)
                sim.log(env.now, 13, s.id, self.idx, len(reqs), 1, node)
                return
        d = self.walk(self.rng) if self.walk else 0.0
        sim.log(env.now, 13, s.id, self.idx, len(reqs), 0, node, round(d, 4))
        if d > 0:
            env.process(self._walk_back(reqs, d))                          # busy until back in the pool
            return
        self.acc(); self.nbusy -= len(reqs)
        for req in reqs:
            self.res.release(req)

    def _walk_back(self, reqs, d):
        yield env.timeout(d)
        self.acc(); self.nbusy -= len(reqs)
        for req in reqs:
            self.res.release(req)

    def grader_break(self, duration, delay=0):
        """One unit goes on break once it is free."""
        yield env.timeout(delay)
        req = self.res.request(priority=0)
        yield req
        self.acc(); self.nbrk += 1
        sim.log(env.now, 14, -1, self.idx)
        yield env.timeout(duration)
        self.acc(); self.nbrk -= 1
        sim.log(env.now, 15, -1, self.idx)
        self.res.release(req)

    def summary(self, span):
        return {'id': self.key, 'name': self.name, 'c': self.c,
                'util': self.abusy / (self.c * span), 'brk': self.abrk / (self.c * span),
                'Lq': self.aw / span, 'Wq': (sum(self.waits) / len(self.waits)) if self.waits else 0.0,
                'seizes': self.seizes}


def lognormal(rng, mean, sd):
    """Lognormal parameterized by the mean and sd of the variable itself."""
    s2 = math.log(1 + (sd * sd) / (mean * mean))
    return rng.lognormvariate(math.log(mean) - s2 / 2, math.sqrt(s2))


def print_summary(results):
    """Mean and 95% t-interval across replications for each station and the system."""
    T = [0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.160,
         2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052,
         2.048, 2.045, 2.042]
    def ci(xs):
        n, m = len(xs), statistics.fmean(xs)
        hw = (T[n - 1] if n <= 31 else 1.96) * statistics.stdev(xs) / math.sqrt(n) if n > 1 else float('nan')
        return f"{m:9.3f} ± {hw:7.3f}"
    print(f"\n{len(results)} replications, 95% t-intervals\n")
    print(f"{'Station':28s}{'Utilization':>22s}{'Avg queue':>22s}{'Avg wait':>22s}")
    for j, st in enumerate(results[0]['stations']):
        col = lambda k: ci([r['stations'][j][k] for r in results])
        print(f"{st['name'][:27]:28s}{col('util'):>22s}{col('Lq'):>22s}{col('Wq'):>22s}")
    if results[0].get('pools'):
        print(f"\n{'Shared resource':28s}{'Utilization':>22s}{'Avg waiting':>22s}{'Avg wait':>22s}")
        for j, p in enumerate(results[0]['pools']):
            col = lambda k: ci([r['pools'][j][k] for r in results])
            print(f"{p['name'][:27]:28s}{col('util'):>22s}{col('Lq'):>22s}{col('Wq'):>22s}")
    if results[0].get('records'):
        print(f"\n{'Recorded value':28s}{'Mean of rep means':>22s}")
        for k in results[0]['records']:
            print(f"{k[:27]:28s}{ci([r['records'].get(k, {'mean': 0.0})['mean'] for r in results]):>22s}")
    print()
    for k, label in [('tis', 'Avg time in system'), ('makespan', 'Makespan'), ('thru', 'Throughput per hour'), ('wip', 'Avg number in system')]:
        print(f"{label:28s}{ci([r['summary'][k] for r in results]):>22s}")


def run_json(seed, rep, run_length, warmup, log_on):
    return json.dumps(run_replication(seed, rep, run_length, warmup, log_on))
