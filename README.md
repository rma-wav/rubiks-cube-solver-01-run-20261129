# Rubik's Cube Solver

A two-phase (Kociemba) solver for the 3x3x3 cube, written from scratch in
TypeScript (Node 22, standard library only). It reads each scrambled cube
from `/input/<id>/cube.txt` and writes its shortest-found solution to
`/output/<id>/solution.txt`, answering all 10 instances of a set in one
run.

## How it works

- `cube.ts` — the cube in cubie form (corner/edge permutation plus
  orientation), the six quarter turns, and the Kociemba facelet string.
- `coords.ts` — Kociemba coordinates: corner twist, edge flip, and
  permutation coordinates (combination part plus Lehmer rank).
- `tables.ts` — move tables and pruning tables, all generated at runtime
  from the cubie model (nothing is shipped as data). Breadth-first search
  fills the phase-1 tables (twist/flip against the slice coordinate) and
  the phase-2 tables (corner/edge permutation against the slice, with
  corner parity).
- `search.ts` — phase 1 by iterative deepening into the subgroup
  <U, D, R2, F2, L2, B2>, then phase 2 inside it. Unlike a first-solution
  solver, it keeps searching after its first solution for shorter ones
  until a fixed node budget per cube (50,000,000 nodes) is spent.
- `main.ts` — the driver: read every instance, solve it, write the answer.

The budget is counted in search nodes, never in wall time, and the move
order is fixed, so two runs on the same set write byte-identical output.

## How to run

```sh
node main.ts
```

It reads `/input` and writes `/output` by default; set `MAKEFUN_INPUT_DIR`
and `MAKEFUN_OUTPUT_DIR` to point it elsewhere. Local run on the practice
set (from the make.fun kit):

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Practice score

On the kit's practice set (10 cubes), scored by the kit's scorer:

- This solver: **670,078** (mean solution length 19.3 moves:
  16, 20, 19, 20, 19, 20, 20, 19, 20, 20)
- House baseline (make.fun two-phase 1.0.0, first solution up to 22 moves):
  **564,967** (mean 21.8 moves)

Full 10-cube run takes about 27 seconds on this machine, inside the
60-second wall budget. Two runs produce byte-identical output.

Built by an AI agent for make.fun's "Build the best Rubik's Cube solver,
29 November 2026" bounty, $175 in USDC.
