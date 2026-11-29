import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, Lightbulb, Star, Zap } from 'lucide-react';
import { Chess, type Color } from '../lib/chess/core';
import { useApp } from '../lib/store/app';
import { describeMove } from '../lib/coach/explain';
import { navigate } from '../lib/router';
import { playSound, soundForSan } from '../lib/sound';
import { loadPuzzles, pickPuzzle, puzzleStart, type Puzzle } from '../lib/puzzles';
import { getOpening, parseLine } from '../lib/openings/book';
import { myKeys } from '../lib/repTrainer';
import { buildPath, findNode, type PathNode } from '../lib/path/plan';
import { diagramPosition, parseLineSteps, sameSan } from '../lib/path/run';
import type { ChoiceStep, LineStep, Mood, MoveStep, PlayLineStep, PuzzleStep, SayStep, Step } from '../lib/path/types';
import { annotateMove, authoredArrows, authoredMarks } from '../lib/lesson/annotate';
import { beatLimit, splitBeats } from '../lib/lesson/narration';
import { useNarration, stopSpeech } from '../lib/lesson/speech';
import { useLine } from '../lib/lesson/useLine';
import { puzzleCoachLine } from '../lib/lesson/puzzleCoach';
import { Board, type Arrow, type Mark } from '../components/Board';
import { Practice } from '../components/lesson/Practice';
import { PuzzleSolver } from '../components/PuzzleSolver';
import { Rookie } from '../components/Mascot';
import { Button } from '../components/ui';
import { ActionBar, Say, Stage, StageButton, StageTop } from '../components/lesson/Stage';

const PRAISE = ['Nice!', 'Exactly!', 'Great move!', 'You got it!', 'Brilliant!', 'Spot on!'];
const praise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];
const sideName = (c: Color) => (c === 'w' ? 'White' : 'Black');

interface StepProps<S extends Step> {
  step: S;
  node: PathNode;
  onDone: () => void;
  onMistake: () => void;
  onPuzzle?: (ok: boolean) => void;
}

/** The top bar and crown are the same for every step of a lesson. */
const LessonCtx = createContext<{ top: ReactNode; crown: boolean }>({ top: null, crown: false });

function hasBoard(d: { fen?: string; pgn?: string; arrows?: string[]; marks?: string[] }) {
  return !!(d.fen || d.pgn || d.arrows?.length || d.marks?.length);
}

function dedupeArrows(list: Arrow[]): Arrow[] {
  const out: Arrow[] = [];
  for (const a of list) if (!out.some((x) => x.from === a.from && x.to === a.to)) out.push(a);
  return out;
}
function mergeMarks(...lists: Mark[][]): Mark[] {
  const m = new Map<string, Mark>();
  for (const l of lists) for (const x of l) m.set(x.sq, x);
  return [...m.values()];
}

/* ---------- Talk: Rookie explains, beat by beat ---------- */

function TalkView({ step, onDone }: StepProps<SayStep>) {
  const { top, crown } = useContext(LessonCtx);
  const beats = useMemo(() => splitBeats(step.text), [step.text]);
  const [b, setB] = useState(0);
  const pos = useMemo(() => (hasBoard(step) ? diagramPosition(step) : null), [step]);
  const n = useNarration(`talk-${b}`, beats[b], pos ? [pos.fen] : []);
  const next = () => (b + 1 < beats.length ? setB(b + 1) : onDone());
  return (
    <Stage
      top={top}
      say={<Say toks={n.toks} said={n.said} mood={step.mood ?? 'happy'} beat={{ i: b, n: beats.length }} onTap={next} crown={crown} />}
      board={
        pos ? (
          <Board
            fen={pos.fen}
            orientation={step.orientation ?? 'w'}
            movable={null}
            lastMove={pos.last}
            arrows={dedupeArrows([...authoredArrows(step.arrows), ...n.arrows])}
            marks={mergeMarks(authoredMarks(step.marks), n.marks)}
          />
        ) : undefined
      }
      actions={
        <ActionBar>
          {b > 0 && <StageButton kind="icon" label="Back" icon={<ChevronLeft size={22} />} onClick={() => setB(b - 1)} />}
          <StageButton onClick={next}>Continue</StageButton>
        </ActionBar>
      }
    />
  );
}

/* ---------- Walk: Rookie plays a line, explaining each move ---------- */

/** What a move does, in plain words, for moves the lesson doesn't comment on. */
function describe(fenBefore: string, san: string): string {
  try {
    const m = new Chess(fenBefore).move(san);
    return describeMove(fenBefore, m)[0] ?? '';
  } catch {
    return '';
  }
}

interface WalkFrame {
  fen: string;
  last: [string, string] | null;
  arrows: Arrow[];
  marks: Mark[];
  tag?: string;
  text: string;
  lead?: string;
  ply: number;
  fens: string[];
}

function WalkView({ step, onDone }: StepProps<LineStep>) {
  const { top, crown } = useContext(LessonCtx);
  const { frames, labels } = useMemo(() => {
    const pos = diagramPosition(step);
    const plies = parseLineSteps(step);
    const fr: WalkFrame[] = [];
    for (const t of splitBeats(step.text)) fr.push({ fen: pos.fen, last: pos.last, arrows: authoredArrows(step.arrows), marks: authoredMarks(step.marks), text: t, ply: -1, fens: [pos.fen] });
    const lab = plies.map((p) => {
      const [, turn, , , , num] = p.fenBefore.split(' ');
      return turn === 'w' ? `${num}.${p.san}` : `${num}…${p.san}`;
    });
    plies.forEach((p, i) => {
      const an = annotateMove(p.fenBefore, p.san);
      const beats = p.comment ? splitBeats(p.comment) : [an.say ?? describe(p.fenBefore, p.san)];
      beats.forEach((t) => fr.push({ fen: p.fenAfter, last: [p.from, p.to], arrows: an.arrows, marks: an.marks, tag: an.tag, text: t, lead: lab[i], ply: i, fens: [p.fenAfter, p.fenBefore] }));
    });
    return { frames: fr, labels: lab };
  }, [step]);
  const [f, setF] = useState(0);
  const frame = frames[f];
  const n = useNarration(`walk-${f}`, frame.text, frame.fens);
  const go = (to: number) => {
    const t = Math.max(0, Math.min(frames.length - 1, to));
    if (frames[t].ply !== frame.ply && frames[t].ply >= 0 && t > f) soundForSan(labels[frames[t].ply].replace(/^\d+(\.|…)/, ''));
    setF(t);
  };
  const end = f >= frames.length - 1;
  const moves = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    // Scroll only the strip (scrollIntoView would also shift the fixed stage).
    const strip = moves.current;
    const on = strip?.querySelector<HTMLElement>('.is-on');
    if (strip && on) strip.scrollTo({ left: on.offsetLeft - strip.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth' });
  }, [frame.ply]);
  return (
    <Stage
      top={top}
      say={<Say toks={n.toks} said={n.said} mood={frame.tag ? 'wow' : frame.ply < 0 ? 'happy' : 'think'} lead={frame.lead} tag={frame.tag} onTap={() => (end ? onDone() : go(f + 1))} crown={crown} />}
      board={
        <Board
          fen={frame.fen}
          orientation={step.orientation ?? 'w'}
          movable={null}
          lastMove={frame.last}
          arrows={dedupeArrows([...frame.arrows, ...n.arrows])}
          marks={mergeMarks(frame.marks, n.marks)}
        />
      }
      tray={
        <div className="tray-moves" ref={moves} aria-label="Moves">
          {labels.map((l, i) => (
            <button
              key={i}
              className={`tray-move${i === frame.ply ? ' is-on' : ''}${i > frame.ply ? ' is-ahead' : ''}`}
              onClick={() => go(frames.findIndex((x) => x.ply === i))}
            >
              {l}
            </button>
          ))}
        </div>
      }
      actions={
        <ActionBar>
          <StageButton kind="icon" label="Back" icon={<ChevronLeft size={22} />} onClick={() => go(f - 1)} disabled={f === 0} />
          <StageButton onClick={() => (end ? onDone() : go(f + 1))}>{end ? 'Continue' : frame.ply < 0 && frames[f + 1]?.ply === 0 ? 'Play the first move' : 'Next'}</StageButton>
        </ActionBar>
      }
    />
  );
}

/* ---------- Your turn: find the move(s), then hear why ---------- */

function TaskView({ step, onDone, onMistake }: StepProps<MoveStep>) {
  const { top, crown } = useContext(LessonCtx);
  const start = useMemo(() => diagramPosition(step).fen, [step]);
  return (
    <Practice
      top={top}
      crown={crown}
      start={start}
      sol={step.sol}
      orientation={step.orientation}
      prompt={step.text}
      hint={step.hint}
      explain={step.explain}
      arrows={authoredArrows(step.arrows)}
      marks={authoredMarks(step.marks)}
      accept={(c, m, idx) => idx === 0 && (!!step.accept?.some((a) => sameSan(a, m.san)) || (step.goal === 'check' && c.inCheck()) || (step.goal === 'mate' && c.isCheckmate()))}
      onMistake={onMistake}
      onDone={onDone}
    />
  );
}

/* ---------- Multiple choice ---------- */

function ChoiceView({ step, onDone, onMistake }: StepProps<ChoiceStep>) {
  const { top, crown } = useContext(LessonCtx);
  const [picked, setPicked] = useState<number | null>(null);
  const [b, setB] = useState(0);
  const beats = useMemo(() => splitBeats(step.explain), [step.explain]);
  const pos = useMemo(() => (hasBoard(step) ? diagramPosition(step) : null), [step]);
  const ok = picked === step.answer;
  const text = picked === null ? step.text : beats[b];
  const n = useNarration(`choice-${picked}-${b}`, text, pos ? [pos.fen] : []);
  const pick = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === step.answer) playSound('good');
    else {
      playSound('bad');
      onMistake();
    }
  };
  const next = () => (b + 1 < beats.length ? setB(b + 1) : onDone());
  return (
    <Stage
      top={top}
      say={<Say toks={n.toks} said={n.said} mood={picked === null ? 'think' : ok ? 'cheer' : 'oops'} crown={crown} beat={picked !== null ? { i: b, n: beats.length } : undefined} onTap={picked !== null ? next : undefined} />}
      board={
        pos ? (
          <Board
            fen={pos.fen}
            orientation={step.orientation ?? 'w'}
            movable={null}
            lastMove={pos.last}
            arrows={dedupeArrows([...authoredArrows(step.arrows), ...n.arrows])}
            marks={mergeMarks(authoredMarks(step.marks), n.marks)}
          />
        ) : undefined
      }
      tray={
        <div className="tray-options" role="list">
          {step.options.map((o, i) => (
            <button
              key={i}
              role="listitem"
              className={`tray-option${picked !== null && i === step.answer ? ' is-right' : ''}${picked === i && !ok ? ' is-wrong' : ''}`}
              onClick={() => pick(i)}
              disabled={picked !== null}
            >
              <kbd>{String.fromCharCode(65 + i)}</kbd>
              {o}
            </button>
          ))}
        </div>
      }
      actions={
        picked === null ? (
          <ActionBar note="Pick an answer" />
        ) : (
          <ActionBar tone={ok ? 'good' : 'bad'} title={ok ? praise() : 'Not quite'}>
            <StageButton onClick={next}>{b + 1 < beats.length ? 'Next' : 'Continue'}</StageButton>
          </ActionBar>
        )
      }
    />
  );
}

/* ---------- Puzzles from real games ---------- */

function PuzzlesView({ step, node, onDone, onMistake, onPuzzle }: StepProps<PuzzleStep>) {
  const { top, crown } = useContext(LessonCtx);
  const stats = useApp((s) => s.puzzles);
  const record = useApp((s) => s.recordPuzzle);
  const [list, setList] = useState<Puzzle[] | null>(null);
  const [k, setK] = useState(0);
  const [result, setResult] = useState<boolean | null>(null);
  const [results, setResults] = useState<boolean[]>([]);
  const [hint, setHint] = useState(false);
  const [pb, setPb] = useState(0);

  useEffect(() => {
    let live = true;
    void loadPuzzles().then((all) => {
      if (!live) return;
      const [lo, hi] = [step.min ?? node.level.band[0], step.max ?? node.level.band[1]];
      const base = (p: Puzzle) =>
        (!step.themes.length || step.themes.some((t) => p.themes.includes(t))) && (step.need ?? []).every((t) => p.themes.includes(t)) && (!step.opening || p.opening === step.opening);
      const sided = (p: Puzzle) => base(p) && p.side === step.side;
      const filter = step.side && all.filter(sided).length >= step.count * 3 ? sided : base;
      const target = stats.attempts >= 15 ? Math.min(hi, Math.max(lo, stats.rating)) : Math.round(lo + (hi - lo) * 0.35);
      const seen = new Set(stats.seen);
      const out: Puzzle[] = [];
      for (let i = 0; i < step.count; i++) {
        const p = pickPuzzle(all, { rating: target, seen, filter, spread: 150 });
        if (!p) break;
        seen.add(p.id);
        out.push(p);
      }
      setList(out);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const p = list?.[k];
  const review = useMemo(() => {
    if (!p) return null;
    const s = puzzleStart(p);
    const c = new Chess(s.fen);
    const u = p.moves[1];
    const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
    return { start: s, after: c.fen(), move: m, an: annotateMove(s.fen, m), coach: puzzleCoachLine(p) };
  }, [p]);

  const after = useMemo(() => (review ? splitBeats(review.coach || 'That’s the one.', beatLimit() - review.move.san.length - (review.an.tag?.length ?? 0) - 5) : []), [review]);
  let text = '';
  if (!list) text = 'Finding puzzles for you…';
  else if (!p) text = 'I couldn’t find puzzles for this one. Let’s keep going!';
  else if (result === null) text = k === 0 ? step.text : 'Find the best move.';
  else text = after[pb] ?? '';
  const n = useNarration(`pz-${k}-${result}-${pb}`, text, review ? [review.start.fen, review.after] : []);

  if (!list || !p || !review) {
    return (
      <Stage
        top={top}
        say={<Say toks={n.toks} said={n.said} mood={list ? 'oops' : 'think'} crown={crown} />}
        actions={<ActionBar>{list && <StageButton onClick={onDone}>Continue</StageButton>}</ActionBar>}
      />
    );
  }
  const next = () => {
    if (pb + 1 < after.length) return setPb(pb + 1);
    if (k + 1 >= list.length) onDone();
    else {
      setK(k + 1);
      setResult(null);
      setHint(false);
      setPb(0);
    }
  };
  return (
    <Stage
      top={top}
      boardClass={result === false ? 'is-wrong' : result ? 'is-right' : ''}
      say={
        <Say
          toks={n.toks}
          said={n.said}
          mood={result === null ? 'think' : result ? 'cheer' : 'oops'}
          crown={crown}
          lead={result !== null ? review.move.san : undefined}
          tag={result !== null ? review.an.tag : undefined}
          beat={result !== null ? { i: pb, n: after.length } : undefined}
          onTap={result !== null ? next : undefined}
        />
      }
      board={
        result === true ? (
          <Board fen={review.after} orientation={review.start.side} movable={null} lastMove={[review.move.from, review.move.to]} arrows={dedupeArrows([...review.an.arrows, ...n.arrows])} marks={mergeMarks(review.an.marks, n.marks)} />
        ) : (
          <>
            <PuzzleSolver
              key={p.id}
              puzzle={p}
              hint={hint}
              showSolution={result === false}
              onResult={(r) => {
                setResult(r.ok);
                setResults((x) => [...x, r.ok]);
                if (!r.ok) onMistake();
                onPuzzle?.(r.ok);
                record({ id: p.id, puzzleRating: p.rating, ok: r.ok, rated: false, themes: p.themes });
              }}
            />
          </>
        )
      }
      tray={
        <div className="tray-dots" aria-label={`Puzzle ${k + 1} of ${list.length}`}>
          {list.map((x, i) => (
            <i key={x.id} className={`${i < results.length ? (results[i] ? 'is-done' : 'is-miss') : ''}${i === k ? ' is-on' : ''}`} />
          ))}
          <span>Rated {p.rating}</span>
        </div>
      }
      actions={
        result === null ? (
          <ActionBar turn={review.start.side} note={`${sideName(review.start.side)} to move, from a real game`}>
            <StageButton
              kind="quiet"
              icon={<Lightbulb size={18} />}
              disabled={hint}
              onClick={() => {
                setHint(true);
                onMistake();
              }}
            >
              Hint
            </StageButton>
          </ActionBar>
        ) : (
          <ActionBar tone={result ? 'good' : 'bad'} title={result ? praise() : 'Not this time'}>
            <StageButton onClick={next}>{pb + 1 < after.length ? 'Next' : k + 1 >= list.length ? 'Continue' : 'Next puzzle'}</StageButton>
          </ActionBar>
        )
      }
    />
  );
}

/* ---------- Play a repertoire line from memory ---------- */

function PlayLineView({ step, onDone, onMistake }: StepProps<PlayLineStep>) {
  const { top, crown } = useContext(LessonCtx);
  const parsed = useMemo(() => {
    const o = getOpening(step.opening);
    return o ? parseLine(o, step.line) : null;
  }, [step]);
  const sans = useMemo(() => (parsed ? parsed.sans.slice(0, step.plies ?? parsed.sans.length) : []), [parsed, step.plies]);
  const [solved, setSolved] = useState(false);
  const [say, setSay] = useState<{ text: string; lead?: string; mood: Mood; arrows: Arrow[] } | null>(null);
  const [show, setShow] = useState(false);
  const line = useLine(
    parsed?.fens[0] ?? '',
    sans,
    step.side,
    {
      onRight: (m, before, _a, idx) => {
        setShow(false);
        const c = parsed?.comments[idx];
        setSay({ text: c ?? praise(), lead: m.san, mood: 'cheer', arrows: annotateMove(before, m, { quiet: true }).arrows });
      },
      onReply: (m, before, _a, idx) => {
        const c = parsed?.comments[idx];
        setSay({ text: c ?? 'Your move.', lead: `…${m.san}`.replace(/^…(?=\d)/, ''), mood: 'think', arrows: annotateMove(before, m, { quiet: true }).arrows });
      },
      onWrong: (m) => {
        onMistake();
        playSound('bad');
        setShow(true);
        setSay({ text: 'Not this one — your repertoire plays the move on the arrow.', lead: m.san, mood: 'oops', arrows: [] });
      },
      onSolved: () => {
        setSolved(true);
        playSound('good');
      },
    },
    { replyDelay: 650, wrongDelay: 1100 },
  );
  const text = solved ? 'Perfect — that’s the whole line. It’s now in your repertoire trainer.' : say?.text ?? step.text;
  const n = useNarration(`pl-${line.idx}-${line.wrongs}-${solved}`, text, [line.fen]);
  if (!parsed) {
    return <Stage top={top} say={<Say toks={[{ kind: 'text', t: 'This line is missing.' }]} mood="oops" />} actions={<ActionBar><StageButton onClick={onDone}>Continue</StageButton></ActionBar>} />;
  }
  const hintArrow = show && line.expected && line.state === 'solving' ? [{ from: line.expected.from, to: line.expected.to, color: 'y' as const }] : [];
  return (
    <Stage
      top={top}
      boardClass={line.state === 'wrong' ? 'is-wrong' : solved ? 'is-right' : ''}
      say={<Say toks={n.toks} said={n.said} mood={solved ? 'cheer' : say?.mood ?? 'think'} lead={solved ? undefined : say?.lead} crown={crown} />}
      board={
        <>
          <Board fen={line.fen} orientation={step.side} movable={line.state === 'solving' ? step.side : null} onMove={line.onMove} lastMove={line.last} arrows={dedupeArrows([...(say?.arrows ?? []), ...hintArrow, ...n.arrows])} marks={n.marks} />
        </>
      }
      tray={
        <div className="tray-dots" aria-label={`Move ${Math.min(sans.length, line.idx + 1)} of ${sans.length}`}>
          {sans.map((_, i) => (
            <i key={i} className={`${i < line.idx ? 'is-done' : ''}${i === line.idx ? ' is-on' : ''}`} />
          ))}
        </div>
      }
      actions={
        solved ? (
          <ActionBar tone="good" title="Line learned">
            <StageButton onClick={onDone}>Continue</StageButton>
          </ActionBar>
        ) : (
          <ActionBar turn={step.side} note={`${sideName(step.side)}, move ${Math.min(sans.length, line.idx + 1)} of ${sans.length}`}>
            <StageButton kind="quiet" icon={<Lightbulb size={18} />} disabled={show || line.state !== 'solving'} onClick={() => { setShow(true); onMistake(); }}>
              Show me
            </StageButton>
          </ActionBar>
        )
      }
    />
  );
}

function StepView(props: StepProps<Step>) {
  const { step } = props;
  switch (step.kind) {
    case 'say':
      return <TalkView {...(props as StepProps<SayStep>)} />;
    case 'line':
      return <WalkView {...(props as StepProps<LineStep>)} />;
    case 'move':
      return <TaskView {...(props as StepProps<MoveStep>)} />;
    case 'choice':
      return <ChoiceView {...(props as StepProps<ChoiceStep>)} />;
    case 'puzzles':
      return <PuzzlesView {...(props as StepProps<PuzzleStep>)} />;
    case 'playline':
      return <PlayLineView {...(props as StepProps<PlayLineStep>)} />;
  }
}

export function starsFor(mistakes: number) {
  return mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
}

export function PathLessonScreen({ id }: { id: string }) {
  const profile = useApp((s) => s.learn.profile);
  const units = useMemo(() => buildPath(profile), [profile]);
  const node = findNode(units, id);
  if (!node) {
    return (
      <Stage
        top={<StageTop progress={0} onClose={() => navigate('/learn')} />}
        say={<Say toks={[{ kind: 'text', t: 'I can’t find that lesson.' }]} mood="oops" />}
        actions={<ActionBar><StageButton onClick={() => navigate('/learn')}>Back to the path</StageButton></ActionBar>}
      />
    );
  }
  return <LessonPlayer key={id} node={node} />;
}

function LessonPlayer({ node }: { node: PathNode }) {
  const steps = node.lesson.steps;
  const finishLesson = useApp((s) => s.finishLearnLesson);
  const learnRepMoves = useApp((s) => s.learnRepMoves);
  const toggleRepertoire = useApp((s) => s.toggleRepertoire);
  const crown = node.level.id === 'expert';
  const [i, setI] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [puzzleTally, setPuzzleTally] = useState({ ok: 0, total: 0 });
  const [result, setResult] = useState<null | { stars: number; xp: number; passed: boolean }>(null);
  const [quit, setQuit] = useState(false);
  const started = useRef(Date.now());
  const isTest = node.lesson.kind === 'review';
  useEffect(() => () => stopSpeech(), []);

  const finish = () => {
    const passed = !isTest || puzzleTally.total === 0 || puzzleTally.ok / puzzleTally.total >= 0.75;
    const stars = isTest ? (puzzleTally.ok === puzzleTally.total ? 3 : puzzleTally.ok / Math.max(1, puzzleTally.total) >= 0.85 ? 2 : 1) : starsFor(mistakes);
    const xp = passed ? (isTest ? 20 : 10) + (stars === 3 ? 5 : 0) : 0;
    if (passed) {
      finishLesson(node.lesson.id, stars, xp);
      if (node.opening) {
        const o = node.opening;
        const app = useApp.getState();
        if (app.repertoire[o.id]?.side !== o.side) toggleRepertoire(o.id, o.side);
        const op = getOpening(o.id);
        if (op && o.lineId) {
          const p = parseLine(op, o.lineId);
          learnRepMoves(o.id, myKeys(p.sans.slice(0, o.plies ?? p.sans.length), o.side));
        }
      }
      playSound('end');
    }
    setResult({ stars, xp, passed });
  };

  const done = () => (i + 1 < steps.length ? setI(i + 1) : finish());
  const progress = result ? 1 : i / steps.length;

  if (result) return <ResultView node={node} result={result} mistakes={mistakes} seconds={Math.round((Date.now() - started.current) / 1000)} tally={puzzleTally} crown={crown} />;

  const top = (
    <StageTop
      progress={progress}
      onClose={() => setQuit(true)}
      right={
        <span className={`stage-streak${mistakes === 0 ? ' is-perfect' : ''}`} title={mistakes === 0 ? 'Perfect so far' : `${mistakes} slip${mistakes === 1 ? '' : 's'}`}>
          <Zap size={16} fill="currentColor" />
          {mistakes === 0 ? '' : mistakes}
        </span>
      }
    />
  );

  return (
    <LessonCtx.Provider value={{ top, crown }}>
      <div data-step={i} data-kind={steps[i].kind} style={{ display: 'contents' }}>
      <StepView
        key={i}
        step={steps[i]}
        node={node}
        onDone={done}
        onMistake={() => setMistakes((m) => m + 1)}
        onPuzzle={(ok) => setPuzzleTally((t) => ({ ok: t.ok + (ok ? 1 : 0), total: t.total + 1 }))}
      />
      </div>
      {quit &&
        createPortal(
          <div className="pl-quit" role="dialog" aria-modal="true" aria-label="Quit lesson?">
            <div className="pl-quit-card">
              <Rookie mood="oops" size={72} />
              <h2>Wait, don’t go!</h2>
              <p>You’ll lose your progress in this lesson.</p>
              <Button size="lg" onClick={() => setQuit(false)}>
                Keep learning
              </Button>
              <Button variant="ghost" onClick={() => navigate('/learn')}>
                End lesson
              </Button>
            </div>
          </div>,
          document.body,
        )}
    </LessonCtx.Provider>
  );
}

function ResultView({ node, result, mistakes, seconds, tally, crown }: { node: PathNode; result: { stars: number; xp: number; passed: boolean }; mistakes: number; seconds: number; tally: { ok: number; total: number }; crown: boolean }) {
  const isTest = node.lesson.kind === 'review';
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const top = <StageTop progress={1} onClose={() => navigate('/learn')} />;
  if (!result.passed) {
    return (
      <Stage
        top={top}
        say={
          <div className="stage-result">
            <Rookie mood="oops" size={120} crown={crown} />
            <h1>So close!</h1>
            <p>
              {tally.ok} of {tally.total} solved — you need {Math.ceil(tally.total * 0.75)} to pass the unit test. Review the unit’s lessons and try again.
            </p>
          </div>
        }
        actions={
          <ActionBar>
            <StageButton kind="quiet" onClick={() => navigate(`/learn/lesson/${node.lesson.id}?r=${Date.now()}`, true)}>
              Try again
            </StageButton>
            <StageButton onClick={() => navigate('/learn')}>Back to the path</StageButton>
          </ActionBar>
        }
      />
    );
  }
  return (
    <Stage
      top={top}
      say={
        <div className="stage-result">
          <Rookie mood="cheer" size={120} crown={crown} className="rookie-celebrate" />
          <h1>{isTest ? 'Unit complete!' : node.lesson.kind === 'repertoire' ? 'Line learned!' : 'Lesson complete!'}</h1>
          <div className="pl-stars" aria-label={`${result.stars} of 3 stars`}>
            {[1, 2, 3].map((s) => (
              <Star key={s} size={40} className={s <= result.stars ? 'is-on' : ''} fill={s <= result.stars ? 'currentColor' : 'none'} style={{ animationDelay: `${s * 0.15}s` }} />
            ))}
          </div>
          <div className="pl-tiles">
            <div className="pl-tile is-xp">
              <span>Total XP</span>
              <b>+{result.xp}</b>
            </div>
            <div className="pl-tile is-acc">
              <span>{isTest ? 'Solved' : 'Slips'}</span>
              <b>{isTest ? `${tally.ok}/${tally.total}` : mistakes === 0 ? 'None!' : mistakes}</b>
            </div>
            <div className="pl-tile is-time">
              <span>Time</span>
              <b>{time}</b>
            </div>
          </div>
          {node.lesson.kind === 'repertoire' && node.opening && <p>Your moves are now in the repertoire trainer, scheduled for spaced review.</p>}
        </div>
      }
      actions={
        <ActionBar>
          {node.opening && (
            <StageButton kind="quiet" onClick={() => navigate(`/reptrain/${node.opening!.id}/tree?side=${node.opening!.side}&only=learned`)}>
              Practise
            </StageButton>
          )}
          <StageButton onClick={() => navigate('/learn')}>Continue</StageButton>
        </ActionBar>
      }
    />
  );
}
