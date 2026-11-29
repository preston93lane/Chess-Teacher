/**
 * Endgame Rush: basic mates against the engine, one after another, getting
 * harder. Each position has a par — the number of moves to mate with perfect
 * play, from the endgame tablebase. Mate in par or fewer for a bonus;
 * stalemate, losing a piece, letting a pawn queen or dawdling cost a life.
 */
import { Chess, type Color } from './chess/core';
import raw from '../data/endgameRush.json';

export type RushMat = 'KQK' | 'KRK' | 'KBBK' | 'KBNK' | 'KQKP' | 'KRKP';
export interface RushPos {
  fen: string;
  par: number;
  mat: RushMat;
}

export const RUSH_POSITIONS = raw as RushPos[];

export const MAT_LABEL: Record<RushMat, string> = {
  KQK: 'Queen mate',
  KRK: 'Rook mate',
  KBBK: 'Two bishops',
  KBNK: 'Bishop & knight',
  KQKP: 'Queen vs pawn',
  KRKP: 'Rook vs pawn',
};

const MAT_LEVEL: Record<RushMat, number> = { KQK: 0, KRK: 1, KQKP: 2, KBBK: 2.5, KRKP: 3, KBNK: 4 };

export const difficulty = (p: RushPos) => p.par * 0.7 + MAT_LEVEL[p.mat] * 1.6;

/** The next position: difficulty climbs with each one. */
export function pickRush(index: number, seen: Set<string>, rnd = Math.random): RushPos | undefined {
  const target = 1.2 + index * 0.55;
  const pool = RUSH_POSITIONS.filter((p) => !seen.has(p.fen));
  if (!pool.length) return undefined;
  for (const spread of [0.8, 1.6, 3, 99]) {
    const near = pool.filter((p) => Math.abs(difficulty(p) - target) <= spread);
    if (near.length) return near[Math.floor(rnd() * near.length)];
  }
  return pool[0];
}

/** Same position with colours swapped (board mirrored top to bottom). */
export function flipColors(fen: string): string {
  const [board, side] = fen.split(' ');
  const rows = board
    .split('/')
    .reverse()
    .map((r) => [...r].map((ch) => (/[a-z]/.test(ch) ? ch.toUpperCase() : /[A-Z]/.test(ch) ? ch.toLowerCase() : ch)).join(''));
  return `${rows.join('/')} ${side === 'w' ? 'b' : 'w'} - - 0 1`;
}

/** Points for a solved position: 100, plus a bonus for mating in par or close to it. */
export function rushPoints(moves: number, par: number): { points: number; bonus: number; label: string } {
  const over = moves - par;
  const bonus = over <= 0 ? 100 : over === 1 ? 50 : over === 2 ? 25 : 0;
  const label = over < 0 ? 'Under par!' : over === 0 ? 'Par!' : over <= 2 ? `${over} over par` : 'Mated';
  return { points: 100 + bonus, bonus, label };
}

/** Allowed moves before a life is lost for being too slow. */
export const moveCap = (par: number) => par * 2 + 8;

export type LifeLoss = 'stalemate' | 'lost-piece' | 'promoted' | 'too-slow' | 'draw';

export const LOSS_TEXT: Record<LifeLoss, string> = {
  stalemate: 'Stalemate — the king had no legal move and wasn’t in check.',
  'lost-piece': 'A piece was lost — there’s no mate without it.',
  promoted: 'The pawn queened.',
  'too-slow': 'Too many moves — find a faster route next time.',
  draw: 'The position became a draw.',
};

/** Check what the defender's move did to you. */
export function judgeDefence(c: Chess, me: Color): LifeLoss | null {
  const last = c.history({ verbose: true }).slice(-1)[0];
  if (!last) return null;
  if (last.captured && last.color !== me) return 'lost-piece';
  if (last.promotion && last.color !== me) return 'promoted';
  if (c.isDraw() || c.isStalemate()) return 'draw';
  return null;
}
