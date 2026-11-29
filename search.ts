// search.ts — Kociemba two-phase search that keeps looking for shorter
// solutions until its node budget is spent.
//
// Phase 1 walks from the scrambled cube to the subgroup <U, D, R2, F2,
// L2, B2> (corners and edges oriented, slice edges in the middle layer),
// by iterative deepening with the sliceTwist / sliceFlip pruning tables.
// At every phase-1 leaf, phase 2 finishes inside the subgroup with the
// c6Parity / e6Parity tables. Whenever a solution shorter than the best
// so far turns up it replaces it; the search stops when the budget runs
// out, when the best length reaches the root lower bound, or when no
// shorter solution can exist. Everything is counted in nodes, never in
// wall time, so two runs on the same cube take the same path and write
// the same bytes.

import { Cube } from "./cube.ts";
import { permGet, twistGet, flipGet, cornerParity } from "./coords.ts";
import {
  IN_MOVES2,
  NEXT1,
  NEXT2,
  N_SLICE,
  N_SLICE_PERM,
  PARITY_MOVE,
  buildTables,
  type Tables,
} from "./tables.ts";

export interface SolveResult {
  moves: number[] | null;
  nodes: number;
}

export class Solver {
  private t: Tables;

  constructor() {
    this.t = buildTables();
  }

  /** Starting coordinates of a cube, read once per solve. */
  private startCoords(cube: Cube) {
    return {
      flip: flipGet(cube.eo),
      twist: twistGet(cube.co),
      sliceE: permGet(cube.ep, 8, 11, true),
      slice: Math.floor(permGet(cube.ep, 8, 11, true) / 24),
      parity: cornerParity(cube.cp),
      corner6: permGet(cube.cp, 0, 5),
      edge3a: permGet(cube.ep, 0, 2),
      edge3b: permGet(cube.ep, 3, 5),
    };
  }

  solve(cube: Cube, nodeBudget: number, maxLength = 22): SolveResult {
    if (!Number.isFinite(nodeBudget) || nodeBudget <= 0) nodeBudget = 1000000;
    const t = this.t;
    const s = this.startCoords(cube);
    const slice0 = s.slice;

    const dist1 = (flip: number, twist: number, slice: number): number =>
      Math.max(t.sliceFlip[N_SLICE * flip + slice], t.sliceTwist[N_SLICE * twist + slice]);
    const dist2 = (edge6: number, corner6: number, slicePerm: number, parity: number): number =>
      Math.max(
        t.e6Parity[(N_SLICE_PERM * edge6 + slicePerm) * 2 + parity],
        t.c6Parity[(N_SLICE_PERM * corner6 + slicePerm) * 2 + parity],
      );

    const path = new Int8Array(64);
    let best: number[] | null = null;
    let bestLen = maxLength + 1;
    let spent = 0;
    let stop = false;

    // The root lower bound: no solution can be shorter than this.
    const lowerBound = Math.max(dist1(s.flip, s.twist, slice0), 0);

    const phase2 = (depth: number, togo: number, edge6: number, corner6: number, slicePerm: number, parity: number, last: number): boolean => {
      if (++spent > nodeBudget) {
        stop = true;
        return false;
      }
      if (togo === 0) return dist2(edge6, corner6, slicePerm, parity) === 0;
      if (dist2(edge6, corner6, slicePerm, parity) > togo) return false;
      const next = NEXT2[last];
      for (let k = 0; k < next.length; k++) {
        const m = next[k];
        path[depth] = m;
        if (
          phase2(
            depth + 1,
            togo - 1,
            t.edge6Move[edge6 * 18 + m],
            t.corner6Move[corner6 * 18 + m],
            t.sliceEMove[slicePerm * 18 + m],
            PARITY_MOVE[parity][m],
            (m / 3) | 0,
          )
        ) {
          return true;
        }
        if (stop) return false;
      }
      return false;
    };

    const startPhase2 = (d1: number): void => {
      let corner6 = s.corner6;
      let sliceE = s.sliceE;
      let parity = s.parity;
      let edge3a = s.edge3a;
      let edge3b = s.edge3b;
      for (let i = 0; i < d1; i++) {
        const m = path[i];
        corner6 = t.corner6Move[corner6 * 18 + m];
        sliceE = t.sliceEMove[sliceE * 18 + m];
        parity = PARITY_MOVE[parity][m];
        edge3a = t.edge3aMove[edge3a * 18 + m];
        edge3b = t.edge3bMove[edge3b * 18 + m];
      }
      const edge6 = t.merge[edge3a * 336 + edge3b];
      if (edge6 < 0) return;
      const slicePerm = sliceE % N_SLICE_PERM;
      const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
      const d2min = dist2(edge6, corner6, slicePerm, parity);
      for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
        if (phase2(d1, d2, edge6, corner6, slicePerm, parity, last)) {
          best = Array.from(path.subarray(0, d1 + d2));
          bestLen = d1 + d2;
          return;
        }
        if (stop) return;
      }
    };

    const phase1 = (depth: number, togo: number, flip: number, twist: number, slice: number, last: number): void => {
      if (++spent > nodeBudget) {
        stop = true;
        return;
      }
      if (togo === 0) {
        if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
        return;
      }
      if (dist1(flip, twist, slice) > togo) return;
      const next = NEXT1[last];
      for (let k = 0; k < next.length; k++) {
        const m = next[k];
        path[depth] = m;
        phase1(
          depth + 1,
          togo - 1,
          t.flipMove[flip * 18 + m],
          t.twistMove[twist * 18 + m],
          (t.sliceEMove[slice * 24 * 18 + m] / 24) | 0,
          (m / 3) | 0,
        );
        if (stop) return;
      }
    };

    for (let d1 = 0; d1 < bestLen && !stop; d1++) {
      phase1(0, d1, s.flip, s.twist, slice0, 6);
      if (bestLen <= lowerBound) break;
    }
    return { moves: best, nodes: Math.min(spent, nodeBudget) };
  }
}
