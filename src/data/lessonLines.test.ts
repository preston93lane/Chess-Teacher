import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { PATH_LINES, TRACK_LINES } from './lessonLines';
import { allLessons } from './path';
import { LESSONS } from './lessons';
import { diagramPosition } from '../lib/path/run';
import { parseMovetext } from '../lib/chess/pgn';

describe('lesson follow-up lines', () => {
  it('Learn path lines are legal, start with the answer and end on your move', () => {
    for (const [key, line] of Object.entries(PATH_LINES)) {
      const [id, idx] = key.split('#');
      const step = allLessons().find((l) => l.id === id)?.steps[+idx];
      expect(step?.kind, key).toBe('move');
      if (step?.kind !== 'move') continue;
      expect(step.sol).toEqual(line);
      const c = new Chess(diagramPosition(step).fen);
      for (const m of line) expect(() => c.move(m), `${key} ${m}`).not.toThrow();
      expect(line.length % 2, key).toBe(1);
    }
  });
  it('other lesson lines are legal and start with the accepted answer', () => {
    for (const [key, line] of Object.entries(TRACK_LINES)) {
      const [id, idx] = key.split('#');
      const s = LESSONS.find((l) => l.id === id)?.sections[+idx];
      expect(s?.task, key).toBeTruthy();
      expect(s!.task!.accept[0]).toBe(line[0]);
      const c = new Chess(s!.fen);
      if (s!.pgn) for (const m of parseMovetext(s!.pgn).sans) c.move(m.san);
      for (const m of line) expect(() => c.move(m), `${key} ${m}`).not.toThrow();
      expect(line.length % 2, key).toBe(1);
    }
  });
});
