import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function solveLine(n, clues, state) {
  const k = clues.length;

  // Prefix sums
  const fillBad = new Int32Array(n + 1);
  const emptyBad = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) {
    fillBad[i + 1] = fillBad[i] + (state[i] === 2 ? 1 : 0);
    emptyBad[i + 1] = emptyBad[i] + (state[i] === 1 ? 1 : 0);
  }

  // G[i][j]: first j clues placed in [0,i), all known-filled cells in [0,i) covered
  const G = [];
  for (let i = 0; i <= n; i++) {
    G.push(new Array(k + 1).fill(false));
  }
  G[0][0] = true;
  for (let i = 1; i <= n; i++) {
    for (let j = 0; j <= k; j++) {
      let v = G[i - 1][j] && state[i - 1] !== 1;
      if (!v && j > 0) {
        const s = i - clues[j - 1];
        if (s >= 0 && fillBad[i] - fillBad[s] === 0) {
          if (s === 0) {
            if (j === 1) v = true; // first clue starts at cell 0
          } else if (G[s - 1][j - 1] && state[s - 1] !== 1) {
            v = true; // previous clues end by s-2, cell s-1 is the gap
          }
        }
      }
      G[i][j] = v;
    }
  }

  // H[i][j]: clues j..k-1 placed in [i,n), all known-filled cells in [i,n) covered
  const H = [];
  for (let i = 0; i <= n + 1; i++) {
    H.push(new Array(k + 1).fill(false));
  }
  H[n][k] = true;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = k; j >= 0; j--) {
      let v = H[i + 1][j] && state[i] !== 1;
      if (!v && j < k) {
        const e = i + clues[j];
        if (e <= n && fillBad[e] - fillBad[i] === 0) {
          if (e === n) {
            if (j === k - 1) v = true; // only the last clue may end at n
          } else if (state[e] !== 1 && H[e + 1][j + 1]) {
            v = true;
          }
        }
      }
      H[i][j] = v;
    }
  }

  if (!G[n][k]) {
    return { ok: false, forced: [] };
  }

  const forced = [];
  for (let p = 0; p < n; p++) {
    if (state[p] !== 0) continue;

    let canEmpty = false;
    if (state[p] !== 1) {
      for (let j = 0; j <= k; j++) {
        if (G[p][j] && H[p + 1][j]) {
          canEmpty = true;
          break;
        }
      }
    }

    let canFill = false;
    for (let j = 0; j < k && !canFill; j++) {
      const L = clues[j];
      const sMin = Math.max(0, p - L + 1);
      for (let s = sMin; s <= p; s++) {
        const e = s + L;
        if (e > n) continue;
        if (s === 0) {
          if (j !== 0) continue;
        } else {
          if (!G[s - 1][j]) continue; // previous clues end by s-2
          if (state[s - 1] === 1) continue; // cell s-1 is the gap
        }
        if (fillBad[e] - fillBad[s] !== 0) continue;
        if (e === n) {
          if (j === k - 1) { canFill = true; break; }
          continue;
        }
        if (state[e] !== 1 && H[e + 1][j + 1]) {
          canFill = true;
          break;
        }
      }
    }

    if (!canEmpty && !canFill) {
      return { ok: false, forced: [] };
    }
    if (canFill && !canEmpty) {
      forced.push([p, 1]);
    } else if (canEmpty && !canFill) {
      forced.push([p, 2]);
    }
  }

  return { ok: true, forced };
}

function propagate(
  grid: Int8Array[],
  rowClues: number[][],
  colClues: number[][],
  seedRows: number[] | null = null,
  seedCols: number[] | null = null,
): boolean {
  const H = rowClues.length;
  const W = colClues.length;

  // Only the seeded lines start dirty (null = all lines, for the first call
  // on a fresh grid). In search, the child grid is a clone of an already
  // propagated parent, so only the branched cell's row and column changed.
  const rowDirty: boolean[] = new Array(H).fill(false);
  const colDirty: boolean[] = new Array(W).fill(false);
  const rowStack: number[] = [];
  const colStack: number[] = [];
  const startRows = seedRows ?? Array.from({ length: H }, (_, i) => i);
  const startCols = seedCols ?? Array.from({ length: W }, (_, i) => i);
  for (const r of startRows) {
    if (!rowDirty[r]) {
      rowDirty[r] = true;
      rowStack.push(r);
    }
  }
  for (const c of startCols) {
    if (!colDirty[c]) {
      colDirty[c] = true;
      colStack.push(c);
    }
  }

  while (rowStack.length > 0 || colStack.length > 0) {
    if (rowStack.length > 0) {
      const r = rowStack.pop()!;
      rowDirty[r] = false;
      const rowState = Int8Array.from(grid[r]);
      const res = solveLine(W, rowClues[r], rowState);
      if (!res.ok) return false;
      for (const [p, value] of res.forced) {
        if (grid[r][p] === 0) {
          grid[r][p] = value;
          if (!colDirty[p]) {
            colDirty[p] = true;
            colStack.push(p);
          }
        } else if (grid[r][p] !== value) {
          return false;
        }
      }
    } else {
      const c = colStack.pop()!;
      colDirty[c] = false;
      const colState = new Int8Array(H);
      for (let r = 0; r < H; r++) colState[r] = grid[r][c];
      const res = solveLine(H, colClues[c], colState);
      if (!res.ok) return false;
      for (const [p, value] of res.forced) {
        if (grid[p][c] === 0) {
          grid[p][c] = value;
          if (!rowDirty[p]) {
            rowDirty[p] = true;
            rowStack.push(p);
          }
        } else if (grid[p][c] !== value) {
          return false;
        }
      }
    }
  }
  return true;
}

function isSolved(grid: Int8Array[]): boolean {
  for (const row of grid) {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === 0) return false;
    }
  }
  return true;
}

function cloneGrid(grid: Int8Array[]): Int8Array[] {
  return grid.map((row) => Int8Array.from(row));
}

function countUnknown(grid: Int8Array[]): number {
  let n = 0;
  for (const row of grid) {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === 0) n++;
    }
  }
  return n;
}

function solveOne(
  W: number,
  H: number,
  rowClues: number[][],
  colClues: number[][],
  nodeBudget: number,
): { grid: Int8Array[]; stepsUsed: number } {
  const grid: Int8Array[] = [];
  for (let r = 0; r < H; r++) grid.push(new Int8Array(W));

  if (!propagate(grid, rowClues, colClues)) return { grid, stepsUsed: 0 };
  if (isSolved(grid)) return { grid, stepsUsed: 0 };

  let stepsLeft = nodeBudget;
  let bestGrid: Int8Array[] = cloneGrid(grid);
  let bestUnknown = countUnknown(grid);

  // seed is null for the first call (grid already propagated to a fixed
  // point); otherwise it is the branched cell, whose row and column are the
  // only lines that changed versus the parent.
  const search = (g: Int8Array[], seed: { row: number; col: number } | null): boolean => {
    if (stepsLeft <= 0) return false;
    stepsLeft--;
    if (seed !== null) {
      if (!propagate(g, rowClues, colClues, [seed.row], [seed.col])) return false;
    }

    const u = countUnknown(g);
    if (u < bestUnknown) {
      bestUnknown = u;
      bestGrid = cloneGrid(g);
    }
    if (isSolved(g)) return true;

    // Pick the line with the fewest unknown cells (rows before columns, lowest index first).
    let bestCount = Infinity;
    let bestIsRow = true;
    let bestIdx = -1;
    for (let r = 0; r < H; r++) {
      let cnt = 0;
      for (let c = 0; c < W; c++) if (g[r][c] === 0) cnt++;
      if (cnt > 0 && cnt < bestCount) {
        bestCount = cnt;
        bestIsRow = true;
        bestIdx = r;
      }
    }
    for (let c = 0; c < W; c++) {
      let cnt = 0;
      for (let r = 0; r < H; r++) if (g[r][c] === 0) cnt++;
      if (cnt > 0 && cnt < bestCount) {
        bestCount = cnt;
        bestIsRow = false;
        bestIdx = c;
      }
    }
    if (bestIdx < 0) return false;

    // Branch on the first unknown cell of that line.
    let pr = -1;
    let pc = -1;
    if (bestIsRow) {
      pr = bestIdx;
      for (let c = 0; c < W; c++) {
        if (g[pr][c] === 0) { pc = c; break; }
      }
    } else {
      pc = bestIdx;
      for (let r = 0; r < H; r++) {
        if (g[r][pc] === 0) { pr = r; break; }
      }
    }

    for (const v of [1, 2]) {
      const child = cloneGrid(g);
      child[pr][pc] = v;
      if (search(child, { row: pr, col: pc })) {
        for (let r = 0; r < H; r++) g[r].set(child[r]);
        return true;
      }
    }
    return false;
  };

  const ok = search(grid, null);
  return { grid: ok ? grid : bestGrid, stepsUsed: nodeBudget - stepsLeft };
}

function main(): void {
  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const ids = readdirSync(I).sort();

  // Parse all puzzles first.
  const puzzles = ids.map((id) => {
    const lines = readFileSync(join(I, id, 'puzzle.txt'), 'utf8').split('\n');
    const [W, H] = lines[0].split(' ').map(Number);
    const rowClues: number[][] = [];
    for (let r = 0; r < H; r++) {
      const t = lines[1 + r].trim();
      rowClues.push(t === '0' ? [] : t.split(/\s+/).map(Number));
    }
    const colClues: number[][] = [];
    for (let c = 0; c < W; c++) {
      const t = lines[1 + H + c].trim();
      colClues.push(t === '0' ? [] : t.split(/\s+/).map(Number));
    }
    return { id, W, H, rowClues, colClues };
  });

  // Solve in ascending size order (smallest W*H first) so the small puzzles
  // finish even if a big one eats its budget.
  const totalCells = puzzles.reduce((a, p) => a + p.W * p.H, 0);
  const order = puzzles
    .map((p, i) => i)
    .sort((a, b) => puzzles[a].W * puzzles[a].H - puzzles[b].W * puzzles[b].H);

  const debug = process.env.MAKEFUN_DEBUG === '1';
  const results = new Map<string, string[]>();
  for (const idx of order) {
    const p = puzzles[idx];
    const budget = Math.max(500, Math.floor((3000 * (p.W * p.H)) / totalCells));
    let rows: string[];
    const t0 = Date.now();
    try {
      const { grid, stepsUsed } = solveOne(p.W, p.H, p.rowClues, p.colClues, budget);
      rows = grid.map((row) => Array.from(row, (v) => (v === 1 ? '#' : '.')).join(''));
      if (debug) {
        const unk = grid.reduce((a, row) => a + Array.from(row, (v) => (v === 0 ? 1 : 0)).reduce((x, y) => x + y, 0), 0);
        console.error(`[debug] ${p.id} ${p.W}x${p.H} budget=${budget} steps=${stepsUsed} ms=${Date.now() - t0} solved=${unk === 0} unknowns=${unk}`);
      }
    } catch (e) {
      rows = Array.from({ length: p.H }, () => '.'.repeat(p.W));
      if (debug) console.error(`[debug] ${p.id} ERROR ${e}`);
    }
    results.set(p.id, rows);
  }

  for (const p of puzzles) {
    const rows = results.get(p.id)!;
    mkdirSync(join(O, p.id), { recursive: true });
    writeFileSync(join(O, p.id, 'solution.txt'), rows.join('\n') + '\n');
  }
}

main();
