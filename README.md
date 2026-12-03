# Nonogram solver — make.fun bounty nonogram-solver-01-run-20261202

A deterministic nonogram solver in a single TypeScript file (`main.ts`, Node 22, no dependencies).

## How it works

1. **Exact line solver** (`solveLine`): for each row/column, a forward/backward
   dynamic program over the clue blocks computes, for every unknown cell,
   whether it can be filled and whether it can be empty in some placement
   consistent with the clues and the cells already fixed. Cells forced to one
   value in all placements are fixed; a line with no consistent placement is a
   contradiction. No placement enumeration.
2. **Propagation** (`propagate`): a dirty-line queue runs the line solver over
   rows and columns to a fixed point, marking crossing lines dirty whenever a
   cell is fixed.
3. **Search** (`solveOne`): if propagation stalls with unknowns left, depth-first
   search branches on the first unknown cell of the most-constrained line
   (fewest unknowns), trying filled first. A fixed per-puzzle node budget
   (never the clock) bounds the search; the best partial grid found is kept
   and emitted if the budget runs out. Puzzles are solved smallest-first.

## Determinism

Fixed node budgets, no clock reads, no randomness. Two runs on the same
inputs produce byte-identical outputs.

## Running locally

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Reads `$MAKEFUN_INPUT_DIR/<id>/puzzle.txt` for each instance and writes
`$MAKEFUN_OUTPUT_DIR/<id>/solution.txt` (H lines of `#`/`.`, one per row).
Every instance gets a file, even if unsolved (unknown cells as `.`).

## License

MIT — see `LICENSE`.
