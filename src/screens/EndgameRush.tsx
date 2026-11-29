import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, Play, RotateCcw, Trophy } from 'lucide-react';
import { Chess, type Color, type PieceSymbol, type Square } from '../lib/chess/core';
import { engine } from '../lib/engine/stockfish';
import { formatClock } from '../lib/clock';
import { useApp } from '../lib/store/app';
import { navigate, query, useRoute } from '../lib/router';
import { playSound, soundForSan } from '../lib/sound';
import { flipColors, judgeDefence, LOSS_TEXT, MAT_LABEL, moveCap, pickRush, rushPoints, type LifeLoss, type RushPos } from '../lib/endgameRush';
import { Board } from '../components/Board';
import { CutoffToggle, useCutoff } from '../components/CutoffToggle';
import { cutoffSquares } from '../lib/endgameCoach';
import { Button, Header } from '../components/ui';

const LIMITS: Record<string, number | null> = { '3': 180_000, '5': 300_000, survival: null };
const LIVES = 3;

interface Current {
  pos: RushPos;
  fen: string;
  me: Color;
}
interface LogItem {
  mat: RushPos['mat'];
  par: number;
  moves: number;
  ok: boolean;
  points: number;
  why?: string;
}

export function EndgameRush() {
  const path = useRoute();
  const mode = query(path).get('mode') ?? '3';
  const key = `eg-${mode}`;
  const limit = LIMITS[mode] ?? null;
  const best = useApp((s) => s.puzzles.rush[key] ?? 0);
  const recordRush = useApp((s) => s.recordRush);
  const [phase, setPhase] = useState<'ready' | 'running' | 'over'>('ready');
  const [cur, setCur] = useState<Current | null>(null);
  const game = useRef(new Chess());
  const [, setTick] = useState(0);
  const rerender = () => setTick((t) => t + 1);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [log, setLog] = useState<LogItem[]>([]);
  const [flash, setFlash] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const seen = useRef(new Set<string>());
  const token = useRef(0);
  const scoreRef = useRef(0);
  scoreRef.current = score;

  const load = useCallback((i: number) => {
    const pos = pickRush(i, seen.current);
    if (!pos) return;
    seen.current.add(pos.fen);
    const flip = Math.random() < 0.4;
    const fen = flip ? flipColors(pos.fen) : pos.fen;
    game.current = new Chess(fen);
    token.current++;
    setCur({ pos, fen, me: game.current.turn() as Color });
    setFlash(null);
    setThinking(false);
    rerender();
  }, []);

  const start = () => {
    seen.current = new Set();
    engine.newGame();
    setIndex(0);
    setScore(0);
    setLives(LIVES);
    setLog([]);
    setFlash(null);
    setPhase('running');
    setEndsAt(limit ? Date.now() + limit : 0);
    load(0);
  };

  const end = useCallback(
    (final: number) => {
      token.current++;
      setPhase('over');
      setThinking(false);
      recordRush(key, final);
      playSound('end');
    },
    [key, recordRush],
  );

  useEffect(() => {
    if (phase !== 'running' || !limit) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= endsAt) end(scoreRef.current);
    }, 100);
    return () => clearInterval(id);
  }, [phase, limit, endsAt, end]);

  const next = (i: number) => {
    setIndex(i);
    load(i);
  };

  const resolve = (ok: boolean, why?: LifeLoss) => {
    if (!cur) return;
    const moves = game.current.history({ verbose: true }).filter((m) => m.color === cur.me).length;
    token.current++;
    setThinking(false);
    if (ok) {
      const r = rushPoints(moves, cur.pos.par);
      const s = score + r.points;
      setScore(s);
      setLog((l) => [...l, { mat: cur.pos.mat, par: cur.pos.par, moves, ok, points: r.points }]);
      setFlash({ tone: 'good', text: `Mate in ${moves} · par ${cur.pos.par} — ${r.label} +${r.points}` });
      playSound('good');
      setTimeout(() => phaseRef.current === 'running' && next(index + 1), 900);
    } else {
      const l = lives - 1;
      setLives(l);
      setLog((lg) => [...lg, { mat: cur.pos.mat, par: cur.pos.par, moves, ok, points: 0, why: why ? LOSS_TEXT[why] : undefined }]);
      setFlash({ tone: 'bad', text: `${why ? LOSS_TEXT[why] : 'Missed.'} ${l > 0 ? `${l} li${l === 1 ? 'fe' : 'ves'} left.` : ''}` });
      playSound('bad');
      if (l <= 0) setTimeout(() => end(score), 900);
      else setTimeout(() => phaseRef.current === 'running' && next(index + 1), 1400);
    }
  };
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const defend = async (t: number) => {
    const g = game.current;
    setThinking(true);
    const res = await engine.analyze(g.fen(), { movetime: 220, multipv: 1 }, undefined, true).catch(() => null);
    if (t !== token.current || !res) return;
    const uci = res.lines[0]?.pv[0] ?? res.bestmove;
    if (!uci) return;
    const m = g.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: (uci[4] as PieceSymbol) || undefined });
    soundForSan(m.san);
    setThinking(false);
    rerender();
    const loss = judgeDefence(g, cur!.me);
    if (loss) return resolve(false, loss);
  };

  const onMove = (mv: { from: Square; to: Square; promotion?: PieceSymbol }) => {
    if (!cur || thinking || phase !== 'running') return;
    const g = game.current;
    if (g.turn() !== cur.me) return;
    let m;
    try {
      m = g.move(mv);
    } catch {
      return;
    }
    soundForSan(m.san);
    setFlash(null);
    rerender();
    if (g.isCheckmate()) return resolve(true);
    if (g.isStalemate()) return resolve(false, 'stalemate');
    if (g.isDraw()) return resolve(false, 'draw');
    const mine = g.history({ verbose: true }).filter((x) => x.color === cur.me).length;
    if (mine >= moveCap(cur.pos.par)) return resolve(false, 'too-slow');
    void defend(token.current);
  };

  const remaining = limit ? Math.max(0, endsAt - now) : null;
  const g = game.current;
  const hist = g.history({ verbose: true });
  const last = hist[hist.length - 1];
  const myMoves = cur ? hist.filter((m) => m.color === cur.me).length : 0;
  const solved = log.filter((l) => l.ok).length;
  const cutoff = useCutoff();
  const pars = log.filter((l) => l.ok && l.moves <= l.par).length;

  return (
    <div className="page board-screen-page">
      <Header title="Endgame Rush" backTo="/endgames" sub={`${mode === 'survival' ? 'Survival' : `${mode} minutes`} · best ${best}`} />
      {phase === 'ready' && (
        <div className="panel stack rush-intro">
          <h2>Mate it — fast and clean.</h2>
          <p className="muted">Basic mates against the engine, one after another: queen, rook, two bishops, bishop and knight, and queen or rook against a pawn. They get harder as you go.</p>
          <ul className="bullets">
            <li><b>100 points</b> for every mate.</li>
            <li><b>Par bonus:</b> each position has a par — the fewest moves to mate with perfect play. Mate in par for <b>+100</b>, one over for +50, two over for +25.</li>
            <li><b>Three lives.</b> You lose one for a stalemate, losing a piece, letting the pawn queen, or taking more than twice par (+8) moves.</li>
          </ul>
          <Button size="lg" icon={<Play size={18} />} onClick={start}>
            Start
          </Button>
        </div>
      )}
      {phase !== 'ready' && cur && (
        <div className="board-screen">
          <div className="board-col">
            <div className="egr-task">
              <span className={`pill-color pill-${cur.me}`} />
              <b>{MAT_LABEL[cur.pos.mat]}</b>
              <span className="muted">· {cur.me === 'w' ? 'White' : 'Black'} to mate</span>
              <span className="egr-par num">
                {myMoves}/{cur.pos.par} <small>par</small>
              </span>
            </div>
            <div data-fen={g.fen()} className={`egr-board${flash?.tone === 'bad' ? ' is-bad' : flash?.tone === 'good' ? ' is-good' : ''}`}>
              <Board fen={g.fen()} orientation={cur.me} movable={phase === 'running' && !thinking && g.turn() === cur.me ? cur.me : null} onMove={onMove} lastMove={last ? [last.from, last.to] : null} marks={cutoff ? cutoffSquares(g.fen(), cur.me).map((sq) => ({ sq, color: 'cut' as const })) : []} />
            </div>
            <div className={`egr-flash${flash ? ` is-${flash.tone}` : ''}`} aria-live="polite">
              {flash ? flash.text : thinking ? 'Engine defends…' : phase === 'running' ? `Mate in ${cur.pos.par} is possible. Your move.` : ''}
            </div>
          </div>
          <div className="side-col">
            <CutoffToggle />
            <div className="rush-score">
              <div>
                <span className="rush-num num">{score}</span>
                <span className="muted small">points</span>
              </div>
              {remaining !== null && (
                <div>
                  <span className={`rush-num num${remaining < 15000 ? ' tone-text-blunder' : ''}`}>{formatClock(remaining)}</span>
                  <span className="muted small">left</span>
                </div>
              )}
              <div className="egr-lives" aria-label={`${lives} lives`}>
                {Array.from({ length: LIVES }, (_, i) => (
                  <Heart key={i} size={22} className={i < lives ? 'is-on' : ''} fill={i < lives ? 'currentColor' : 'none'} />
                ))}
              </div>
            </div>
            <div className="rush-log">
              {log.map((l, i) => (
                <span key={i} className={`recent-dot ${l.ok ? (l.moves <= l.par ? 'ok egr-par-dot' : 'ok') : 'bad'}`} title={`${MAT_LABEL[l.mat]} · par ${l.par}${l.ok ? ` · ${l.moves} moves` : ''}`}>
                  {l.ok ? (l.moves <= l.par ? '★' : '✓') : '✕'}
                </span>
              ))}
            </div>
            {phase === 'over' && (
              <div className="panel stack">
                <h2>
                  <Trophy size={20} /> {score > best ? 'New best!' : `Score: ${score}`}
                </h2>
                <p className="muted">
                  {solved} mate{solved === 1 ? '' : 's'}, {pars} on par or better.
                </p>
                {log.some((l) => !l.ok) && (
                  <ul className="bullets small">
                    {log
                      .filter((l) => !l.ok)
                      .map((l, i) => (
                        <li key={i}>
                          {MAT_LABEL[l.mat]} (par {l.par}): <span className="muted">{l.why}</span>
                        </li>
                      ))}
                  </ul>
                )}
                <div className="row">
                  <Button icon={<RotateCcw size={16} />} onClick={start}>
                    Again
                  </Button>
                  <Button variant="secondary" onClick={() => navigate('/endgames')}>
                    Endgame course
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
