/**
 * Growing a repertoire during review. Once you know a line well, Rookie adds
 * to it a little at a time, always with sound moves:
 *  • deeper — the opponent's likeliest strong reply at the end of the line
 *    (the engine's best, sometimes its second or third choice) and your best
 *    answer;
 *  • branch — at one of the opponent's decision points, the engine's second
 *    or third choice that your tree doesn't cover yet, and your best answer.
 * Your moves are always the engine's top choice. Opponent alternatives must
 * be within 1.5 pawns of the best move, so they are real tries, not blunders.
 */
import { Chess, type Color, type Move } from './chess/core';
import { engine, type EngineLine } from './engine/stockfish';
import { describeMove } from './coach/explain';
import { fenAt, key, moveLabel, turnAt, type Tree, type TrainLine } from './repTrainer';
import type { CardState } from './srs/scheduler';

export interface Growth {
  kind: 'deeper' | 'branch';
  /** The full new path from the start. */
  path: string[];
  /** Index in `path` of the first new move. */
  from: number;
  notes: Record<string, string>;
  /** What Rookie says about it. */
  text: string;
}

const NAME: Record<Color, string> = { w: 'White', b: 'Black' };
const RANK = ['top choice', 'second choice', 'third choice'];
/** How far below the best move an opponent alternative may be (centipawns). */
const MAX_DROP = 150;
/** Lines don't grow past this many plies. */
const MAX_PLIES = 30;

function cpFor(l: EngineLine, pov: Color): number {
  const v = l.mate !== undefined ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp ?? 0;
  return pov === 'w' ? v : -v;
}

function sanOf(fen: string, uci: string): Move | null {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
  } catch {
    return null;
  }
}

/** Your move: the engine's best. */
async function bestFor(path: string[]): Promise<Move | null> {
  const fen = fenAt(path);
  if (new Chess(fen).isGameOver()) return null;
  const res = await engine.analyze(fen, { depth: 16, multipv: 1 });
  const uci = res.lines[0]?.pv[0];
  return uci ? sanOf(fen, uci) : null;
}

/** Opponent options: the engine's top three, keeping only real tries. */
async function opponentOptions(path: string[], opp: Color): Promise<{ move: Move; rank: number }[]> {
  const fen = fenAt(path);
  if (new Chess(fen).isGameOver()) return [];
  const res = await engine.analyze(fen, { depth: 15, multipv: 3 });
  const lines = res.lines.filter((l) => l.pv[0]);
  if (!lines.length) return [];
  const top = cpFor(lines[0], opp);
  const out: { move: Move; rank: number }[] = [];
  lines.forEach((l, i) => {
    if (top - cpFor(l, opp) > MAX_DROP) return;
    const m = sanOf(fen, l.pv[0]);
    if (m) out.push({ move: m, rank: i });
  });
  return out;
}

function note(path: string[], m: Move, mine: boolean, rank: number): string {
  const before = fenAt(path);
  let what = '';
  try {
    what = describeMove(before, m)[0] ?? '';
  } catch {
    /* no description */
  }
  return mine ? `Engine’s best answer. ${what}`.trim() : `The engine’s ${RANK[rank] ?? 'choice'} here. ${what}`.trim();
}

/** Is this line known well enough to grow? Every one of your moves reviewed at least twice. */
export function readyToGrow(line: TrainLine, side: Color, stats: Record<string, CardState>): boolean {
  const mine = line.sans.map((_, i) => i).filter((i) => turnAt(i) === side);
  return mine.length > 0 && mine.every((i) => (stats[key(line.sans.slice(0, i + 1))]?.reps ?? 0) >= 2) && line.sans.length < MAX_PLIES;
}

async function deeper(line: string[], side: Color, rnd: () => number): Promise<Growth | null> {
  if (line.length >= MAX_PLIES) return null;
  const opp: Color = side === 'w' ? 'b' : 'w';
  const path = [...line];
  const notes: Record<string, string> = {};
  let oppRank = 0;
  if (turnAt(path.length) !== side) {
    const opts = await opponentOptions(path, opp);
    if (!opts.length) return null;
    // Mostly the best reply, sometimes the engine's second or third choice.
    const r = rnd();
    const pick = (r < 0.65 ? opts[0] : r < 0.88 ? opts[1] : opts[2]) ?? opts[0];
    oppRank = pick.rank;
    notes[key([...path, pick.move.san])] = note(path, pick.move, false, pick.rank);
    path.push(pick.move.san);
  }
  const mine = await bestFor(path);
  if (!mine) return null;
  notes[key([...path, mine.san])] = note(path, mine, true, 0);
  path.push(mine.san);
  const added = path.slice(line.length);
  const text =
    added.length === 2
      ? `Your line grows: after ${moveLabel(line.length, added[0])} (${NAME[opp]}’s ${RANK[oppRank]}), you play ${moveLabel(line.length + 1, added[1])}.`
      : `Your line grows: you continue with ${moveLabel(line.length, added[0])}.`;
  return { kind: 'deeper', path, from: line.length, notes, text };
}

async function branch(tree: Tree, line: string[], side: Color): Promise<Growth | null> {
  const opp: Color = side === 'w' ? 'b' : 'w';
  // The opponent's decision points along the line, fewest prepared replies first, then earliest.
  const nodes = line
    .map((_, i) => i)
    .filter((i) => i >= 2 && turnAt(i) === opp)
    .sort((a, b) => (tree.get(key(line.slice(0, a)))?.children.length ?? 0) - (tree.get(key(line.slice(0, b)))?.children.length ?? 0) || a - b)
    .slice(0, 4);
  for (const i of nodes) {
    const at = line.slice(0, i);
    const covered = new Set(tree.get(key(at))?.children ?? []);
    const opts = (await opponentOptions(at, opp)).filter((o) => !covered.has(o.move.san));
    if (!opts.length) continue;
    const alt = opts[0];
    const p2 = [...at, alt.move.san];
    const mine = await bestFor(p2);
    if (!mine) continue;
    const notes = {
      [key(p2)]: note(at, alt.move, false, alt.rank),
      [key([...p2, mine.san])]: note(p2, mine, true, 0),
    };
    return {
      kind: 'branch',
      path: [...p2, mine.san],
      from: i,
      notes,
      text: `New branch: after ${moveLabel(i - 1, line[i - 1])}, ${NAME[opp]} can also try ${moveLabel(i, alt.move.san)} — the engine’s ${RANK[alt.rank]}. Your answer is ${moveLabel(i + 1, mine.san)}.`,
    };
  }
  return null;
}

/**
 * One step of growth for a line you know: a deeper move or a new branch,
 * alternating, falling back to the other kind when one isn't possible.
 */
export async function proposeGrowth(tree: Tree, line: TrainLine, side: Color, preferBranch: boolean, rnd = Math.random): Promise<Growth | null> {
  const tryDeeper = () => deeper(line.sans, side, rnd);
  const tryBranch = () => branch(tree, line.sans, side);
  const first = preferBranch || line.sans.length >= 20 ? tryBranch : tryDeeper;
  const second = first === tryBranch ? tryDeeper : tryBranch;
  return (await first()) ?? (await second());
}
