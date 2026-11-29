// Rubik's Cube solver entry: reads every instance under /input/<id>/cube.txt and
// writes /output/<id>/solution.txt. Deterministic: the search is bounded by a
// node count, never the wall clock, so two runs write identical bytes.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { initTables, solveCube, moveName } from './solver.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Node budget per cube. The whole set has 60s; the baseline's first-solution
// search uses far fewer nodes, so a generous budget here buys shorter
// solutions while staying well inside the wall. Deterministic by construction.
const NODES_PER_CUBE = 20000000;

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const moves = solveCube(facelets, NODES_PER_CUBE);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map((m) => moveName[m]).join(' ') + '\n');
}
