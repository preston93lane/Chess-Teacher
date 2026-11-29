import { applyUci } from '../chess/core';
import { describeMove } from '../coach/explain';
import { lineOutcome, materialPhrase } from '../coach/tactics';
import { puzzleStart, type Puzzle } from '../puzzles';

/** One or two sentences on why a puzzle's key move works. */
export function puzzleCoachLine(p: Puzzle): string {
  const s = puzzleStart(p);
  const key = p.moves[1];
  const mv = applyUci(s.fen, key);
  if (!mv) return '';
  const out = lineOutcome(s.fen, p.moves.slice(1));
  const desc = describeMove(s.fen, mv.move)[0] ?? '';
  if (out.mateFor === s.side) return `${mv.move.san} forces mate${out.mateIn ? ` in ${out.mateIn}` : ''}. ${desc}`.trim();
  const phrase = out.material >= 1 ? materialPhrase(out.lost[s.side === 'w' ? 'b' : 'w'], out.lost[s.side], out.material) : null;
  return `${mv.move.san}${phrase ? ` ${phrase}` : ''}. ${desc}`.trim();
}
