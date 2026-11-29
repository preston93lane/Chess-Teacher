import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from '../chess/core';
import { soundForSan } from '../sound';
import { sameSan } from '../path/run';

export type LineState = 'solving' | 'busy' | 'wrong' | 'solved';

export interface LineEvents {
  /** A right move by the player. `idx` is its index in the line. */
  onRight?: (m: Move, fenBefore: string, fenAfter: string, idx: number) => void;
  /** The scripted reply was played. */
  onReply?: (m: Move, fenBefore: string, fenAfter: string, idx: number) => void;
  onWrong?: (m: Move, fenBefore: string, fenAfter: string) => void;
  onSolved?: () => void;
}

/**
 * A scripted line where the player plays one side: right moves are answered
 * automatically, wrong ones are shown briefly and taken back.
 * `accept` can end the task early on an alternative first move.
 */
export function useLine(
  startFen: string,
  sans: string[],
  side: Color,
  ev: LineEvents,
  opts: {
    accept?: (c: Chess, m: Move, idx: number) => boolean;
    /** Ask (e.g. the engine) whether an unexpected first move is just as good. */
    judge?: (fenBefore: string, fenAfter: string, m: Move) => Promise<boolean>;
    replyDelay?: number;
    wrongDelay?: number;
  } = {},
) {
  const [fen, setFen] = useState(startFen);
  const [idx, setIdx] = useState(0);
  const [last, setLast] = useState<[string, string] | null>(null);
  const [state, setState] = useState<LineState>('solving');
  const [wrongs, setWrongs] = useState(0);
  const evRef = useRef(ev);
  evRef.current = ev;
  const fenRef = useRef(startFen);
  fenRef.current = fen;
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const play = (from: string, i: number) => {
    const c = new Chess(from);
    const m = c.move(sans[i]);
    soundForSan(m.san);
    setFen(c.fen());
    setLast([m.from, m.to]);
    evRef.current.onReply?.(m, from, c.fen(), i);
    return c.fen();
  };

  // The line starts with the other side's move: play it.
  useEffect(() => {
    if (startFen.split(' ')[1] !== side && sans.length) {
      setState('busy');
      later(() => {
        play(startFen, 0);
        setIdx(1);
        setState('solving');
      }, 700);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const solveAlt = (m: Move, before: string, after: string) => {
    evRef.current.onRight?.(m, before, after, idx);
    setIdx(idx + 1);
    setState('solved');
    evRef.current.onSolved?.();
  };

  const onMove = (mv: { from: Square; to: Square; promotion?: PieceSymbol }) => {
    if (state !== 'solving') return;
    const before = fenRef.current;
    const c = new Chess(before);
    let m: Move;
    try {
      m = c.move(mv);
    } catch {
      return;
    }
    soundForSan(m.san);
    setFen(c.fen());
    setLast([m.from, m.to]);
    const expected = sans[idx];
    const right = sameSan(m.san, expected);
    const alt = !right && (opts.accept?.(c, m, idx) ?? false);
    if (right || alt) {
      evRef.current.onRight?.(m, before, c.fen(), idx);
      const nextIdx = idx + 1;
      if (alt || nextIdx >= sans.length) {
        setIdx(nextIdx);
        setState('solved');
        evRef.current.onSolved?.();
        return;
      }
      setState('busy');
      later(() => {
        play(c.fen(), nextIdx);
        if (nextIdx + 1 >= sans.length) {
          setIdx(nextIdx + 1);
          setState('solved');
          evRef.current.onSolved?.();
        } else {
          setIdx(nextIdx + 1);
          setState('solving');
        }
      }, opts.replyDelay ?? 1100);
    } else {
      const wrong = () => {
        setWrongs((w) => w + 1);
        setState('wrong');
        evRef.current.onWrong?.(m, before, c.fen());
        later(() => {
          setFen(before);
          setLast(null);
          setState('solving');
        }, opts.wrongDelay ?? 1700);
      };
      if (opts.judge && idx === 0) {
        setState('busy');
        void opts.judge(before, c.fen(), m).then((ok) => (ok ? solveAlt(m, before, c.fen()) : wrong())).catch(wrong);
      } else wrong();
    }
  };

  const expected = useMemo(() => {
    if (idx >= sans.length) return null;
    try {
      const m = new Chess(fen).move(sans[idx]);
      return { from: m.from, to: m.to, san: m.san, piece: m.piece };
    } catch {
      return null;
    }
  }, [fen, idx, sans]);

  return { fen, last, idx, state, wrongs, onMove, expected };
}
