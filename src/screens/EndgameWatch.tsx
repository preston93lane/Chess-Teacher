import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Pause, Play } from 'lucide-react';
import { Chess, type Color } from '../lib/chess/core';
import { navigate } from '../lib/router';
import { soundForSan } from '../lib/sound';
import { getDrill } from '../data/endgames';
import { ENDGAME_DEMOS } from '../data/endgameDemos';
import { cutoffSquares, isBoxDrill, kingBox, whyMove } from '../lib/endgameCoach';
import { annotateMove } from '../lib/lesson/annotate';
import { stopSpeech, useNarration } from '../lib/lesson/speech';
import { CutoffToggle, useCutoff } from '../components/CutoffToggle';
import { Board, type Mark } from '../components/Board';
import { ActionBar, Say, Stage, StageButton, StageTop } from '../components/lesson/Stage';
import { dedupeArrows, mergeMarks } from '../components/lesson/Practice';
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
  const strip = useRef<HTMLDivElement | null>(null);
  useEffect(() => () => stopSpeech(), []);

  const cur = idx > 0 ? plies[idx - 1] : null;
  const fen = cur ? cur.after : drill?.fen ?? '';
  const them: Color = drill?.side === 'w' ? 'b' : 'w';
  const showBox = isBoxDrill(id);
  const box = showBox && fen ? kingBox(fen, them) : [];
  const end = idx >= plies.length;
  let text = '';
  let mood: Mood = 'think';
  if (drill && demo) {
    if (idx === 0) {
      text = demo.intro;
      mood = 'wave';
    } else {
      const note = demo.notes[idx - 1];
      if (note) text = note;
      else if (cur!.color === drill.side) text = whyMove(drill, cur!.before, cur!.san);
      else text = showBox ? `The king runs where it can. It has ${box.length} square${box.length === 1 ? '' : 's'} left.` : 'Their best defence.';
      if (end && demo.outro) {
        text = `${text} ${demo.outro}`;
        mood = 'cheer';
      }
      if (cur!.san.includes('#')) mood = 'cheer';
    }
  }
  const label = (i: number) => {
    const p = plies[i];
    const [, turn, , , , num] = p.before.split(' ');
    return turn === 'w' ? `${num}.${p.san}` : `${num}…${p.san}`;
  };
  const n = useNarration(`watch-${idx}`, text, cur ? [cur.before, cur.after] : [fen]);
  const spoken = n.said >= n.toks.length;

  // Play through: next move once Rookie has finished talking.
  useEffect(() => {
    if (!auto) return;
    if (end) {
      setAuto(false);
      return;
    }
    if (!spoken) return;
    const t = setTimeout(() => step(1), idx === 0 ? 700 : 1300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, idx, spoken, end]);

  useEffect(() => {
    const s = strip.current;
    const on = s?.querySelector<HTMLElement>('.is-on');
    if (s && on) s.scrollTo({ left: on.offsetLeft - s.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth' });
  }, [idx]);

  const top = <StageTop progress={idx / Math.max(1, plies.length)} onClose={() => navigate(`/endgames/${id}`)} label={drill ? `Watch Rookie: ${drill.title}` : undefined} right={<CutoffToggle compact />} />;
  if (!drill || !demo) {
    return (
      <Stage
        top={top}
        say={<Say toks={[{ kind: 'text', t: 'There’s no demonstration for this drill yet.' }]} mood="oops" />}
        actions={
          <ActionBar>
            <StageButton onClick={() => navigate(`/endgames/${id}`)}>Go to the drill</StageButton>
          </ActionBar>
        }
      />
    );
  }

  function step(d: number) {
    const k = Math.max(0, Math.min(plies.length, idx + d));
    if (k > idx) soundForSan(plies[k - 1].san);
    setIdx(k);
  }

  const an = cur ? annotateMove(cur.before, cur.san) : null;
  const marks: Mark[] = mergeMarks(
    cutoff ? cutoffSquares(fen, drill.side).map((sq) => ({ sq, color: 'cut' as const })) : [],
    box.map((sq) => ({ sq, color: 'box' as const })),
    n.marks,
  );
  const phase = [...demo.phases].reverse().find((p) => p.at <= Math.max(0, idx - 1));

  return (
    <Stage
      top={top}
      say={<Say toks={n.toks} said={n.said} mood={mood} lead={cur ? label(idx - 1) : undefined} tag={an?.tag && an.tag !== 'Check' ? an.tag : undefined} onTap={() => (end ? navigate(`/endgames/${id}`) : step(1))} />}
      board={<Board fen={fen} orientation={drill.side} movable={null} lastMove={cur ? [cur.from, cur.to] : null} marks={marks} arrows={dedupeArrows([...(an?.arrows ?? []), ...n.arrows])} />}
      tray={
        <>
        <span className="tray-phase">{phase?.title ?? drill.title}</span>
        <div className="tray-moves" ref={strip} aria-label="Moves">
          {plies.map((_, i) => (
            <button key={i} className={`tray-move${i === idx - 1 ? ' is-on' : ''}${i >= idx ? ' is-ahead' : ''}${demo.notes[i] ? ' has-note' : ''}`} onClick={() => setIdx(i + 1)}>
              {label(i)}
            </button>
          ))}
        </div>
        </>
      }
      actions={
        <ActionBar>
          <StageButton kind="icon" label="Back" icon={<ChevronLeft size={22} />} onClick={() => step(-1)} disabled={idx === 0} />
          <StageButton kind="icon" label={auto ? 'Pause' : 'Play through'} icon={auto ? <Pause size={20} /> : <Play size={20} />} onClick={() => setAuto(!auto)} />
          {end ? <StageButton onClick={() => navigate(`/endgames/${id}`)}>Now you try</StageButton> : <StageButton onClick={() => step(1)}>{idx === 0 ? 'Start' : 'Next'}</StageButton>}
        </ActionBar>
      }
    />
  );
}
