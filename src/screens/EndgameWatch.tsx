import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { Chess, type Color } from '../lib/chess/core';
import { navigate } from '../lib/router';
import { soundForSan } from '../lib/sound';
import { getDrill } from '../data/endgames';
import { ENDGAME_DEMOS } from '../data/endgameDemos';
import { cutoffSquares, isBoxDrill, kingBox, whyMove } from '../lib/endgameCoach';
import { CutoffToggle, useCutoff } from '../components/CutoffToggle';
import { Board, type Mark } from '../components/Board';
import { RookieSays } from '../components/Mascot';
import { Button } from '../components/ui';
import type { Mood } from '../lib/path/types';

/** Rookie plays an endgame technique through, move by move, explaining each step. */
export function EndgameWatch({ id }: { id: string }) {
  const drill = getDrill(id);
  const demo = ENDGAME_DEMOS[id];
  const [idx, setIdx] = useState(0);
  const [auto, setAuto] = useState(false);
  const cutoff = useCutoff();
  const plies = useMemo(() => {
    if (!drill || !demo) return [];
    const c = new Chess(drill.fen);
    return demo.sans.map((san) => {
      const before = c.fen();
      const m = c.move(san);
      return { san: m.san, from: m.from, to: m.to, color: m.color as Color, before, after: c.fen() };
    });
  }, [drill, demo]);

  useEffect(() => {
    if (!auto) return;
    if (idx >= plies.length) {
      setAuto(false);
      return;
    }
    const t = setTimeout(() => step(1), idx === 0 ? 600 : 2200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, idx, plies.length]);

  if (!drill || !demo) {
    return (
      <div className="pl">
        <p className="muted">No demonstration for this drill yet.</p>
        <Button onClick={() => navigate(`/endgames/${id}`)}>Go to the drill</Button>
      </div>
    );
  }

  function step(d: number) {
    const n = Math.max(0, Math.min(plies.length, idx + d));
    if (n > idx) soundForSan(plies[n - 1].san);
    setIdx(n);
  }

  const cur = idx > 0 ? plies[idx - 1] : null;
  const fen = cur ? cur.after : drill.fen;
  const them: Color = drill.side === 'w' ? 'b' : 'w';
  const showBox = isBoxDrill(id);
  const box = showBox ? kingBox(fen, them) : [];
  const marks: Mark[] = [...(cutoff ? cutoffSquares(fen, drill.side).map((sq) => ({ sq, color: 'cut' as const })) : []), ...box.map((sq) => ({ sq, color: 'box' as const }))];
  const end = idx >= plies.length;
  const label = (i: number) => {
    const p = plies[i];
    const [, turn, , , , num] = p.before.split(' ');
    return turn === 'w' ? `${num}.${p.san}` : `${num}…${p.san}`;
  };
  const phase = [...(demo.phases ?? [])].reverse().find((p) => p.at <= Math.max(0, idx - 1));
  let text: string;
  let mood: Mood = 'think';
  if (idx === 0) {
    text = demo.intro;
    mood = 'wave';
  } else if (end && demo.outro) {
    text = `${demo.notes[idx - 1] ? demo.notes[idx - 1] + ' ' : ''}${demo.outro}`;
    mood = 'cheer';
  } else {
    const note = demo.notes[idx - 1];
    if (note) text = note;
    else if (cur!.color === drill.side) text = whyMove(drill, cur!.before, cur!.san);
    else text = showBox ? `The king runs where it can. It has ${box.length} square${box.length === 1 ? '' : 's'} left.` : 'Their best defence.';
    if (cur!.san.includes('#')) mood = 'cheer';
  }

  return (
    <div className="pl eg-watch">
      <div className="pl-top">
        <button className="pl-close" aria-label="Close" onClick={() => navigate(`/endgames/${id}`)}>
          <X size={24} />
        </button>
        <div className="pl-progress">
          <span style={{ width: `${Math.max(4, (idx / Math.max(1, plies.length)) * 100)}%` }} />
        </div>
      </div>
      <div className="eg-watch-head">
        <span className="ls-kicker">Watch Rookie · {drill.title}</span>
        <div className="eg-watch-row">
          <b>{phase?.title ?? ''}</b>
          <CutoffToggle />
        </div>
      </div>
      <RookieSays mood={mood} fixed>
        <p className="pl-text">
          {cur && <b>{label(idx - 1)} </b>}
          {text}
        </p>
      </RookieSays>
      <div className="pl-board">
        <Board fen={fen} orientation={drill.side} movable={null} lastMove={cur ? [cur.from, cur.to] : null} marks={marks} />
      </div>
      <div className="eg-watch-legend">
        <span>
          {cutoff && <><span className="eg-cut-swatch" /> covered by your pieces </>}
          {showBox && <><span className="eg-box-swatch" /> the king’s box{box.length ? ` (${box.length})` : ''}</>}
        </span>
      </div>
      <div className="pl-moves" aria-label="Moves">
        {plies.map((_, i) => (
          <button key={i} className={`pl-move${i === idx - 1 ? ' is-on' : ''}${i >= idx ? ' is-ahead' : ''}${demo.notes[i] ? ' has-note' : ''}`} onClick={() => setIdx(i + 1)}>
            {label(i)}
          </button>
        ))}
      </div>
      {createPortal(
        <div className="pl-foot is-info">
          <div className="pl-foot-inner">
            <div className="pl-foot-actions">
              <Button variant="secondary" size="lg" onClick={() => step(-1)} disabled={idx === 0} aria-label="Back">
                <ChevronLeft size={20} />
              </Button>
              <Button variant="secondary" size="lg" onClick={() => setAuto(!auto)} aria-label={auto ? 'Pause' : 'Play through'}>
                {auto ? <Pause size={20} /> : <Play size={20} />}
              </Button>
              {end ? (
                <Button size="lg" className="pl-foot-btn" onClick={() => navigate(`/endgames/${id}`)}>
                  Now you try
                </Button>
              ) : (
                <Button size="lg" className="pl-foot-btn" onClick={() => step(1)} icon={<ChevronRight size={18} />}>
                  {idx === 0 ? 'Start' : 'Next move'}
                </Button>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
