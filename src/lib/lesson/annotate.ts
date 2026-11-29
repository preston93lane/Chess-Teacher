/**
 * Board annotations for teaching: what a move does, drawn as arrows and
 * highlighted squares, plus a short tactic label and a sentence Rookie can say.
 *
 * Colour language (the same everywhere in lessons):
 *   g  teal   — the move being shown
 *   r  coral  — what it attacks: checks, forks, pins, threats
 *   b  blue   — ideas and plans
 *   y  green  — a suggested move (hints)
 *   focus ring (gold) — squares Rookie is talking about
 */
import { Chess, PIECE_NAME, type Color, type Move, type PieceSymbol, type Square } from '../chess/core';
import { moveMotifs, type Motif } from '../coach/tactics';
import type { Arrow, Mark } from '../../components/Board';

export interface Annotation {
  arrows: Arrow[];
  marks: Mark[];
  /** Short tactic label: "Fork", "Pin", "Checkmate"… */
  tag?: string;
  /** One sentence describing the tactic, if any. */
  say?: string;
}

const TAG: Partial<Record<Motif['kind'], string>> = {
  mate: 'Checkmate',
  'double-check': 'Double check',
  fork: 'Fork',
  skewer: 'Skewer',
  pin: 'Pin',
  'discovered-check': 'Discovered check',
  'discovered-attack': 'Discovered attack',
  sacrifice: 'Sacrifice',
  promotion: 'Promotion',
  'free-capture': 'Free piece',
  check: 'Check',
};
const ORDER: Motif['kind'][] = ['mate', 'double-check', 'fork', 'skewer', 'pin', 'discovered-check', 'discovered-attack', 'sacrifice', 'promotion', 'free-capture', 'check'];

const key = (a: Arrow) => `${a.from}${a.to}`;

function kingSquare(c: Chess, color: Color): Square | undefined {
  for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return undefined;
}

/** Arrows and labels for `move` (SAN or a chess.js Move) played from `fenBefore`. */
export function annotateMove(fenBefore: string, move: string | Move, opts: { quiet?: boolean } = {}): Annotation {
  const c = new Chess(fenBefore);
  let m: Move;
  try {
    m = typeof move === 'string' ? c.move(move) : c.move({ from: move.from, to: move.to, promotion: move.promotion });
  } catch {
    return { arrows: [], marks: [] };
  }
  const arrows: Arrow[] = [{ from: m.from, to: m.to, color: 'g' }];
  const marks: Mark[] = [];
  const add = (a: Arrow) => {
    if (a.from !== a.to && !arrows.some((x) => key(x) === key(a))) arrows.push(a);
  };
  if (opts.quiet) return { arrows, marks };
  const motifs = moveMotifs(fenBefore, m);
  const opp: Color = m.color === 'w' ? 'b' : 'w';
  const ksq = kingSquare(c, opp);
  // Checks: draw a line from each checking piece to the king.
  if (c.inCheck() && ksq) {
    for (const s of c.attackers(ksq, m.color)) add({ from: s, to: ksq, color: 'r' });
    marks.push({ sq: ksq, color: 'threat' });
  }
  for (const mo of motifs) {
    const sq = mo.squares ?? [];
    switch (mo.kind) {
      case 'fork':
        for (const t of sq) {
          add({ from: m.to, to: t, color: 'r' });
          if (!marks.some((x) => x.sq === t)) marks.push({ sq: t, color: 'threat' });
        }
        break;
      case 'pin':
      case 'skewer':
        if (sq[1]) add({ from: m.to, to: sq[1], color: 'r' });
        if (sq[0]) marks.push({ sq: sq[0], color: 'threat' });
        break;
      case 'discovered-attack':
      case 'discovered-check':
        if (sq[0] && sq[1]) add({ from: sq[0], to: sq[1], color: 'r' });
        break;
      case 'attack':
        if (sq[0]) add({ from: m.to, to: sq[0], color: 'r' });
        break;
      default:
        break;
    }
  }
  const top = ORDER.find((k) => motifs.some((x) => x.kind === k)) ?? (c.inCheck() ? 'check' : undefined);
  const main = top ? motifs.find((x) => x.kind === top) : undefined;
  return {
    arrows,
    marks,
    tag: top ? TAG[top] : undefined,
    say: main && top !== 'check' && top !== 'mate' ? tidy(main.text) : undefined,
  };
}

/** "Fork: the knight hits…" → "The knight hits…" (the label already says Fork). */
function tidy(t: string) {
  const s = t.replace(/^(Fork|Skewer|Pin|Discovered attack):\s*/i, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const pieceName = (p: PieceSymbol) => PIECE_NAME[p];

/** Merge annotation lists without duplicates (later wins on marks). */
export function mergeAnnotations(...list: (Partial<Annotation> | undefined)[]): Annotation {
  const arrows: Arrow[] = [];
  const marks = new Map<string, Mark>();
  let tag: string | undefined;
  let say: string | undefined;
  for (const a of list) {
    if (!a) continue;
    for (const ar of a.arrows ?? []) if (!arrows.some((x) => key(x) === key(ar))) arrows.push(ar);
    for (const mk of a.marks ?? []) marks.set(mk.sq, mk);
    tag = a.tag ?? tag;
    say = a.say ?? say;
  }
  return { arrows, marks: [...marks.values()], tag, say };
}

/** Parse authored arrows ("e2e4", "r:e2e4") and marks ("e4", "r:e4"). */
export function authoredArrows(list?: string[]): Arrow[] {
  return (list ?? []).map((a) => {
    const [prefix, body] = a.includes(':') ? a.split(':') : ['g', a];
    return { from: body.slice(0, 2), to: body.slice(2, 4), color: (prefix || 'g') as Arrow['color'] };
  });
}
export function authoredMarks(list?: string[]): Mark[] {
  return (list ?? []).map((a) => {
    const [prefix, sq] = a.includes(':') ? a.split(':') : ['', a];
    return { sq, color: prefix === 'r' ? 'threat' : prefix === 'b' ? 'plan' : 'focus' };
  });
}
