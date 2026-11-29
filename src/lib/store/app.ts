import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval';
import type { Color } from '../chess/core';
import { newCardState, schedule, type CardState, type Grade } from '../srs/scheduler';
import { buildDay, getProgram, type ActiveProgram } from '../program';
import { linesOf, type Repertoire } from '../repertoire';
import type { ScoutProfile } from '../scout';
import type { PlayerProfile } from '../path/profile';

export type ThemePref = 'dark' | 'light' | 'system';
export type BoardTheme = 'slate' | 'walnut' | 'brown' | 'green' | 'blue' | 'sage' | 'purple' | 'coral' | 'mono' | 'night';

export interface Settings {
  theme: ThemePref;
  boardTheme: BoardTheme;
  pieceSet?: string;
  /** Accounts whose new games are imported automatically. */
  sync?: { lichess?: string; chesscom?: string; auto: boolean; lastSyncAt?: number };
  coordinates: boolean;
  sound: boolean;
  /** Dots on the squares a selected piece can move to. */
  moveDots: boolean;
  /** Endgame practice: tint the squares your pieces cover. */
  cutoffSquares: boolean;
  /** Rookie reads lesson text aloud. */
  narration: boolean;
  coachLive: boolean;
  /** Coach comments on what matters before each of your moves. */
  coachTalk: boolean;
  /** Evaluation bar and numeric evaluations. */
  showEval: boolean;
  /** Last chosen time-control preset id. */
  timeControl?: string;
  analysisDepth: number;
  autoQueen: boolean;
  /** Usernames used to work out which side you played in imported games. */
  usernames: string[];
}

export interface GameMeta {
  id: string;
  createdAt: number;
  white: string;
  black: string;
  result: string;
  myColor: Color | null;
  source: 'bot' | 'pgn' | 'lichess' | 'chesscom' | 'practice' | 'local';
  opening?: string;
  eco?: string;
  botId?: string;
  plies: number;
  accuracy?: { w: number; b: number };
  reviewed?: boolean;
  mistakes?: number;
  blunders?: number;
  timeControl?: string;
  date?: string;
}

export type CardKind = 'line' | 'puzzle';

export interface LineCard {
  id: string;
  kind: 'line';
  openingId: string;
  lineId: string;
  side: Color;
  state: CardState;
  addedAt: number;
  /** Ply indices the student missed last time. */
  weakPlies?: number[];
}

export interface PuzzleCard {
  id: string;
  kind: 'puzzle';
  fen: string;
  solution: string[];
  /** The move actually played in the game. */
  played: string;
  gameId?: string;
  ply?: number;
  title: string;
  note?: string;
  tags: string[];
  state: CardState;
  addedAt: number;
}

export type Card = LineCard | PuzzleCard;

export interface DayActivity {
  reviews: number;
  puzzles: number;
  games: number;
  lessons: number;
  lines: number;
}

export interface LessonProgress {
  solved: string[];
  completed: boolean;
  updatedAt: number;
}

export interface PuzzleStats {
  rating: number;
  attempts: number;
  solved: number;
  failed: number;
  history: { id: string; ok: boolean; rating: number; after: number; t: number; themes?: string[] }[];
  seen: string[];
  rush: Record<string, number>;
  dailyDone?: string;
}

export const defaultPuzzleStats: PuzzleStats = { rating: 1500, attempts: 0, solved: 0, failed: 0, history: [], seen: [], rush: {} };

export interface DrillStat {
  passed: boolean;
  attempts: number;
  bestMoves?: number;
  /** Spaced-repetition schedule, from the first pass on. */
  srs?: CardState;
  log?: { t: number; passed: boolean }[];
}

export interface PlanState {
  trackId: string;
  startedAt: number;
  done: string[];
}

/** Learn path progress. */
export interface RepGrowth {
  /** Full paths from the start (space-separated SAN) that extend the tree. */
  paths: string[];
  /** Notes for added moves, keyed by path. */
  notes: Record<string, string>;
  /** `from`: index of the first move Rookie added. */
  log: { path: string; at: number; kind: 'deeper' | 'branch'; from?: number }[];
}

export interface LearnState {
  xp: number;
  /** Finished lessons: best stars (1–3), first finish and plays. */
  done: Record<string, { stars: number; at: number; plays: number }>;
  /** XP earned per day (YYYY-MM-DD). */
  daily: Record<string, number>;
  profile: PlayerProfile | null;
}

export const defaultLearn: LearnState = { xp: 0, done: {}, daily: {}, profile: null };

interface AppState {
  hydrated: boolean;
  learn: LearnState;
  finishLearnLesson: (id: string, stars: number, xp: number) => void;
  setLearnProfile: (p: PlayerProfile | null) => void;
  settings: Settings;
  games: GameMeta[];
  cards: Record<string, Card>;
  lessons: Record<string, LessonProgress>;
  repertoire: Record<string, { side: Color; addedAt: number }>;
  activity: Record<string, DayActivity>;
  plan: PlanState | null;
  puzzles: PuzzleStats;
  classics: Record<string, { best: number; total: number }>;
  program: ActiveProgram | null;
  vision: Record<string, number>;
  recordVision: (mode: string, score: number) => void;
  drills: Record<string, DrillStat>;
  /** Repertoire trainer: per opening, a spaced-repetition state for each of your moves (keyed by the path up to and including it). */
  repTrain: Record<string, Record<string, CardState>>;
  learnRepMoves: (openingId: string, keys: string[]) => void;
  gradeRepMove: (openingId: string, key: string, grade: Grade) => void;
  /** Moves Rookie added to a repertoire during review (deeper lines and new opponent branches). */
  repGrowth: Record<string, RepGrowth>;
  addRepGrowth: (openingId: string, path: string[], notes: Record<string, string>, kind: 'deeper' | 'branch', from: number) => void;
  /** Remove an added path and everything Rookie grew from it. */
  removeRepGrowth: (openingId: string, pathKey: string) => void;
  /** Line ids you've switched off for training, per opening. */
  repExcluded: Record<string, string[]>;
  setRepExcluded: (openingId: string, lineIds: string[]) => void;
  /** Forget training progress (and Rookie's additions) for an opening. */
  resetRepTrain: (openingId: string) => void;
  /** Results in Chess960 and Fog of War against the bots. */
  /** Your own repertoires (built in the repertoire builder). */
  customReps: Record<string, Repertoire>;
  /** Opponents you have scouted. */
  scouts: Record<string, ScoutProfile>;
  saveScout: (p: ScoutProfile) => void;
  deleteScout: (key: string) => void;
  saveRep: (rep: Repertoire) => void;
  deleteRep: (id: string) => void;
  variantStats: Record<string, { w: number; d: number; l: number }>;
  recordVariant: (mode: string, outcome: 'w' | 'd' | 'l') => void;
  /** grade: how cleanly a pass went ('hard' after hints or takebacks); failures reschedule a learned drill. */
  recordDrill: (id: string, passed: boolean, moves: number, grade?: Grade) => void;
  startProgram: (p: Omit<ActiveProgram, 'done' | 'checkpoints' | 'startedAt'>) => void;
  stopProgram: () => void;
  completeBlock: (id: string | null | undefined) => boolean;
  quiz: { best: Record<string, number>; rounds: number; history: { source: string; score: number; max: number; t: number }[] };
  recordQuiz: (source: string, score: number, max: number) => void;
  recordClassic: (id: string, found: number, total: number) => void;
  recordPuzzle: (r: { id: string; puzzleRating: number; ok: boolean; rated: boolean; newRating?: number; daily?: boolean; themes?: string[] }) => void;
  recordRush: (mode: string, score: number) => void;
  updateSettings: (s: Partial<Settings>) => void;
  addGame: (g: GameMeta) => void;
  updateGame: (id: string, patch: Partial<GameMeta>) => void;
  removeGame: (id: string) => void;
  addLineCard: (openingId: string, lineId: string, side: Color) => void;
  removeCard: (id: string) => void;
  gradeCard: (id: string, grade: Grade, weakPlies?: number[]) => void;
  addPuzzle: (p: Omit<PuzzleCard, 'state' | 'addedAt' | 'kind'>) => boolean;
  solveLessonTask: (lessonId: string, key: string, total: number) => void;
  completeLesson: (lessonId: string) => void;
  toggleRepertoire: (openingId: string, side: Color) => void;
  logActivity: (k: keyof DayActivity, n?: number) => void;
  setPlan: (p: PlanState | null) => void;
  markPlanStep: (stepId: string) => void;
  importState: (data: Partial<AppState>) => void;
  resetAll: () => void;
}

const idbStorage: StateStorage = {
  getItem: async (name) => (await idbGet<string>(name)) ?? null,
  setItem: async (name, value) => {
    await idbSet(name, value);
  },
  removeItem: async (name) => {
    await idbDel(name);
  },
};

export function today(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

export const defaultSettings: Settings = {
  theme: 'dark',
  boardTheme: 'slate',
  pieceSet: 'cburnett',
  coordinates: true,
  sound: true,
  moveDots: true,
  cutoffSquares: true,
  narration: true,
  coachLive: true,
  coachTalk: true,
  showEval: true,
  analysisDepth: 13,
  autoQueen: true,
  usernames: [],
};

const emptyDay = (): DayActivity => ({ reviews: 0, puzzles: 0, games: 0, lessons: 0, lines: 0 });

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      learn: defaultLearn,
      finishLearnLesson: (id, stars, xp) => {
        const l = get().learn;
        const prev = l.done[id];
        const day = today();
        if (!prev) get().logActivity('lessons');
        set({
          learn: {
            ...l,
            xp: l.xp + xp,
            daily: { ...l.daily, [day]: (l.daily[day] ?? 0) + xp },
            done: { ...l.done, [id]: { stars: Math.max(stars, prev?.stars ?? 0), at: prev?.at ?? Date.now(), plays: (prev?.plays ?? 0) + 1 } },
          },
        });
      },
      setLearnProfile: (p) => set({ learn: { ...get().learn, profile: p } }),
      settings: defaultSettings,
      games: [],
      cards: {},
      lessons: {},
      repertoire: {},
      activity: {},
      plan: null,
      puzzles: defaultPuzzleStats,
      classics: {},
      program: null,
      vision: {},
      recordVision: (mode, score) => {
        if ((get().vision[mode] ?? 0) < score) set({ vision: { ...get().vision, [mode]: score } });
        get().logActivity('puzzles');
      },
      scouts: {},
      saveScout: (p) => {
        // Keep the eight most recent scouting reports.
        const all = { ...get().scouts, [p.key]: p };
        const keep = Object.values(all).sort((a, b) => b.fetchedAt - a.fetchedAt).slice(0, 8);
        set({ scouts: Object.fromEntries(keep.map((x) => [x.key, x])) });
      },
      deleteScout: (key) => {
        const all = { ...get().scouts };
        delete all[key];
        set({ scouts: all });
      },
      customReps: {},
      saveRep: (rep) => {
        const old = get().customReps[rep.id];
        const oid = `rep:${rep.id}`;
        // Keep review cards in step with the tree: a line that grew keeps its schedule.
        const oldLines = old ? linesOf(old) : [];
        const newLines = linesOf(rep);
        const cards = { ...get().cards };
        for (const [cid, c] of Object.entries(cards)) {
          if (c.kind !== 'line' || c.openingId !== oid) continue;
          if (newLines.some((l) => l.id === c.lineId)) continue;
          const was = oldLines.find((l) => l.id === c.lineId);
          const grown = was && newLines.find((l) => l.sans.length >= was.sans.length && was.sans.every((s, i) => l.sans[i] === s));
          delete cards[cid];
          if (grown) {
            const id = `line:${oid}:${grown.id}:${c.side}`;
            if (!cards[id]) cards[id] = { ...c, id, lineId: grown.id };
          }
        }
        set({ customReps: { ...get().customReps, [rep.id]: rep }, cards });
      },
      deleteRep: (id) => {
        const reps = { ...get().customReps };
        delete reps[id];
        const cards = Object.fromEntries(Object.entries(get().cards).filter(([, c]) => !(c.kind === 'line' && c.openingId === `rep:${id}`)));
        set({ customReps: reps, cards });
      },
      variantStats: {},
      recordVariant: (mode, outcome) => {
        const cur = get().variantStats[mode] ?? { w: 0, d: 0, l: 0 };
        set({ variantStats: { ...get().variantStats, [mode]: { ...cur, [outcome]: cur[outcome] + 1 } } });
        get().logActivity('games');
      },
      repTrain: {},
      learnRepMoves: (oid, keys) => {
        const now = Date.now();
        const cur = { ...(get().repTrain[oid] ?? {}) };
        // Just learned: first review a few hours later (practising straight away still works).
        for (const k of keys) if (!cur[k]) cur[k] = { ...newCardState(now), due: now + 4 * 60 * 60 * 1000, history: [{ t: now, g: 'good' }], last: now };
        set({ repTrain: { ...get().repTrain, [oid]: cur } });
      },
      gradeRepMove: (oid, key, grade) => {
        const now = Date.now();
        const cur = { ...(get().repTrain[oid] ?? {}) };
        cur[key] = schedule(cur[key] ?? newCardState(now), grade, now);
        set({ repTrain: { ...get().repTrain, [oid]: cur } });
      },
      repGrowth: {},
      addRepGrowth: (oid, path, notes, kind, from) => {
        const g = get().repGrowth[oid] ?? { paths: [], notes: {}, log: [] };
        const k = path.join(' ');
        if (g.paths.includes(k)) return;
        set({ repGrowth: { ...get().repGrowth, [oid]: { paths: [...g.paths, k], notes: { ...g.notes, ...notes }, log: [...g.log, { path: k, at: Date.now(), kind, from }].slice(-200) } } });
      },
      removeRepGrowth: (oid, pk) => {
        const g = get().repGrowth[oid];
        if (!g) return;
        const gone = (p: string) => p === pk || p.startsWith(pk + ' ');
        const paths = g.paths.filter((p) => !gone(p));
        const notes = Object.fromEntries(Object.entries(g.notes).filter(([k]) => !gone(k)));
        const train = Object.fromEntries(Object.entries(get().repTrain[oid] ?? {}).filter(([k]) => !gone(k) || g.paths.some((p) => !gone(p) && (p === k || p.startsWith(k + ' ')))));
        set({ repGrowth: { ...get().repGrowth, [oid]: { ...g, paths, notes } }, repTrain: { ...get().repTrain, [oid]: train } });
      },
      repExcluded: {},
      setRepExcluded: (oid, ids) => set({ repExcluded: { ...get().repExcluded, [oid]: ids } }),
      resetRepTrain: (oid) => {
        const train = { ...get().repTrain };
        delete train[oid];
        const growth = { ...get().repGrowth };
        delete growth[oid];
        set({ repTrain: train, repGrowth: growth });
      },
      drills: {},
      recordDrill: (id, passed, moves, grade) => {
        const cur: DrillStat = get().drills[id] ?? { passed: false, attempts: 0 };
        const now = Date.now();
        const srs = passed ? schedule(cur.srs ?? newCardState(now), grade ?? 'good', now) : cur.srs ? schedule(cur.srs, 'again', now) : undefined;
        set({
          drills: {
            ...get().drills,
            [id]: {
              passed: cur.passed || passed,
              attempts: cur.attempts + 1,
              bestMoves: passed ? Math.min(cur.bestMoves ?? Infinity, moves) : cur.bestMoves,
              srs,
              log: [...(cur.log ?? []), { t: now, passed }].slice(-30),
            },
          },
        });
        get().logActivity('lessons');
      },
      startProgram: (p) => set({ program: { ...p, done: [], checkpoints: [], startedAt: Date.now() } }),
      stopProgram: () => set({ program: null }),
      completeBlock: (id) => {
        const p = get().program;
        if (!p || !id || !id.startsWith(p.templateId + ':') || p.done.includes(id)) return false;
        const done = [...p.done, id];
        let checkpoints = p.checkpoints;
        const m = id.match(/:w(\d+):d(\d+):/);
        const t = getProgram(p.templateId);
        if (m && t) {
          const day = buildDay(t, +m[1], +m[2], p.daysPerWeek, p.minutesPerDay);
          if (day.checkpoint && day.blocks.every((b) => done.includes(b.id))) {
            const st = get();
            checkpoints = [
              ...checkpoints.filter((c) => c.week !== day.week),
              { week: day.week, puzzleRating: st.puzzles.rating, botRating: 0, rush: st.puzzles.rush.survival ?? 0, at: Date.now() },
            ];
          }
        }
        set({ program: { ...p, done, checkpoints } });
        return true;
      },
      quiz: { best: {}, rounds: 0, history: [] },
      recordQuiz: (source, score, max) => {
        const q = get().quiz;
        set({
          quiz: {
            best: { ...q.best, [source]: Math.max(q.best[source] ?? 0, score) },
            rounds: q.rounds + 1,
            history: [{ source, score, max, t: Date.now() }, ...q.history].slice(0, 100),
          },
        });
        get().logActivity('lines');
      },
      recordClassic: (id, found, total) => {
        const cur = get().classics[id];
        if (!cur || found > cur.best) set({ classics: { ...get().classics, [id]: { best: found, total } } });
        get().logActivity('lessons');
      },
      recordPuzzle: ({ id, puzzleRating, ok, rated, newRating, daily, themes }) => {
        const ps = get().puzzles;
        const rating = rated && newRating !== undefined ? newRating : ps.rating;
        set({
          puzzles: {
            ...ps,
            rating,
            attempts: ps.attempts + (rated ? 1 : 0),
            solved: ps.solved + (ok ? 1 : 0),
            failed: ps.failed + (ok ? 0 : 1),
            history: [{ id, ok, rating: puzzleRating, after: rating, t: Date.now(), ...(themes ? { themes } : {}) }, ...ps.history].slice(0, 500),
            seen: [id, ...ps.seen.filter((x) => x !== id)].slice(0, 4000),
            dailyDone: daily ? today() : ps.dailyDone,
          },
        });
        get().logActivity('puzzles');
      },
      recordRush: (mode, score) => {
        const ps = get().puzzles;
        if ((ps.rush[mode] ?? 0) >= score) return;
        set({ puzzles: { ...ps, rush: { ...ps.rush, [mode]: score } } });
      },
      updateSettings: (s) => set({ settings: { ...get().settings, ...s } }),
      addGame: (g) => set({ games: [g, ...get().games.filter((x) => x.id !== g.id)] }),
      updateGame: (id, patch) => set({ games: get().games.map((g) => (g.id === id ? { ...g, ...patch } : g)) }),
      removeGame: (id) => set({ games: get().games.filter((g) => g.id !== id) }),
      addLineCard: (openingId, lineId, side) => {
        const id = `line:${openingId}:${lineId}:${side}`;
        if (get().cards[id]) return;
        const card: LineCard = { id, kind: 'line', openingId, lineId, side, state: newCardState(), addedAt: Date.now() };
        set({ cards: { ...get().cards, [id]: card } });
      },
      removeCard: (id) => {
        const cards = { ...get().cards };
        delete cards[id];
        set({ cards });
      },
      gradeCard: (id, grade, weakPlies) => {
        const card = get().cards[id];
        if (!card) return;
        const next = { ...card, state: schedule(card.state, grade) } as Card;
        if (next.kind === 'line') next.weakPlies = weakPlies;
        set({ cards: { ...get().cards, [id]: next } });
      },
      addPuzzle: (p) => {
        const id = p.id;
        if (get().cards[id]) return false;
        const card: PuzzleCard = { ...p, kind: 'puzzle', state: newCardState(), addedAt: Date.now() };
        set({ cards: { ...get().cards, [id]: card } });
        return true;
      },
      solveLessonTask: (lessonId, key, total) => {
        const cur = get().lessons[lessonId] ?? { solved: [], completed: false, updatedAt: 0 };
        const solved = cur.solved.includes(key) ? cur.solved : [...cur.solved, key];
        set({
          lessons: {
            ...get().lessons,
            [lessonId]: { solved, completed: cur.completed || solved.length >= total, updatedAt: Date.now() },
          },
        });
      },
      completeLesson: (lessonId) => {
        const cur = get().lessons[lessonId] ?? { solved: [], completed: false, updatedAt: 0 };
        if (!cur.completed) get().logActivity('lessons');
        set({ lessons: { ...get().lessons, [lessonId]: { ...cur, completed: true, updatedAt: Date.now() } } });
      },
      toggleRepertoire: (openingId, side) => {
        const rep = { ...get().repertoire };
        if (rep[openingId]?.side === side) delete rep[openingId];
        else rep[openingId] = { side, addedAt: Date.now() };
        set({ repertoire: rep });
      },
      logActivity: (k, n = 1) => {
        const key = today();
        const day = { ...(get().activity[key] ?? emptyDay()) };
        day[k] += n;
        set({ activity: { ...get().activity, [key]: day } });
      },
      setPlan: (p) => set({ plan: p }),
      markPlanStep: (stepId) => {
        const p = get().plan;
        if (!p || p.done.includes(stepId)) return;
        set({ plan: { ...p, done: [...p.done, stepId] } });
      },
      importState: (data) =>
        set({
          settings: { ...defaultSettings, ...(data.settings ?? {}) },
          games: data.games ?? [],
          cards: data.cards ?? {},
          lessons: data.lessons ?? {},
          repertoire: data.repertoire ?? {},
          activity: data.activity ?? {},
          plan: data.plan ?? null,
          puzzles: { ...defaultPuzzleStats, ...(data.puzzles ?? {}) },
          classics: data.classics ?? {},
          program: data.program ?? null,
          vision: data.vision ?? {},
          drills: data.drills ?? {},
          repTrain: data.repTrain ?? {},
          repGrowth: data.repGrowth ?? {},
          repExcluded: data.repExcluded ?? {},
          variantStats: data.variantStats ?? {},
          customReps: data.customReps ?? {},
          scouts: data.scouts ?? {},
          quiz: data.quiz ?? { best: {}, rounds: 0, history: [] },
          learn: { ...defaultLearn, ...(data.learn ?? {}) },
        }),
      resetAll: () =>
        set({ settings: defaultSettings, games: [], cards: {}, lessons: {}, repertoire: {}, activity: {}, plan: null, puzzles: defaultPuzzleStats, classics: {}, program: null, quiz: { best: {}, rounds: 0, history: [] }, vision: {}, drills: {}, repTrain: {}, repGrowth: {}, repExcluded: {}, variantStats: {}, customReps: {}, scouts: {}, learn: defaultLearn }),
    }),
    {
      name: 'outpost-state-v1',
      storage: createJSONStorage(() => idbStorage),
      partialize: (s) => ({
        settings: s.settings,
        games: s.games,
        cards: s.cards,
        lessons: s.lessons,
        repertoire: s.repertoire,
        activity: s.activity,
        plan: s.plan,
        puzzles: s.puzzles,
        classics: s.classics,
        program: s.program,
        quiz: s.quiz,
        vision: s.vision,
        drills: s.drills,
        repTrain: s.repTrain,
        repGrowth: s.repGrowth,
        repExcluded: s.repExcluded,
        variantStats: s.variantStats,
        customReps: s.customReps,
        scouts: s.scouts,
        learn: s.learn,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        return {
          ...current,
          ...p,
          settings: { ...defaultSettings, ...(p.settings ?? {}) },
          puzzles: { ...defaultPuzzleStats, ...(p.puzzles ?? {}) },
          learn: { ...defaultLearn, ...(p.learn ?? {}) },
        };
      },
      onRehydrateStorage: () => () => {
        useApp.setState({ hydrated: true });
      },
    },
  ),
);

/** Consecutive days (ending today or yesterday) with any training activity. */
/** Endgame drills whose review is due (learned drills only). */
export function dueDrills(drills: Record<string, DrillStat>, now = Date.now()): string[] {
  return Object.entries(drills)
    .filter(([, d]) => d.srs && d.srs.due <= now)
    .sort((a, b) => a[1].srs!.due - b[1].srs!.due)
    .map(([id]) => id);
}

export function streak(activity: Record<string, DayActivity>): number {
  let n = 0;
  const d = new Date();
  const has = (key: string) => {
    const a = activity[key];
    return a && a.reviews + a.puzzles + a.games + a.lessons + a.lines > 0;
  };
  if (!has(today(d))) d.setDate(d.getDate() - 1);
  while (has(today(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function dueCards(cards: Record<string, Card>, now = Date.now()) {
  return Object.values(cards)
    .filter((c) => c.state.due <= now)
    .sort((a, b) => a.state.due - b.state.due);
}
