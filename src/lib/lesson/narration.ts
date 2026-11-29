/**
 * Narration: Rookie's words, split into short beats that fit the speech
 * bubble, with every square and move named in the text linked to the board.
 */
import { Chess } from '../chess/core';
import type { Arrow, Mark } from '../../components/Board';

export type Tok =
  | { kind: 'text'; t: string }
  | { kind: 'sq'; t: string; sq: string }
  | { kind: 'move'; t: string; from: string; to: string; san: string };

export interface Linked {
  toks: Tok[];
  arrows: Arrow[];
  marks: Mark[];
}

/**
 * How many characters fit in Rookie's bubble on this screen (it has a fixed
 * height so the board never moves). Mirrors the sizes in stage.css.
 */
export function beatLimit(): number {
  if (typeof window === 'undefined') return 130;
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w >= 900 && w / h >= 1.25) return 190; // wide layout: the bubble grows
  const small = h <= 700;
  const font = small ? 15 : 16.5;
  const lineH = font * (small ? 1.34 : 1.4);
  const sayH = small ? 112 : 118;
  const lines = Math.max(3, Math.floor((sayH - 22) / lineH));
  const bubbleW = Math.min(w, 600) - 32 - 66 - 30;
  const perLine = bubbleW / (font * 0.5);
  return Math.max(80, Math.min(170, Math.floor(perLine * lines * 0.86)));
}

/** Split text into beats that fit the bubble, on sentence boundaries where possible. */
export function splitBeats(text: string, max = beatLimit()): string[] {
  const units: string[] = [];
  for (const rawLine of text.split(/\n+/)) {
    const line = rawLine.trim();
    if (!line) continue;
    // Sentence ends: . ! ? … followed by a space and a capital, quote or bracket.
    const parts = line.split(/(?<=[.!?…])\s+(?=[A-Z“"‘(•])/);
    for (const p of parts) units.push(p.trim());
  }
  const out: string[] = [];
  let cur = '';
  const push = () => {
    if (cur) out.push(cur);
    cur = '';
  };
  for (const u of units) {
    if (u.length > max) {
      push();
      out.push(...splitLong(u, max));
      continue;
    }
    if (!cur) cur = u;
    else if (cur.length + 1 + u.length <= max && !u.startsWith('•')) cur += ' ' + u;
    else {
      push();
      cur = u;
    }
  }
  push();
  return out.length ? out : [text];
}

function splitLong(s: string, max: number): string[] {
  const res: string[] = [];
  let rest = s;
  while (rest.length > max) {
    const w = rest.slice(0, max);
    let cut = -1;
    let skip = 1;
    for (const [sep, keep] of [['; ', 1], [' — ', 0], [': ', 1], [', ', 1]] as const) {
      const i = w.lastIndexOf(sep);
      if (i > max * 0.4 && i + keep > cut) {
        cut = i + keep;
        skip = sep.length - keep;
      }
    }
    if (cut < 0) {
      cut = w.lastIndexOf(' ');
      skip = 1;
    }
    if (cut <= 0) break;
    res.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut + skip).trim();
  }
  if (rest) res.push(rest);
  return res;
}

const MOVE_RE =
  /(^|[\s(“"‘—–/,;:])((?:\d+\.(?:\.\.)?|…|\.\.\.)?)(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?)([+#]?)([!?]{0,2})(?=$|[\s).,;:!?”"’—–/…])/g;

function swapTurn(fen: string) {
  const p = fen.split(' ');
  p[1] = p[1] === 'w' ? 'b' : 'w';
  p[3] = '-';
  return p.join(' ');
}

function tryMove(fen: string, san: string) {
  for (const f of [fen, swapTurn(fen)]) {
    try {
      const c = new Chess(f);
      const m = c.move(san);
      return { from: m.from, to: m.to, san: m.san, after: c.fen() };
    } catch {
      /* not legal here */
    }
  }
  return null;
}

/**
 * Resolve a move named in the text. Moves written in sequence ("1.Bxh7+ Kxh7
 * 2.Ng5+") are followed through: each is tried first in the position the
 * previous one left, then in the given positions.
 */
function resolve(san: string, fens: string[], run: { fen: string | null }): { from: string; to: string; san: string } | null {
  const cands = run.fen ? [run.fen, ...fens] : fens;
  for (const f of cands) {
    const r = tryMove(f, san);
    if (r) {
      run.fen = r.after;
      return r;
    }
  }
  return null;
}

/**
 * Turn text into tokens, linking squares and moves. Moves are resolved against
 * the given positions (first match wins); unresolved moves still highlight
 * their destination square.
 */
export function linkText(text: string, fens: string[] = [], opts: { maxArrows?: number } = {}): Linked {
  const toks: Tok[] = [];
  const arrows: Arrow[] = [];
  const marks: Mark[] = [];
  const maxArrows = opts.maxArrows ?? 3;
  let last = 0;
  const run: { fen: string | null } = { fen: null };
  MOVE_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = MOVE_RE.exec(text))) {
    const lead = m[1];
    const num = m[2];
    const body = m[3];
    const suffix = (m[4] ?? '') + (m[5] ?? '');
    const start = m.index + lead.length;
    const end = start + num.length + body.length + suffix.length;
    if (start > last) toks.push({ kind: 'text', t: text.slice(last, start) });
    const shown = text.slice(start, end);
    const isPlainSquare = /^[a-h][1-8]$/.test(body) && !num;
    if (isPlainSquare) {
      toks.push({ kind: 'sq', t: shown, sq: body });
      if (!marks.some((x) => x.sq === body)) marks.push({ sq: body, color: 'focus' });
    } else {
      const r = resolve(body + (m[4] ?? ''), fens, run) ?? resolve(body, fens, run);
      if (r) {
        toks.push({ kind: 'move', t: shown, from: r.from, to: r.to, san: r.san });
        if (arrows.length < maxArrows && !arrows.some((a) => a.from === r.from && a.to === r.to)) arrows.push({ from: r.from, to: r.to, color: 'g' });
      } else {
        const dest = body.match(/[a-h][1-8]/g)?.pop();
        if (dest) {
          toks.push({ kind: 'sq', t: shown, sq: dest });
          if (!marks.some((x) => x.sq === dest)) marks.push({ sq: dest, color: 'focus' });
        } else toks.push({ kind: 'text', t: shown });
      }
    }
    last = end;
    MOVE_RE.lastIndex = end;
  }
  if (last < text.length) toks.push({ kind: 'text', t: text.slice(last) });
  return { toks, arrows, marks };
}

/* ---------- speaking ---------- */

const PIECE_WORD: Record<string, string> = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };

/** How a move should sound: "Nxe5+" → "knight takes e5, check". */
export function spokenMove(t: string): string {
  let s = t.replace(/^\d+\.(\.\.)?|^…|^\.\.\./, '').trim();
  if (s.startsWith('O-O-O')) return 'castles queenside' + (s.includes('#') ? ', checkmate' : s.includes('+') ? ', check' : '');
  if (s.startsWith('O-O')) return 'castles' + (s.includes('#') ? ', checkmate' : s.includes('+') ? ', check' : '');
  const mate = s.includes('#');
  const check = s.includes('+');
  s = s.replace(/[+#!?]/g, '');
  const promo = s.match(/=([QRBN])/);
  s = s.replace(/=[QRBN]/, '');
  let out = '';
  if (/^[KQRBN]/.test(s)) {
    out = PIECE_WORD[s[0]] + ' ';
    s = s.slice(1);
  }
  const dest = s.slice(-2);
  const pre = s.slice(0, -2);
  if (pre.includes('x')) out += `${pre.replace('x', '')} takes `.replace(/^ /, '');
  else if (pre) out += pre + ' ';
  out += dest.split('').join(' ');
  if (promo) out += ` promotes to a ${PIECE_WORD[promo[1]]}`;
  if (mate) out += ', checkmate';
  else if (check) out += ', check';
  return out.replace(/\s+/g, ' ').trim();
}

/** The text to speak, with the character offset where each token starts. */
export function spokenText(toks: Tok[]): { text: string; starts: number[] } {
  let text = '';
  const starts: number[] = [];
  for (const t of toks) {
    starts.push(text.length);
    if (t.kind === 'move') text += spokenMove(t.t);
    else if (t.kind === 'sq') text += t.sq.split('').join(' ');
    else text += t.t.replace(/…/g, '. ').replace(/[“”"]/g, '').replace(/•/g, '');
  }
  return { text, starts };
}
