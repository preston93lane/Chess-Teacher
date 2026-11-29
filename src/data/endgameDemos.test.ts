import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { ENDGAME_DEMOS } from './endgameDemos';
import { ALL_DRILLS } from './endgames';

describe('endgame demonstrations', () => {
  for (const [id, demo] of Object.entries(ENDGAME_DEMOS)) {
    it(`${id}: legal line from the drill position that reaches the goal`, () => {
      const drill = ALL_DRILLS.find((d) => d.id === id);
      expect(drill, id).toBeTruthy();
      const c = new Chess(drill!.fen);
      for (const san of demo.sans) expect(() => c.move(san), `${id}: ${san}`).not.toThrow();
      if (drill!.goal === 'mate') expect(c.isCheckmate(), `${id} ends in mate`).toBe(true);
      if (drill!.goal === 'win') {
        const promoted = c.history({ verbose: true }).some((m) => m.color === drill!.side && m.promotion);
        expect(promoted || c.isCheckmate() || c.history({ verbose: true }).some((m) => m.color === drill!.side && m.captured === 'q'), `${id} wins`).toBe(true);
      }
      for (const k of Object.keys(demo.notes)) expect(+k).toBeLessThan(demo.sans.length);
      for (const p of demo.phases) expect(p.at).toBeLessThan(demo.sans.length);
    });
  }
});
