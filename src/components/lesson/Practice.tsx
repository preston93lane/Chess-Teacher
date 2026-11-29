import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Lightbulb } from 'lucide-react';
import { Chess, type Color, type Move } from '../../lib/chess/core';
import { playSound } from '../../lib/sound';
import { annotateMove, type Annotation } from '../../lib/lesson/annotate';
import { beatLimit, splitBeats } from '../../lib/lesson/narration';
import { useNarration } from '../../lib/lesson/speech';
import { useLine } from '../../lib/lesson/useLine';
import { refutation } from '../../lib/lesson/refute';
import type { Mood } from '../../lib/path/types';
import { Board, type Arrow, type Mark } from '../Board';
import { ActionBar, Say, Stage, StageButton } from './Stage';

const PRAISE = ['Nice!', 'Exactly!', 'Great move!', 'You got it!', 'Brilliant!', 'Spot on!'];
const praise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];
const sideName = (c: Color) => (c === 'w' ? 'White' : 'Black');

export function dedupeArrows(list: Arrow[]): Arrow[] {
  const out: Arrow[] = [];
  for (const a of list) if (!out.some((x) => x.from === a.from && x.to === a.to)) out.push(a);
  return out;
}
export function mergeMarks(...lists: Mark[][]): Mark[] {
  const m = new Map<string, Mark>();
  for (const l of lists) for (const x of l) m.set(x.sq, x);
  return [...m.values()];
}

interface Moment {
  text: string;
  mood: Mood;
  lead?: string;
  tag?: string;
  arrows: Arrow[];
  marks: Mark[];
}

/**
 * “Your turn”: find the move (and the follow-up moves of the line), with a
 * two-level hint, the opponent’s answer drawn when you go wrong, and then
 * Rookie explaining why it works on the key position.
 */
export function Practice({
  top,
  crown,
  start,
  sol,
  orientation,
  prompt,
  hint: hintText,
  explain: explainText,
  arrows: shownArrows = [],
  marks: shownMarks = [],
  accept,
  judge,
  onMistake,
  onSolved,
  onDone,
  tray,
}: {
  top: ReactNode;
  crown?: boolean;
  start: string;
  sol: string[];
  orientation?: Color;
  prompt: string;
  hint?: string;
  explain: string;
  /** Arrows and marks shown with the question. */
  arrows?: Arrow[];
  marks?: Mark[];
  accept?: (c: Chess, m: Move, idx: number) => boolean;
  judge?: (fenBefore: string, fenAfter: string, m: Move) => Promise<boolean>;
  onMistake: () => void;
  onSolved?: () => void;
  onDone: () => void;
  /** Extra buttons shown under the board once explained. */
  tray?: ReactNode;
}) {
  const side = start.split(' ')[1] as Color;
  const opp: Color = side === 'w' ? 'b' : 'w';
  const [moment, setMoment] = useState<Moment | null>(null);
  const [hint, setHint] = useState(0);
  const [explain, setExplain] = useState(-1);
  const key = useRef<{ before: string; after: string; move: Move; an: Annotation } | null>(null);
  // Leave room in the bubble for the move and the tactic label shown before the text.
  const k0 = key.current;
  const extra = k0 ? k0.move.san.length + (k0.an.tag?.length ?? 0) + 5 : 0;
  const beats = useMemo(() => splitBeats(explainText, beatLimit() - extra), [explainText, extra]);
  const wrongToken = useRef(0);

  const line = useLine(
    start,
    sol,
    side,
    {
      onRight: (m, before, after, idx) => {
        const an = annotateMove(before, m);
        if (!key.current) key.current = { before, after, move: m, an };
        const more = idx + 1 < sol.length;
        setMoment({ text: an.say ?? (more ? `${praise()} Now watch ${sideName(opp)}’s answer.` : praise()), mood: 'cheer', lead: m.san, tag: an.tag, arrows: an.arrows, marks: an.marks });
      },
      onReply: (m, before, _after, idx) => {
        const an = annotateMove(before, m, { quiet: true });
        const last = idx + 1 >= sol.length;
        setMoment({ text: last ? `${sideName(opp)} answers.` : `${sideName(opp)} answers. Your move again — finish the job.`, mood: 'think', lead: `…${m.san}`, arrows: an.arrows, marks: [] });
      },
      onWrong: (m, _before, after) => {
        onMistake();
        playSound('bad');
        const token = ++wrongToken.current;
        setMoment({ text: 'Not that one — look again.', mood: 'oops', lead: m.san, arrows: [], marks: [] });
        void refutation(after).then((r) => {
          if (!r || token !== wrongToken.current) return;
          setMoment({
            text: `${sideName(opp)} would answer ${r.san}${r.tag && r.tag !== 'Check' ? ` — a ${r.tag.toLowerCase()}` : ''}. Try again.`,
            mood: 'oops',
            lead: m.san,
            arrows: r.arrows,
            marks: r.marks,
          });
        });
      },
      onSolved: () => {
        playSound('good');
        onSolved?.();
        window.setTimeout(() => setExplain(0), 650);
      },
    },
    { accept, judge },
  );

  const explaining = explain >= 0;
  const k = key.current;
  let text = prompt;
  let mood: Mood = 'think';
  let lead: string | undefined;
  let tag: string | undefined;
  if (explaining) {
    text = beats[explain];
    mood = 'cheer';
    lead = k?.move.san;
    tag = k?.an.tag;
  } else if (line.state === 'busy' && !moment) {
    text = 'Let me check that move…';
  } else if (hint >= 2 && line.expected && line.state === 'solving') {
    text = `Play ${line.expected.san} — follow the arrow.`;
  } else if (hint === 1 && line.state === 'solving' && !moment) {
    text = hintText ?? 'Look at the piece I’ve circled. What can it do from here?';
  } else if (moment) {
    ({ text, mood, lead, tag } = moment);
  }
  const fens = explaining && k ? [k.before, k.after, start] : [line.fen, start, ...(k ? [k.before, k.after] : [])];
  const n = useNarration(`practice-${explain}-${lead ?? ''}-${line.wrongs}-${hint}-${line.state === 'busy'}`, text, fens);

  const untouched = !moment && line.idx === (start.split(' ')[1] === side ? 0 : 1);
  const arrows = explaining && k
    ? [...k.an.arrows, ...n.arrows]
    : [
        ...(untouched ? shownArrows : []),
        ...(moment?.arrows ?? []),
        ...(hint >= 2 && line.expected && line.state === 'solving' ? [{ from: line.expected.from, to: line.expected.to, color: 'y' as const }] : []),
        ...n.arrows,
      ];
  const marks = explaining && k ? mergeMarks(k.an.marks, n.marks) : mergeMarks(untouched ? shownMarks : [], moment?.marks ?? [], n.marks);
  const lastBeat = explain + 1 >= beats.length;
  const next = () => (!lastBeat ? setExplain(explain + 1) : onDone());

  return (
    <Stage
      top={top}
      boardClass={line.state === 'wrong' ? 'is-wrong' : line.state === 'solved' ? 'is-right' : ''}
      say={<Say toks={n.toks} said={n.said} mood={mood} lead={lead} tag={tag} crown={crown} beat={explaining ? { i: explain, n: beats.length } : undefined} onTap={explaining ? next : undefined} />}
      board={
        <Board
          fen={explaining && k ? k.after : line.fen}
          orientation={orientation ?? side}
          movable={line.state === 'solving' ? side : null}
          onMove={line.onMove}
          lastMove={explaining && k ? [k.move.from, k.move.to] : line.last}
          arrows={dedupeArrows(arrows)}
          marks={marks}
          hintSquares={hint >= 1 && line.expected && line.state === 'solving' ? [line.expected.from] : undefined}
        />
      }
      tray={explaining && lastBeat ? tray : undefined}
      actions={
        explaining ? (
          <ActionBar tone="good" title={explain === 0 ? 'Solved' : 'Why it works'}>
            <StageButton onClick={next}>{lastBeat ? 'Continue' : 'Next'}</StageButton>
          </ActionBar>
        ) : (
          <ActionBar
            turn={line.state === 'solved' ? undefined : side}
            note={sol.length > 1 ? `${sideName(side)} to move, ${Math.ceil(sol.length / 2)} moves to play` : `${sideName(side)} to move, one move wins it`}
          >
            <StageButton
              kind="quiet"
              icon={<Lightbulb size={18} />}
              disabled={line.state !== 'solving' || hint >= 2}
              onClick={() => {
                if (hint === 0) onMistake();
                setMoment(null);
                setHint(Math.min(2, hint + 1));
              }}
            >
              {hint === 0 ? 'Hint' : 'Show me'}
            </StageButton>
          </ActionBar>
        )
      }
    />
  );
}
