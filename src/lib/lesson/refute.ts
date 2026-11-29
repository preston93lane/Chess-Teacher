import { Chess, type Square, type PieceSymbol } from '../chess/core';
import { engine } from '../engine/stockfish';
import { annotateMove, type Annotation } from './annotate';

export interface Refutation extends Annotation {
  san: string;
  from: string;
  to: string;
}

/** The opponent's best answer to a wrong move, with what it does. Gives up after `ms`. */
export async function refutation(fenAfter: string, ms = 1200): Promise<Refutation | null> {
  const c = new Chess(fenAfter);
  if (c.isGameOver()) return null;
  try {
    const res = await Promise.race([
      engine.analyze(fenAfter, { depth: 11, multipv: 1 }),
      new Promise<null>((r) => setTimeout(() => r(null), ms)),
    ]);
    const uci = res?.lines[0]?.pv[0];
    if (!uci) return null;
    const m = c.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: (uci[4] as PieceSymbol) || undefined });
    const a = annotateMove(fenAfter, m.san);
    // Draw the reply in coral: it's the threat you missed.
    return { ...a, arrows: a.arrows.map((x) => ({ ...x, color: 'r' })), san: m.san, from: m.from, to: m.to };
  } catch {
    return null;
  }
}
