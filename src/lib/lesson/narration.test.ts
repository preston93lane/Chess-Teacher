import { describe, expect, it } from 'vitest';
import { linkText, splitBeats, spokenMove } from './narration';

describe('narration', () => {
  it('splits text into beats that fit, on sentence boundaries', () => {
    const t = 'A fork is one piece attacking two things at once. The opponent can only save one. Knights are the best forkers because nothing can block a knight.';
    const beats = splitBeats(t, 90);
    expect(beats.length).toBeGreaterThan(1);
    for (const b of beats) expect(b.length).toBeLessThanOrEqual(90);
    expect(beats.join(' ')).toBe(t);
  });
  it('links squares and follows a sequence of moves', () => {
    const fen = 'rnbq1rk1/pppn1ppp/4p3/3pP3/1b1P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 7';
    const r = linkText('1.Bxh7+! Kxh7 2.Ng5+ Kg8 3.Qh5 — the h7 square falls.', [fen]);
    const moves = r.toks.filter((t) => t.kind === 'move');
    expect(moves).toHaveLength(5);
    expect(r.toks.some((t) => t.kind === 'sq' && t.sq === 'h7')).toBe(true);
    expect(r.arrows.length).toBeLessThanOrEqual(3);
  });
  it('says moves the way a coach would', () => {
    expect(spokenMove('Nxe5+')).toBe('knight takes e 5, check');
    expect(spokenMove('O-O')).toBe('castles');
    expect(spokenMove('exd5')).toBe('e takes d 5');
    expect(spokenMove('e8=Q#')).toBe('e 8 promotes to a queen, checkmate');
  });
});
