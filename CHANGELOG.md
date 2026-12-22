# Changelog

## 2.2.0 (2026-12-22)
Backward compatible with 2.1.0: existing models load and reproduce their results exactly.
- A station can use its own lanes and a shared resource together. "Staffed by" has a new choice, "Own lanes + Graders" (or any resource): when enough soldiers are waiting, the station calls units from the pool, and each one opens an extra lane up to a maximum number of lanes.
- Helpers go back when no one is waiting, or after each soldier. A call the pool has not answered is withdrawn if the line gets shorter.
- Helper lanes show as dashed cells that fill when a helper opens them. Results and CSVs add average helper lanes and soldiers served by helpers; utilization is busy time over open lane time.

## 2.1.0 (2026-12-21)
Backward compatible with 2.0.0: v2 models load and reproduce 2.0.0 results exactly.
- Shared resources: a Resource block on the canvas (for example Graders) with optional breaks. Idle units sit as gold cells in the pool icon; a unit in use travels with its soldier as a gold diamond and its cell empties until it returns. Dashed links show which stations a pool staffs. Units animate flying between the pool and stations.
- Optional walk time per resource (off by default): soldiers wait while a grader walks over; the grader is unavailable while walking back.
- Release rule per station: graders go back to the pool after each soldier, stay while anyone is waiting at the station (dedicated-while-busy), or stay with the soldier until a downstream block. A station picks "Staffed by", units needed, and "Keep them until" a downstream block. Results show utilization, wait for a unit and use counts with CIs; the animation legend shows units busy.
- Custom block: a fifth block type with a Python `step(s)` written by the cadet. Helpers `next_block`, `go`, `leave`, `record`, `s.attr`, per-block `rng`. Live syntax check; runtime errors name the block, line, soldier and time and select the block.
- Engine runs in a Web Worker. Run becomes Stop while running; a replication over 60 s is stopped; the page never freezes.
- Copy and paste blocks (Ctrl/Cmd+C, V), including their code, across models.
- AFT template: 6 Graders shared by HRP and Plank; Scorecard Custom block records time on site and GO/NO-GO.
- Version shown in the File menu and saved in model files.

## 2.0.0 (2026-12-21)
- Generated SimPy code is what runs; per-block code view; Export .py reproduces browser results exactly.
- Minimalist light theme in West Point black, gray and gold.
- Batch processing (quorum, max, timeout), grader breaks, queue limits with balking, fail and retest loops.
- Replications with 95% CIs, warm-up, CSV export, M/M/c validation against Erlang C.
- AFT test-site template.
