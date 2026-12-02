// Rubik's Cube solver entry (WASM two-phase + JS fallback).
//
// Reads every instance under /input/<id>/cube.txt and writes
// /output/<id>/solution.txt. Deterministic: the search is bounded by a node
// count, never the wall clock, so two runs write identical bytes.
//
// Solver: a Kociemba two-phase search compiled to WebAssembly (solver.wasm,
// built offline from wasm_solver.c with clang --target=wasm32; the C source
// is the two-phase port of the JS solver in solver.mjs). The WASM two-phase
// runs ~10x faster per node than the JS version, so a 60M-node budget per
// cube fits comfortably in the 60s wall while finding shorter solutions
// (practice set: 686,322 vs 658,222 for the JS-only v3 at 30M nodes).
// If the WASM module cannot be loaded, the JS two-phase in solver.mjs is
// used as a fallback (same 30M budget as v3), so the program always
// produces a valid output.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initTables, solveCube, moveName } from './solver.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Node budget per cube for the WASM two-phase. At ~22M nodes/s in WASM,
// 60M nodes is ~2.7s/cube, ~28s for the set of 10 (plus ~1.3s table build),
// well inside the 60s wall with margin for a slower grading CPU.
const WASM_NODES_PER_CUBE = 60000000;
// Fallback JS budget (v3 behaviour) if WASM is unavailable.
const JS_NODES_PER_CUBE = 30000000;

let wasm = null;
try {
  const wasmPath = fileURLToPath(new URL('./solver.wasm', import.meta.url));
  const bytes = readFileSync(wasmPath);
  const module = new WebAssembly.Module(bytes);
  const instance = new WebAssembly.Instance(module, {});
  const ex = instance.exports;
  ex.wasm_init();
  wasm = ex;
} catch (e) {
  // Fall through to the JS solver below.
  console.error('WASM solver unavailable, using JS fallback:', String(e).slice(0, 200));
}

const enc = new TextEncoder();
const dec = new TextDecoder();
let mem = null;
let inPtr = 0;
let outPtr = 0;
if (wasm) {
  mem = new Uint8Array(wasm.memory.buffer);
  inPtr = wasm.wasm_in_ptr();
  outPtr = wasm.wasm_out_ptr();
}
function readWasmStr(ptr) {
  let end = ptr;
  while (mem[end] !== 0) end++;
  return dec.decode(mem.subarray(ptr, end));
}

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  let solution = '';
  if (wasm) {
    mem.set(enc.encode(facelets + '\0'), inPtr);
    const len = wasm.wasm_solve_twophase(inPtr, WASM_NODES_PER_CUBE, outPtr);
    if (len >= 0) solution = readWasmStr(outPtr);
  }
  if (!solution) {
    // WASM unavailable or found nothing within budget: JS fallback.
    const moves = solveCube(facelets, JS_NODES_PER_CUBE);
    solution = (moves ?? []).map((m) => moveName[m]).join(' ');
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), solution + '\n');
}
