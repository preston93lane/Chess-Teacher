/**
 * Endgame coaching helpers: the defending king's "box", hints that depend on
 * the stage of the technique, and the best move (endgame tablebase when online,
 * Stockfish otherwise) with a one-line reason.
 */
import { Chess, type Color, type Move, type PieceSymbol, type Square } from './chess/core';
import { engine } from './engine/stockfish';
import { describeMove } from './coach/explain';
import type { EndgameDrill } from '../data/endgames';

/**
 * Squares the enemy king may not step on: everything `color`'s pieces attack
 * (king included), plus squares holding `color`'s defended pieces. Shown as a
 * red tint so you can see the box closing.
 */
export function cutoffSquares(fen: string, color: Color): Square[] {
  const c = new Chess(fen);
  const out: Square[] = [];
  for (let f = 0; f < 8; f++)
    for (let r = 1; r <= 8; r++) {
      const sq = (String.fromCharCode(97 + f) + r) as Square;
      const pc = c.get(sq);
      if (pc && pc.color === color) continue;
      if (pc && pc.type === 'k') continue;
      if (c.isAttacked(sq, color)) out.push(sq);
    }
  return out;
}

/** Squares the king of `def` can walk to without stepping on an attacked square. */
export function kingBox(fen: string, def: Color): Square[] {
  const c = new Chess(fen);
  const att: Color = def === 'w' ? 'b' : 'w';
  const k = c
    .board()
    .flat()
    .find((p) => p && p.type === 'k' && p.color === def)?.square;
  if (!k) return [];
  const seen = new Set<string>([k]);
  const out: Square[] = [];
  const q: string[] = [k];
  while (q.length) {
    const s = q.pop()!;
    out.push(s as Square);
    const f = s.charCodeAt(0) - 97;
    const r = +s[1];
    for (let df = -1; df <= 1; df++)
      for (let dr = -1; dr <= 1; dr++) {
        const nf = f + df;
        const nr = r + dr;
        if (nf < 0 || nf > 7 || nr < 1 || nr > 8) continue;
        const t = String.fromCharCode(97 + nf) + nr;
        if (seen.has(t)) continue;
        seen.add(t);
        const pc = c.get(t as Square);
        if (pc && pc.color === att) continue;
        if (c.isAttacked(t as Square, att)) continue;
        q.push(t);
      }
  }
  return out;
}

const MATE_DRILLS = new Set(['kqk', 'krk', 'kbbk', 'kbnk-final', 'kbnk-w', 'kbnk-full', 'right-bishop']);
/** Drills where the king's "box" is the clearest way to see progress. */
const BOX_DRILLS = new Set(['kqk', 'krk', 'kbbk']);
export const isBoxDrill = (id: string) => BOX_DRILLS.has(id);

function kingSq(c: Chess, color: Color) {
  return c
    .board()
    .flat()
    .find((p) => p && p.type === 'k' && p.color === color)!.square;
}
const fileOf = (s: string) => s.charCodeAt(0) - 97;
const rankOf = (s: string) => +s[1] - 1;
const edgeDist = (s: string) => Math.min(fileOf(s), 7 - fileOf(s), rankOf(s), 7 - rankOf(s));
const kingDist = (a: string, b: string) => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));
const cornerDist = (s: string, corners: string[]) => Math.min(...corners.map((c) => kingDist(s, c)));

/** A hint that fits the stage the drill has reached (mating drills), else the drill's own hint. */
export function techniqueHint(drill: EndgameDrill, fen: string): string {
  if (!MATE_DRILLS.has(drill.id)) return drill.hint;
  const c = new Chess(fen);
  const me = drill.side;
  const them: Color = me === 'w' ? 'b' : 'w';
  const ks = kingSq(c, them);
  const mine = kingSq(c, me);
  const box = kingBox(fen, them).length;
  const edge = edgeDist(ks) === 0;
  const near = kingDist(ks, mine);
  const tight = box <= 3;
  const stale = tight ? ' The box is tiny now: before you move, check the king will still have a legal move (or be in check) — otherwise it’s stalemate.' : '';
  switch (drill.id) {
    case 'kqk':
      if (!edge) return `Box: ${box} squares. Put your queen a knight’s move away from the enemy king — that cuts it off — and every time it steps, follow it to shrink the box. Don’t give checks; they just let the king out.`;
      if (near > 2) return `The king is on the edge. Leave the queen where she is (or make a quiet move that keeps the box) and walk your own king over — the queen can’t mate alone.${stale}`;
      return `Your king is close. Look for the mate: the queen checks along the edge while your king covers the squares in front.${stale}`;
    case 'krk':
      if (!edge)
        return `Box: ${box} squares. The rook fences the king in along one rank or file. Bring your king up; when the kings stand face to face (same file, one square between), check with the rook to push it back a line. If they don’t face each other, make a waiting rook move so their king must step into the opposition.`;
      return `On the edge now. Get your king opposite theirs (two squares apart, same file or rank), then check along the edge — that’s mate. If they keep dodging, waste a move with the rook far away along its line.${stale}`;
    case 'kbbk':
      if (!edge)
        return `Box: ${box} squares. Put the bishops side by side (like d4 and e4, or d3 and e3): their two diagonals make a wall the king can’t cross. Bring your king up to the wall to take the squares the bishops miss, then move the wall forward one step at a time.`;
      if (cornerDist(ks, ['a1', 'a8', 'h1', 'h8']) > 1)
        return `On the edge. Now walk it into the nearest corner: keep the bishops side by side and your king a knight’s move from theirs, taking the squares that let it run along the edge.${stale}`;
      return `In the corner. One bishop takes the last free square, the other gives check along the long diagonal; your king covers the rest.${stale}`;
    case 'right-bishop':
      return drill.hint;
    default: {
      // Bishop and knight
      const light = c
        .board()
        .flat()
        .some((p) => p && p.color === me && p.type === 'b' && (fileOf(p.square) + rankOf(p.square)) % 2 === 1);
      const right = light ? ['a8', 'h1'] : ['a1', 'h8'];
      const rightName = right.join(' or ');
      if (!edge) return `First push the king to the edge: king and bishop together, the knight taking squares the bishop can’t. Aim for the side nearest ${rightName} — the only corners where bishop and knight can mate.`;
      if (cornerDist(ks, right) > 1)
        return `On the edge, but the wrong corner — mate is only possible on ${rightName} (your bishop’s colour). Keep your king two squares in front of theirs, check with the bishop to push it along the edge, and bring the knight round in a W shape to take the squares it would escape by.${stale}`;
      return `Right corner. The knight takes the square next to the corner, your king the others, and the bishop gives the final check on the long diagonal. Spare tempo moves with the bishop are fine.${stale}`;
    }
  }
}

export interface BestMove {
  uci: string;
  san: string;
  from: string;
  to: string;
  source: 'tablebase' | 'engine';
  /** Moves to mate with best play, when the tablebase knows. */
  mateIn?: number;
}

/** Best move for the side to move. Tries the online tablebase for ≤7 pieces, then Stockfish. */
export async function bestMove(fen: string): Promise<BestMove | null> {
  const pieces = fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
  let uci: string | null = null;
  let source: BestMove['source'] = 'engine';
  let mateIn: number | undefined;
  if (pieces <= 7 && typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(`https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen.replace(/ /g, '_'))}`, { signal: ctl.signal });
      clearTimeout(t);
      if (r.ok) {
        const j = (await r.json()) as { moves?: { uci: string; dtm?: number | null; checkmate?: boolean }[] };
        if (j.moves?.[0]) {
          uci = j.moves[0].uci;
          source = 'tablebase';
          const dtm = j.moves[0].dtm;
          if (j.moves[0].checkmate) mateIn = 1;
          else if (dtm && dtm < 0) mateIn = Math.ceil((Math.abs(dtm) + 1) / 2);
        }
      }
    } catch {
      /* offline or slow: use the engine */
    }
  }
  if (!uci) {
    const res = await engine.analyze(fen, { movetime: 1500, multipv: 1 }, undefined, true);
    uci = res.lines[0]?.pv[0] ?? res.bestmove ?? null;
  }
  if (!uci) return null;
  const c = new Chess(fen);
  let m: Move;
  try {
    m = c.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: (uci[4] as PieceSymbol) || undefined });
  } catch {
    return null;
  }
  return { uci, san: m.san, from: m.from, to: m.to, source, mateIn };
}

/** One line on why a move is good, in technique terms where possible. */
export function whyMove(drill: EndgameDrill, fenBefore: string, san: string): string {
  const c = new Chess(fenBefore);
  const them: Color = drill.side === 'w' ? 'b' : 'w';
  const m = c.move(san);
  if (c.isCheckmate()) return `${san} is checkmate.`;
  if (BOX_DRILLS.has(drill.id)) {
    const before = kingBox(fenBefore, them).length;
    const after = kingBox(c.fen(), them).length;
    if (after < before) return `${san} shrinks the king’s box from ${before} squares to ${after}.`;
    if (m.piece === 'k') return `${san} brings your king closer — the pieces can’t finish the job alone.`;
    if (san.includes('+')) return `${san} checks and puts the piece on a better line. The box doesn’t shrink yet, but it sets up the next squeeze.`;
    if (after === before) return `${san} is a waiting move: the box stays at ${after} squares and their king has to give ground.`;
    return `${san} lets the king breathe for a moment but puts the piece where it builds the net faster.`;
  }
  const words = describeMove(fenBefore, m);
  return words[0] ? `${san}: ${words[0]}` : `${san} is the strongest move here.`;
}
