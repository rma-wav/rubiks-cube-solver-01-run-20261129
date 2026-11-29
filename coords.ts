// coords.ts — Kociemba coordinates.
//
// A coordinate compresses part of the cube into one integer so the search
// can walk the cube by table lookup instead of by cubies:
//
//   twist    corner orientations, base 3 over the first 7 corners (2,187)
//   flip     edge orientations, base 2 over the first 11 edges (2,048)
//   perm     a chosen set of cubies among a chosen set of slots, as one
//            integer: a combination part (which slots hold them) times a
//            factorial part (in which order), the Lehmer code.
//
// The permutation coordinates used here:
//   slicePos  the 4 slice edges FR FL BL BR among the 12 edge slots (11,880)
//   corner6   corners URF..DLF among the 8 corner slots (20,160)
//   edge6     edges UR..DF among the 8 U/D edge slots (20,160, phase 2 only)
//   edge3a    edges UR UF UL among the 12 edge slots (1,320)
//   edge3b    edges UB DR DF among the 12 edge slots (1,320)

export function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = 0; i < k; i++) s = (s * (n - i)) / (i + 1);
  return Math.round(s);
}

export function fact(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/** Lehmer rank of arr (a permutation of 0..k-1). */
function lehmerRank(arr: number[]): number {
  let r = 0;
  const k = arr.length;
  for (let i = 0; i < k; i++) {
    let smaller = 0;
    for (let j = i + 1; j < k; j++) if (arr[j] < arr[i]) smaller++;
    r += smaller * fact(k - 1 - i);
  }
  return r;
}

/** The permutation of 0..k-1 whose Lehmer rank is r. */
function lehmerUnrank(r: number, k: number): number[] {
  const pool = Array.from({ length: k }, (_, i) => i);
  const out = new Array(k);
  for (let i = 0; i < k; i++) {
    const f = fact(k - 1 - i);
    const q = Math.floor(r / f);
    r -= q * f;
    out[i] = pool.splice(q, 1)[0];
  }
  return out;
}

/**
 * Index of the tracked cubies (values lo..hi) in perm (length nPos).
 * Combination part first (colex over slot sets), then the Lehmer rank of
 * the tracked values in slot order. With fromEnd, the combination part is
 * colex over the reversed slot numbers, so the tracked set sitting in the
 * last slots ranks 0 — that is the slice coordinate's convention.
 */
export function permGet(perm: number[], lo: number, hi: number, fromEnd = false): number {
  const k = hi - lo + 1;
  const n = perm.length;
  const seq = new Array(k);
  let a = 0;
  let placed = 0;
  if (!fromEnd) {
    for (let j = 0; j < n; j++) {
      const v = perm[j];
      if (v >= lo && v <= hi) {
        a += binom(j, placed + 1);
        seq[placed] = v - lo;
        placed++;
      }
    }
  } else {
    for (let j = n - 1; j >= 0; j--) {
      const v = perm[j];
      if (v >= lo && v <= hi) {
        a += binom(n - 1 - j, placed + 1);
        seq[k - 1 - placed] = v - lo;
        placed++;
      }
    }
  }
  return a * fact(k) + lehmerRank(seq);
}

/**
 * Write the tracked cubies (values lo..hi) into perm (length nPos) so that
 * permGet returns index. Every other slot is set to -1, the "no cubie
 * here" marker: the coordinate only ever reads the tracked cubies, and a
 * move table built from such a cube is correct because a turn moves the
 * tracked cubies independently of what sits elsewhere.
 */
export function permSet(perm: number[], lo: number, hi: number, index: number, fromEnd = false): void {
  const k = hi - lo + 1;
  const n = perm.length;
  const fk = fact(k);
  let a = Math.floor(index / fk);
  const b = index % fk;
  const order = lehmerUnrank(b, k);
  // Unrank the combination (standard colex, greedy from the top slot):
  // the largest chosen slot contributes C(j, still to place).
  const chosen = new Array(n).fill(false);
  let toPlace = k;
  for (let j = n - 1; j >= 0 && toPlace > 0; j--) {
    const c = binom(j, toPlace);
    if (a >= c) {
      chosen[j] = true;
      a -= c;
      toPlace--;
    }
  }
  if (fromEnd) {
    // The greedy run above ranked the reversed slot set; mirror it back.
    const rev = chosen.slice();
    for (let j = 0; j < n; j++) chosen[j] = rev[n - 1 - j];
  }
  for (let j = 0; j < n; j++) perm[j] = -1;
  let oi = 0;
  for (let j = 0; j < n; j++) {
    if (chosen[j]) perm[j] = lo + order[oi++];
  }
}

/** Corner twist coordinate (0..2186) from co[8]. */
export function twistGet(co: number[]): number {
  let v = 0;
  for (let i = 0; i < 7; i++) v = 3 * v + co[i];
  return v;
}

/** Write a twist coordinate into co[8] (co[7] follows from the sum rule). */
export function twistSet(co: number[], twist: number): void {
  let parity = 0;
  for (let i = 6; i >= 0; i--) {
    const o = twist % 3;
    twist = Math.floor(twist / 3);
    co[i] = o;
    parity += o;
  }
  co[7] = (3 - (parity % 3)) % 3;
}

/** Edge flip coordinate (0..2047) from eo[12]. */
export function flipGet(eo: number[]): number {
  let v = 0;
  for (let i = 0; i < 11; i++) v = 2 * v + eo[i];
  return v;
}

/** Write a flip coordinate into eo[12] (eo[11] follows from the sum rule). */
export function flipSet(eo: number[], flip: number): void {
  let parity = 0;
  for (let i = 10; i >= 0; i--) {
    const o = flip % 2;
    flip = Math.floor(flip / 2);
    eo[i] = o;
    parity += o;
  }
  eo[11] = parity % 2;
}

/** Corner permutation parity (0 even, 1 odd). */
export function cornerParity(cp: number[]): number {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cp[j] > cp[i]) s++;
  return s % 2;
}
