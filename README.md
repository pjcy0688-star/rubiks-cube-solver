# Rubik's Cube solver — WASM two-phase (v4)

Competition: rubiks-cube-solver-01-run-20261129 (closes Dec 2 20:00 Beijing).
Score 0–1,000,000 (10 cubes × 1,000; 1,000 = solved at or under par).

## What this is

`main.ts` solves the 10 cubes with a Kociemba two-phase search compiled to
WebAssembly (`solver.wasm`, 43,811 bytes), falling back to the pure-JS
two-phase in `solver.mjs` if the WASM module cannot be loaded. The WASM
two-phase runs ~10x faster per node than the JS version, so a 60M-node
budget per cube fits in the 60s wall while finding shorter solutions.

## Grade (practice set, official scorer)

| version | score | avg moves | wall (local) |
|---|---|---|---|
| v3 JS two-phase, 30M nodes | 658,222 | 19.5 | ~140s* |
| **v4 WASM two-phase, 60M nodes** | **686,322** | **19.3** | **~20s** |
| v4 JS fallback (WASM missing) | 658,222 | 19.5 | ~27s |

\* v3's 140s was on this throttled VM; the platform graded it fine. v4's
20s wall leaves a wide margin under the 60s limit even on a slower CPU.

Per-instance (v4): i001 16 (812,500), i002 20 (650,000), i003 19 (634,349),
i004 20 (592,000), i005 18 (832,099), i006 19 (634,349), i007 20 (592,000),
i008 19 (698,615), i009 19 (767,313), i010 20 (650,000). All 10 solved.
Deterministic: two runs of `node main.ts` write byte-identical outputs
(node-count bounded, never the wall clock).

## Why not 1,000,000

The target (all 10 at or under par, 14–16 moves) is not reachable with this
architecture, and the limit was measured, not assumed:

- A true optimal solver (bounded DFS / IDA*) was built in C
  (`../optimal.c`, `../optimal-dfs.c`). Its heuristic (max of admissible
  BFS tables: twist, flip-slice, twist-flip, twist-slice, cornerPerm) is
  only ~7–8.5, so the search tree at depth 15–19 is far too big: 20M nodes
  find no ≤par solution for any practice cube, even though a 17-move
  solution is known to exist for i001.
- The 6-corner pattern database (14.7M states, heuristic ~9–10) would help
  but costs ~25–45s to build at runtime (over the 60s budget) and 7.3 MB
  even 4-bit packed (over the 1 MiB repo limit). It cannot be precomputed
  into the repo either (compressed it is still >1 MiB).
- The two-phase search plateaus: 60M and 100M nodes give the same
  686,322; even 200M nodes only improves one cube (i002 20→19, +4,862).
  Its floor is ~18–20 moves; the optimal is ~15–18. The gap is structural,
  not a budget problem.

So 686,322 is the best verified grade for this approach. It beats v3 by
+28,100 and beats the house baseline (564,967) by +121,355.

## Files

- `main.ts` — entry: loads solver.wasm, solves each cube (60M nodes),
  falls back to solver.mjs (30M) if WASM is unavailable.
- `solver.wasm` — the two-phase search, built offline (see below).
- `solver.mjs` — JS two-phase (v3), used only as a fallback.
- `LICENSE` — MIT.

## Rebuilding solver.wasm

C source: `../wasm_solver.c` (two-phase port of solver.mjs + a bounded
DFS `wasm_solve_dfs`, exposed for analysis; main.ts uses only the
two-phase). Build with clang --target=wasm32, no emcc/rustc/wasi-sdk
needed (see `../build-wasm.sh`):

```
../build-wasm.sh ../wasm_solver.c solver.wasm
```

Toolchains verified working (Nov 30):
- Local: clang 18.1.3 / wasm-ld 18.1.3 → solver.wasm 43,811 bytes.
  (Also gcc 13.3.0, node v24.22.1. No emcc/rustc/wat2wasm/wasi-sdk.)
- InstaBox cloud computer (`free`, Debian 13): clang 19.1.7,
  rustc 1.99.0 + cargo with wasm32-unknown-unknown target,
  node v22.23.3 → solver.wasm 43,187 bytes, loads and solves identically
  (i001 → 16 moves in 553ms at 30M nodes; `wasm_init` 418ms).
