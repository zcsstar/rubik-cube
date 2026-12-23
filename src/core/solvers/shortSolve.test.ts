import { describe, expect, it } from 'vitest';
import { Cube3x3 } from '../cube/Cube3x3';
import { parseMoves } from '../cube/moves';
import { shortSolve, SHORT_SOLUTION } from './shortSolve';

const TURNS = [...'URFDLB'].flatMap((f) => [f, f + '2', f + "'"]);

function scramble(length: number): string {
  const out: string[] = [];
  while (out.length < length) {
    const move = TURNS[Math.floor(Math.random() * TURNS.length)]!;
    if (move[0] !== out.at(-1)?.[0]) out.push(move);
  }
  return out.join(' ');
}

describe('shortSolve', () => {
  it('undoes a single turn with a single turn', () => {
    for (const move of TURNS) {
      const cube = Cube3x3.solved().applyAll(parseMoves(move));
      const solution = parseMoves(shortSolve(cube.toFaceletString())!);
      expect(solution).toHaveLength(1);
      expect(cube.applyAll(solution).isSolved()).toBe(true);
    }
  });

  it('never takes more turns than the scramble did', () => {
    for (let length = 2; length <= SHORT_SOLUTION; length++) {
      for (let i = 0; i < 12; i++) {
        const moves = scramble(length);
        const cube = Cube3x3.solved().applyAll(parseMoves(moves));
        const solution = shortSolve(cube.toFaceletString());
        expect(solution, moves).not.toBeNull();
        expect(parseMoves(solution!).length, moves).toBeLessThanOrEqual(length);
        expect(cube.applyAll(parseMoves(solution!)).isSolved(), moves).toBe(true);
      }
    }
  });

  it('finds the shortest of several ways', () => {
    // Seven turns that come down to three: R2 U2 F.
    const cube = Cube3x3.solved().applyAll(parseMoves("R L R L' U U F"));
    expect(parseMoves(shortSolve(cube.toFaceletString())!)).toHaveLength(3);
  });

  it('passes on cubes that are further away, or not held upright', () => {
    const far = Cube3x3.solved().applyAll(parseMoves("R U F' L2 D B' R2 U' F D2 L B R' U2"));
    expect(shortSolve(far.toFaceletString())).toBeNull();
    const held = Cube3x3.solved().applyAll(parseMoves('R x'));
    expect(shortSolve(held.toFaceletString())).toBeNull();
  });
});
