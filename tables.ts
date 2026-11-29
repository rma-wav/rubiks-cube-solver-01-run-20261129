// tables.ts — move tables and pruning tables, all built at runtime.
//
// A move table answers "this coordinate, after this move" by lookup, so
// the search never touches cubies. A pruning table answers "at least this
// many moves still needed" for a pair of coordinates, filled by breadth
// first search from the solved state. Both are built fresh on every run
// from the cubie model in cube.ts and the coordinates in coords.ts, so
// the repository ships no table data at all.
//
// Coordinates:
//   twist    2,187   corner orientation
//   flip     2,048   edge orientation
//   sliceE   11,880  slice edges FR FL BL BR among the 12 edge slots
//                    (fromEnd convention: 0 means the slice sits in place)
//   corner6  20,160  corners URF..DLF among the 8 corner slots
//   edge6    20,160  edges UR..DF among the 12 edge slots (phase 2 only;
//                    on subgroup cubes the index stays below 20,160)
//   edge3a   1,320   edges UR UF UL among the 12 edge slots
//   edge3b   1,320   edges UB DR DF among the 12 edge slots
//
// Pruning tables:
//   sliceTwist  twist x slice(495)      phase 1, all 18 moves
//   sliceFlip   flip x slice(495)       phase 1, all 18 moves
//   c6Parity    corner6 x slicePerm(24) x parity(2)   phase 2, 10 moves
//   e6Parity    edge6 x slicePerm(24) x parity(2)     phase 2, 10 moves
// Here slice is the sliceE combination part (0..494) and slicePerm is the
// sliceE index itself (0..23) on subgroup cubes, where the slice edges
// stay in their four slots.

import { Cube } from "./cube.ts";
import { permGet, permSet, twistGet, twistSet, flipGet, flipSet } from "./coords.ts";

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_SLICE_E = 11880;
export const N_SLICE = 495;
export const N_SLICE_PERM = 24;
export const N_CORNER6 = 20160;
export const N_EDGE6 = 20160;
export const N_EDGE3 = 1320;

/** Phase 2 moves: U U2 U' R2 F2 D D2 D' L2 B2 (face*3+power). */
export const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
export const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

/** After a move of face f (6 = none yet), the faces that may follow. */
export const NEXT1: Int8Array[] = Array.from({ length: 7 }, (_, last) => {
  const out: number[] = [];
  for (let face = 0; face < 6; face++) {
    if (last === 6 || (face !== last && face !== last - 3)) {
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
    }
  }
  return Int8Array.from(out);
});
export const NEXT2: Int8Array[] = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))),
);

/** Corner parity change of each of the 18 moves (parity flips on a quarter turn of R, F, L, B). */
export const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

export interface Tables {
  twistMove: Int32Array;
  flipMove: Int32Array;
  sliceEMove: Int32Array;
  corner6Move: Int32Array;
  edge6Move: Int32Array;
  edge3aMove: Int32Array;
  edge3bMove: Int32Array;
  merge: Int32Array;
  sliceTwist: Uint8Array;
  sliceFlip: Uint8Array;
  c6Parity: Uint8Array;
  e6Parity: Uint8Array;
}

/** Build one move table by walking every coordinate value through the cube. */
function buildMoveTable(
  size: number,
  setCoord: (c: Cube, i: number) => void,
  getCoord: (c: Cube) => number,
  apply: (c: Cube, face: number) => void,
  moves: number[],
): Int32Array {
  const table = new Int32Array(size * 18);
  for (let i = 0; i < size; i++) {
    const c = new Cube();
    setCoord(c, i);
    for (let f = 0; f < 6; f++) {
      for (let p = 0; p < 3; p++) {
        apply(c, f);
        const m = f * 3 + p;
        if (moves.includes(m)) table[i * 18 + m] = getCoord(c);
      }
      apply(c, f); // fourth quarter turn restores the coordinate
    }
  }
  return table;
}

/** Breadth-first fill of a pruning table from index 0. */
function buildPruningTable(size: number, moves: number[], next: (i: number, m: number) => number): Uint8Array {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  const queue = new Int32Array(size);
  queue[0] = 0;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const i = queue[head++];
    const d = table[i] + 1;
    for (const m of moves) {
      const j = next(i, m);
      if (table[j] === 255) {
        table[j] = d;
        queue[tail++] = j;
      }
    }
  }
  return table;
}

export function buildTables(): Tables {
  const twistMove = buildMoveTable(
    N_TWIST,
    (c, i) => twistSet(c.co, i),
    (c) => twistGet(c.co),
    (c, f) => c.turnCorners(f),
    Array.from({ length: 18 }, (_, m) => m),
  );
  const flipMove = buildMoveTable(
    N_FLIP,
    (c, i) => flipSet(c.eo, i),
    (c) => flipGet(c.eo),
    (c, f) => c.turnEdges(f),
    Array.from({ length: 18 }, (_, m) => m),
  );
  const sliceEMove = buildMoveTable(
    N_SLICE_E,
    (c, i) => permSet(c.ep, 8, 11, i, true),
    (c) => permGet(c.ep, 8, 11, true),
    (c, f) => c.turnEdges(f),
    Array.from({ length: 18 }, (_, m) => m),
  );
  const corner6Move = buildMoveTable(
    N_CORNER6,
    (c, i) => permSet(c.cp, 0, 5, i),
    (c) => permGet(c.cp, 0, 5),
    (c, f) => c.turnCorners(f),
    Array.from({ length: 18 }, (_, m) => m),
  );
  const edge3aMove = buildMoveTable(
    N_EDGE3,
    (c, i) => permSet(c.ep, 0, 2, i),
    (c) => permGet(c.ep, 0, 2),
    (c, f) => c.turnEdges(f),
    Array.from({ length: 18 }, (_, m) => m),
  );
  const edge3bMove = buildMoveTable(
    N_EDGE3,
    (c, i) => permSet(c.ep, 3, 5, i),
    (c) => permGet(c.ep, 3, 5),
    (c, f) => c.turnEdges(f),
    Array.from({ length: 18 }, (_, m) => m),
  );
  // edge6 move table, phase-2 moves only, built directly: on subgroup
  // cubes edges UR..DF sit in the first eight slots, so the index stays
  // below 20,160 and the table is exact there.
  const edge6Move = buildMoveTable(
    N_EDGE6,
    (c, i) => permSet(c.ep, 0, 5, i),
    (c) => permGet(c.ep, 0, 5),
    (c, f) => c.turnEdges(f),
    MOVES2,
  );

  // Merge edge3a x edge3b into edge6: at the start of phase 2 both
  // three-edge coordinates sit below 336 (their edges are inside the
  // first eight slots), so a 336 x 336 table covers every phase-2 entry.
  const merge = new Int32Array(336 * 336);
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      const a = new Cube();
      const b = new Cube();
      permSet(a.ep, 0, 2, x);
      permSet(b.ep, 3, 5, y);
      let bad = false;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            bad = true;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      merge[x * 336 + y] = bad ? -1 : permGet(b.ep, 0, 5);
    }
  }

  const all18 = Array.from({ length: 18 }, (_, m) => m);
  const sliceTwist = buildPruningTable(N_SLICE * N_TWIST, all18, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return twistMove[twist * 18 + m] * N_SLICE + ((sliceEMove[slice * 24 * 18 + m] / 24) | 0);
  });
  const sliceFlip = buildPruningTable(N_SLICE * N_FLIP, all18, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return flipMove[flip * 18 + m] * N_SLICE + ((sliceEMove[slice * 24 * 18 + m] / 24) | 0);
  });
  const c6Parity = buildPruningTable(N_SLICE_PERM * N_CORNER6 * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE_PERM;
    const c = (i / 2 / N_SLICE_PERM) | 0;
    return (corner6Move[c * 18 + m] * N_SLICE_PERM + sliceEMove[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  const e6Parity = buildPruningTable(N_SLICE_PERM * N_EDGE6 * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE_PERM;
    const c = (i / 2 / N_SLICE_PERM) | 0;
    return (edge6Move[c * 18 + m] * N_SLICE_PERM + sliceEMove[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });

  return {
    twistMove,
    flipMove,
    sliceEMove,
    corner6Move,
    edge6Move,
    edge3aMove,
    edge3bMove,
    merge,
    sliceTwist,
    sliceFlip,
    c6Parity,
    e6Parity,
  };
}
