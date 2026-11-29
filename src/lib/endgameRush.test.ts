import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { RUSH_POSITIONS, difficulty, flipColors, pickRush, rushPoints } from './endgameRush';

describe('Endgame Rush', () => {
  it('has a pool of legal positions with par, from every material', () => {
    expect(RUSH_POSITIONS.length).toBeGreaterThan(150);
    for (const p of RUSH_POSITIONS) {
      const c = new Chess(p.fen);
      expect(c.isGameOver(), p.fen).toBe(false);
      expect(p.par).toBeGreaterThanOrEqual(1);
      const f = new Chess(flipColors(p.fen));
      expect(f.turn()).toBe('b');
      expect(f.moves().length).toBe(c.moves().length);
    }
    expect(new Set(RUSH_POSITIONS.map((p) => p.mat)).size).toBe(6);
  });

  it('scores par and near-par mates', () => {
    expect(rushPoints(3, 3).points).toBe(200);
    expect(rushPoints(4, 3).points).toBe(150);
    expect(rushPoints(5, 3).points).toBe(125);
    expect(rushPoints(9, 3).points).toBe(100);
  });

  it('gets harder as the run goes on', () => {
    const seen = new Set<string>();
    const a = [0, 1, 2].map((i) => difficulty(pickRush(i, seen, () => 0.5)!));
    const b = [20, 21, 22].map((i) => difficulty(pickRush(i, seen, () => 0.5)!));
    expect(Math.max(...a)).toBeLessThan(Math.min(...b));
  });
});
