// main.ts — answer every instance of a set in one run.
//
// Reads /input/<id>/cube.txt for each instance, solves it with the
// two-phase search in search.ts, and writes /output/<id>/solution.txt.
// Node budget per cube is fixed in code (never the clock, never the
// environment), so two runs on the same set write the same bytes.
// Input and output directories come from MAKEFUN_INPUT_DIR /
// MAKEFUN_OUTPUT_DIR when set, else /input and /output.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Cube, moveName } from "./cube.ts";
import { Solver } from "./search.ts";

/** Search nodes spent on each cube before taking the best found so far. */
const NODE_BUDGET = 50000000;

const I = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const O = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const solver = new Solver();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, "cube.txt"), "utf8").trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const { moves } = solver.solve(cube, NODE_BUDGET);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, "solution.txt"), (moves ?? []).map(moveName).join(" ") + "\n");
}
