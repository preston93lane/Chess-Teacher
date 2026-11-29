import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronLeft, Crosshair, Database, Eye, Swords } from 'lucide-react';
import { getLesson } from '../data/lessons';
import { ENDGAME_DEMOS } from '../data/endgameDemos';
import type { LessonSection } from '../lib/lessons/types';
import { Chess, type Color } from '../lib/chess/core';
import { parseMovetext } from '../lib/chess/pgn';
import { useApp } from '../lib/store/app';
import { navigate } from '../lib/router';
import { engine } from '../lib/engine/stockfish';
import { lineScore, winPct } from '../lib/coach/eval';
import { authoredArrows, authoredMarks } from '../lib/lesson/annotate';
import { splitBeats } from '../lib/lesson/narration';
import { stopSpeech, useNarration } from '../lib/lesson/speech';
import { Board } from '../components/Board';
import { Rookie } from '../components/Mascot';
import { ActionBar, Say, Stage, StageButton, StageTop } from '../components/lesson/Stage';
import { Practice, dedupeArrows, mergeMarks } from '../components/lesson/Practice';
import { completeBlock, useBlockId } from '../components/BlockBanner';

function sectionPosition(s: LessonSection) {
  const c = new Chess(s.fen);
  let last: [string, string] | null = null;
  if (s.pgn) {
    for (const m of parseMovetext(s.pgn).sans) {
      const mv = c.move(m.san);
      last = [mv.from, mv.to];
    }
  }
  return { fen: c.fen(), last };
}

type Frame =
  | { kind: 'talk'; si: number; text: string; beat: number; beats: number }
  | { kind: 'task'; si: number }
  | { kind: 'end' };

/** A lesson as one narrated sequence: each section's text in short beats, then its task. */
function buildFrames(sections: LessonSection[]): Frame[] {
  const out: Frame[] = [];
  sections.forEach((s, si) => {
    const beats = s.text.flatMap((p) => splitBeats(p));
    beats.forEach((text, beat) => out.push({ kind: 'talk', si, text, beat, beats: beats.length }));
    if (s.task) out.push({ kind: 'task', si });
  });
  out.push({ kind: 'end' });
  return out;
}

/** Buttons offered at the end of a section: watch, drill, play, explore. */
function SectionExtras({ section, fen }: { section: LessonSection; fen: string }) {
  const items: ReactNode[] = [];
  if (section.drill && ENDGAME_DEMOS[section.drill])
    items.push(
      <button key="watch" className="tray-chip" onClick={() => navigate(`/endgames/${section.drill}/watch`)}>
        <Eye size={16} /> Watch Rookie do it
      </button>,
    );
  if (section.drill)
    items.push(
      <button key="drill" className="tray-chip" onClick={() => navigate(`/endgames/${section.drill}`)}>
        <Crosshair size={16} /> Drill it
      </button>,
    );
  if (section.practice)
    items.push(
      <button key="play" className="tray-chip" onClick={() => navigate(`/play?fen=${encodeURIComponent(fen)}&side=${section.practice!.side}`)}>
        <Swords size={16} /> {section.practice.prompt}
      </button>,
    );
  if (section.explore)
    items.push(
      <button key="explore" className="tray-chip" onClick={() => navigate(section.pgn ? `/explorer?moves=${encodeURIComponent(section.pgn)}` : `/explorer?fen=${encodeURIComponent(fen)}`)}>
        <Database size={16} /> Master games
      </button>,
    );
  return items.length ? <div className="tray-row">{items}</div> : null;
}

export function LessonScreen({ id }: { id: string }) {
  const lesson = getLesson(id);
  const solveTask = useApp((s) => s.solveLessonTask);
  const complete = useApp((s) => s.completeLesson);
  const markPlanStep = useApp((s) => s.markPlanStep);
  const blockId = useBlockId();
  const frames = useMemo(() => (lesson ? buildFrames(lesson.sections) : []), [lesson]);
  const [f, setF] = useState(0);
  useEffect(() => () => stopSpeech(), []);

  if (!lesson) {
    return (
      <Stage
        top={<StageTop progress={0} onClose={() => navigate('/train')} />}
        say={<Say toks={[{ kind: 'text', t: 'I can’t find that lesson.' }]} mood="oops" />}
        actions={
          <ActionBar>
            <StageButton onClick={() => navigate('/train')}>Back to training</StageButton>
          </ActionBar>
        }
      />
    );
  }
  const tasks = lesson.sections.filter((s) => s.task).length;
  const frame = frames[f];
  const exit = () => navigate(blockId ? '/program' : '/train');
  const top = <StageTop progress={f / (frames.length - 1)} onClose={exit} label={lesson.title} />;
  const next = () => setF(Math.min(frames.length - 1, f + 1));
  const back = () => setF(Math.max(0, f - 1));

  if (frame.kind === 'end') {
    return (
      <Stage
        top={top}
        say={
          <div className="stage-result">
            <Rookie mood="cheer" size={120} className="rookie-celebrate" />
            <h1>Lesson complete!</h1>
            <p>{lesson.title}</p>
          </div>
        }
        actions={
          <ActionBar>
            <StageButton kind="icon" label="Back" icon={<ChevronLeft size={22} />} onClick={back} />
            <StageButton
              onClick={() => {
                complete(id);
                markPlanStep(`lesson:${id}`);
                completeBlock(blockId);
                exit();
              }}
            >
              Finish
            </StageButton>
          </ActionBar>
        }
      />
    );
  }

  const section = lesson.sections[frame.si];
  if (frame.kind === 'task') {
    return (
      <TaskFrame
        key={`task-${frame.si}`}
        top={top}
        section={section}
        onSolved={() => solveTask(id, String(frame.si), tasks)}
        onDone={next}
      />
    );
  }
  const isLastOfSection = frame.beat === frame.beats - 1 && !section.task;
  return <TalkFrame key={`talk-${f}`} top={top} section={section} frame={frame} title={frame.beat === 0 ? section.title : undefined} onNext={next} onBack={f > 0 ? back : undefined} extras={isLastOfSection} />;
}

function TalkFrame({
  top,
  section,
  frame,
  title,
  onNext,
  onBack,
  extras,
}: {
  top: ReactNode;
  section: LessonSection;
  frame: Extract<Frame, { kind: 'talk' }>;
  title?: string;
  onNext: () => void;
  onBack?: () => void;
  extras: boolean;
}) {
  const pos = useMemo(() => sectionPosition(section), [section]);
  const hasBoard = !!(section.pgn || section.fen);
  const n = useNarration(`lt-${frame.si}-${frame.beat}`, frame.text, [pos.fen]);
  const orientation: Color = section.orientation ?? (section.task ? (pos.fen.split(' ')[1] as Color) : section.practice?.side ?? 'w');
  return (
    <Stage
      top={top}
      say={<Say toks={n.toks} said={n.said} mood={frame.beat === 0 ? 'happy' : 'think'} beat={{ i: frame.beat, n: frame.beats }} onTap={onNext} />}
      board={
        hasBoard ? (
          <Board
            fen={pos.fen}
            orientation={orientation}
            movable={null}
            lastMove={pos.last}
            arrows={dedupeArrows([...authoredArrows(section.arrows), ...n.arrows])}
            marks={mergeMarks(authoredMarks(section.marks).map((m) => ({ ...m, color: m.color === 'focus' ? 'plan' : m.color })), n.marks)}
          />
        ) : undefined
      }
      tray={extras ? <SectionExtras section={section} fen={pos.fen} /> : undefined}
      actions={
        <ActionBar title={title} note={title ? undefined : section.title}>
          {onBack && <StageButton kind="icon" label="Back" icon={<ChevronLeft size={22} />} onClick={onBack} />}
          <StageButton onClick={onNext}>Continue</StageButton>
        </ActionBar>
      }
    />
  );
}

function TaskFrame({ top, section, onSolved, onDone }: { top: ReactNode; section: LessonSection; onSolved: () => void; onDone: () => void }) {
  const pos = useMemo(() => sectionPosition(section), [section]);
  const task = section.task!;
  const turn = pos.fen.split(' ')[1] as Color;
  const sol = task.line?.length ? task.line : [task.accept[0]];
  return (
    <Practice
      top={top}
      start={pos.fen}
      sol={sol}
      orientation={section.orientation ?? turn}
      prompt={task.prompt}
      hint={task.hint}
      explain={task.explain}
      accept={(_c, m, idx) => idx === 0 && task.accept.includes(m.san)}
      judge={async (before, after) => {
        // A different move is fine if the engine rates it as just as good.
        const [mine, top2] = await Promise.all([engine.analyze(after, { depth: 12 }), engine.analyze(before, { depth: 12 })]);
        return winPct(lineScore(top2.lines[0]), turn) - winPct(lineScore(mine.lines[0]), turn) <= 4;
      }}
      onMistake={() => undefined}
      onSolved={onSolved}
      onDone={onDone}
      tray={<SectionExtras section={section} fen={pos.fen} />}
    />
  );
}
