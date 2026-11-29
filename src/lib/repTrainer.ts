/**
 * Repertoire trainer (Chessable-style), in two phases:
 *  1. Learn — walk each line; your new moves are shown and explained, and
 *     at every branch you're told which reply gets which answer.
 *  2. Practise — the opponent picks replies from your tree (one fixed line,
 *     or any of them, weighted toward what's due or shaky) and you must play
 *     your move from memory. Each of your moves has its own review schedule.
 */
import { Chess, START_FEN, type Color } from './chess/core';
import type { Opening } from './openings/types';
import { parseLine } from './openings/book';
import type { CardState } from './srs/scheduler';
import { lookup } from './explorer';

export interface TreeNode {
  children: string[];
  note?: string;
}
export type Tree = Map<string, TreeNode>;

export interface TrainLine {
  id: string;
  name: string;
  sans: string[];
}

export const key = (sans: string[]) => sans.join(' ');

const treeCache = new WeakMap<Opening, { tree: Tree; lines: TrainLine[] }>();

/** What the learner changed: lines switched off, and moves Rookie added. */
export interface TreeExtras {
  excluded?: string[];
  growth?: { paths: string[]; notes: Record<string, string> };
}

const commonPrefix = (a: string[], b: string[]) => {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
};

/**
 * The opening's lines merged into one move tree (keyed by path from the
 * start), minus lines you switched off, plus what Rookie grew. Lines that a
 * longer line extends are folded into it, so every line ends at a leaf.
 */
export function buildTree(o: Opening, extras?: TreeExtras): { tree: Tree; lines: TrainLine[] } {
  const plain = !extras || (!extras.excluded?.length && !extras.growth?.paths.length);
  if (plain) {
    const hit = treeCache.get(o);
    if (hit) return hit;
  }
  const excluded = new Set(extras?.excluded ?? []);
  const base: (TrainLine & { comments: (string | undefined)[] })[] = [];
  for (const l of o.lines) {
    let parsed;
    try {
      parsed = parseLine(o, l.id);
    } catch {
      continue;
    }
    if (!parsed.sans.length) continue;
    base.push({ id: l.id, name: l.name, sans: parsed.sans, comments: parsed.comments });
  }
  // Rookie's additions: each belongs to the base line it shares most moves with.
  const grown: (TrainLine & { comments: (string | undefined)[]; grown: true })[] = [];
  for (const p of extras?.growth?.paths ?? []) {
    const sans = p.split(' ');
    let parent: TrainLine | undefined;
    let best = 0;
    for (const b of base) {
      const n = commonPrefix(b.sans, sans);
      if (n > best) {
        best = n;
        parent = b;
      }
    }
    if (!parent || best < 2 || excluded.has(parent.id)) continue;
    const branchAt = commonPrefix(parent.sans, sans);
    const name = branchAt >= parent.sans.length ? `${parent.name}, deeper` : `${parent.name}: ${moveLabel(branchAt, sans[branchAt])}`;
    grown.push({ id: `grow:${p}`, name, sans, comments: sans.map((_, i) => extras?.growth?.notes[key(sans.slice(0, i + 1))]), grown: true });
  }
  const all = [...base.filter((b) => !excluded.has(b.id)), ...grown];
  const tree: Tree = new Map([['', { children: [] }]]);
  for (const l of all)
    l.sans.forEach((san, i) => {
      const parent = key(l.sans.slice(0, i));
      const k = key(l.sans.slice(0, i + 1));
      const pn = tree.get(parent)!;
      if (!pn.children.includes(san)) pn.children.push(san);
      const node = tree.get(k) ?? { children: [] };
      if (!node.note && l.comments[i]) node.note = l.comments[i];
      tree.set(k, node);
    });
  // A line that another line extends is folded into the longer one (it keeps the base name).
  const lines: TrainLine[] = [];
  for (const l of all) {
    const k = key(l.sans);
    const longer = all.find((x) => x !== l && x.sans.length > l.sans.length && key(x.sans).startsWith(k + ' '));
    if (longer) continue;
    if (lines.some((x) => key(x.sans) === k)) continue;
    lines.push({ id: l.id, name: l.name, sans: l.sans });
  }
  const out = { tree, lines };
  if (plain) treeCache.set(o, out);
  return out;
}

/** The base line (from the opening itself) that a training line belongs to. */
export function baseLineOf(o: Opening, line: TrainLine): string {
  if (!line.id.startsWith('grow:')) return line.id;
  let best = 0;
  let id = line.id;
  for (const l of o.lines) {
    try {
      const n = commonPrefix(parseLine(o, l.id).sans, line.sans);
      if (n > best) {
        best = n;
        id = l.id;
      }
    } catch {
      /* skip */
    }
  }
  return id;
}

export const turnAt = (ply: number): Color => (ply % 2 === 0 ? 'w' : 'b');

export function fenAt(sans: string[]): string {
  const c = new Chess(START_FEN);
  for (const s of sans) c.move(s);
  return c.fen();
}

/** Keys of your moves along a line. */
export function myKeys(sans: string[], side: Color): string[] {
  const out: string[] = [];
  sans.forEach((_, i) => {
    if (turnAt(i) === side) out.push(key(sans.slice(0, i + 1)));
  });
  return out;
}

export function isLearned(line: TrainLine, side: Color, stats: Record<string, CardState>) {
  return myKeys(line.sans, side).every((k) => stats[k]);
}

export function summary(lines: TrainLine[], side: Color, stats: Record<string, CardState>, now = Date.now()) {
  const all = new Set(lines.flatMap((l) => myKeys(l.sans, side)));
  let learned = 0;
  let due = 0;
  for (const k of all) {
    const s = stats[k];
    if (!s) continue;
    learned++;
    if (s.due <= now) due++;
  }
  return {
    moves: all.size,
    learnedMoves: learned,
    due,
    lines: lines.length,
    learnedLines: lines.filter((l) => isLearned(l, side, stats)).length,
  };
}

/** How much a subtree needs practice: due and recently failed moves count most. */
function needIn(tree: Tree, path: string[], side: Color, stats: Record<string, CardState>, now: number, onlyLearned: boolean): { need: number; learned: number } {
  let need = 0;
  let learned = 0;
  const walk = (p: string[]) => {
    const node = tree.get(key(p));
    if (!node) return;
    if (p.length && turnAt(p.length - 1) === side) {
      const s = stats[key(p)];
      if (s) {
        learned++;
        if (s.due <= now) need += 3;
        if (s.lapses > 0 && s.interval < 3) need += 2;
      } else if (!onlyLearned) need += 1;
    }
    for (const c of node.children) walk([...p, c]);
  };
  walk(path);
  return { need, learned };
}

/**
 * The opponent's reply in "whole repertoire" practice: any reply in your tree,
 * leaning toward branches with due or shaky moves. Returns null at a leaf.
 */
export function pickReply(tree: Tree, path: string[], side: Color, stats: Record<string, CardState>, onlyLearned: boolean, now = Date.now()): string | null {
  const node = tree.get(key(path));
  if (!node || !node.children.length) return null;
  const options = node.children
    .map((san) => ({ san, ...needIn(tree, [...path, san], side, stats, now, onlyLearned) }))
    .filter((o) => !onlyLearned || o.learned > 0);
  if (!options.length) return null;
  const weights = options.map((o) => 1 + o.need);
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < options.length; i++) {
    r -= weights[i];
    if (r <= 0) return options[i].san;
  }
  return options[options.length - 1].san;
}

/** Your repertoire moves in this position. */
export function myMoves(tree: Tree, path: string[]): string[] {
  return tree.get(key(path))?.children ?? [];
}

export function moveLabel(ply: number, san: string) {
  return ply % 2 === 0 ? `${ply / 2 + 1}.${san}` : `${Math.floor(ply / 2) + 1}…${san}`;
}

// ---------------------------------------------------------------------------
// Off-book surprises and "where it goes next" (need the master explorer loaded)


/**
 * A popular master move the tree doesn't cover here (≥5% of games), picked
 * by popularity — the opponent stepping off your preparation.
 */
export function surpriseReply(tree: Tree, path: string[]): { san: string; share: number; games: number } | null {
  const entry = lookup(fenAt(path));
  if (!entry || entry.total < 20) return null;
  const covered = new Set(tree.get(key(path))?.children ?? []);
  const options = entry.moves.filter((m) => !covered.has(m.san) && m.total / entry.total >= 0.05 && m.total >= 10);
  if (!options.length) return null;
  let r = Math.random() * options.reduce((a, m) => a + m.total, 0);
  for (const m of options) {
    r -= m.total;
    if (r <= 0) return { san: m.san, share: m.total / entry.total, games: m.total };
  }
  const m = options[0];
  return { san: m.san, share: m.total / entry.total, games: m.total };
}

/** The most-played master continuation from here, as UCI moves (up to `plies`). */
export function masterContinuation(path: string[], plies: number, first?: string): string[] {
  const c = new Chess(fenAt(path));
  const out: string[] = [];
  for (let i = 0; i < plies; i++) {
    let san = i === 0 ? first : undefined;
    if (!san) {
      const entry = lookup(c.fen());
      if (!entry || !entry.moves.length || entry.moves[0].total < 5) break;
      san = entry.moves[0].san;
    }
    try {
      const m = c.move(san);
      out.push(m.from + m.to + (m.promotion ?? ''));
    } catch {
      break;
    }
  }
  return out;
}

/**
 * A reply to an off-book move that fits your repertoire: among the moves
 * masters play here (≥5%), prefer one you already play elsewhere in your tree
 * (Bf4, e3, c3 for a London player); else the most popular sound one.
 */
export function styledAnswer(tree: Tree, path: string[], side: Color): { san: string; reason: string } | null {
  const entry = lookup(fenAt(path));
  if (!entry || !entry.moves.length) return null;
  const mine = new Map<string, number>();
  for (const [k, node] of tree) {
    const ply = k ? k.split(' ').length : 0;
    if (turnAt(ply) !== side) continue;
    for (const c of node.children) mine.set(c, (mine.get(c) ?? 0) + 1);
  }
  const options = entry.moves.filter((m) => m.total / entry.total >= 0.05 || m === entry.moves[0]);
  const score = (m: (typeof options)[number]) => {
    const share = m.total / entry.total;
    const res = side === 'w' ? (m.white + m.draws / 2) / m.total : (m.black + m.draws / 2) / m.total;
    return share + (m.total >= 5 ? res * 0.3 : 0) + (mine.has(m.san) ? 1 : 0);
  };
  const best = [...options].sort((a, b) => score(b) - score(a))[0];
  const share = Math.round((best.total / entry.total) * 100);
  return { san: best.san, reason: mine.has(best.san) ? `in keeping with your repertoire — ${share}% of master games` : `${share}% of master games` };
}

/**
 * Lines in the order to practise them: most due or shaky moves first, then
 * the ones practised longest ago. Ties are shuffled so sessions vary.
 */
export function orderByNeed(lines: TrainLine[], side: Color, stats: Record<string, CardState>, now = Date.now()): TrainLine[] {
  const score = (l: TrainLine) => {
    let due = 0;
    let shaky = 0;
    let last = 0;
    let unknown = 0;
    const keys = myKeys(l.sans, side);
    for (const k of keys) {
      const s = stats[k];
      if (!s) {
        unknown++;
        continue;
      }
      if (s.due <= now) due++;
      if (s.lapses > 0 && s.interval < 3) shaky++;
    }
    // When the line was last played: its deepest move (shared opening moves get played every run).
    last = stats[keys[keys.length - 1]]?.last ?? 0;
    return { due, shaky, last, unknown };
  };
  return lines
    .map((l) => ({ l, s: score(l), r: Math.random() }))
    .sort((a, b) => b.s.due + b.s.shaky * 2 - (a.s.due + a.s.shaky * 2) || a.s.unknown - b.s.unknown || a.s.last - b.s.last || a.r - b.r)
    .map((x) => x.l);
}
