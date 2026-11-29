/**
 * Builds src/data/endgameRush.json: endgame positions for Endgame Rush, each
 * with its par (moves to mate with perfect play) from the Lichess endgame
 * tablebase. Random natural positions per material, bucketed by par.
 * Usage: npx tsx scripts/build-endgame-rush.ts   (needs network to tablebase.lichess.ovh)
 */
import { Chess } from 'chess.js';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

type Mat = 'KQK' | 'KRK' | 'KBBK' | 'KBNK' | 'KQKP' | 'KRKP';
const PIECES: Record<Mat, string[]> = { KQK: ['Q'], KRK: ['R'], KBBK: ['B', 'B'], KBNK: ['B', 'N'], KQKP: ['Q', 'p'], KRKP: ['R', 'p'] };
const BUCKETS = [[1, 2], [3, 4], [5, 6], [7, 9], [10, 15]];
const WANT = 11;
let seed = 20261129;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const sq = (f: number, r: number) => 'abcdefgh'[f] + (r + 1);

function randomFen(mat: Mat, edgeBias: number): string | null {
  const board: (string | null)[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  const put = (p: string, ok: (f: number, r: number) => boolean) => {
    for (let t = 0; t < 100; t++) {
      const f = Math.floor(rnd() * 8), r = Math.floor(rnd() * 8);
      if (!board[r][f] && ok(f, r)) { board[r][f] = p; return [f, r] as const; }
    }
    return null;
  };
  const bk = put('k', (f, r) => rnd() < edgeBias ? Math.min(f, 7 - f, r, 7 - r) === 0 : true);
  if (!bk) return null;
  const wk = put('K', (f, r) => Math.max(Math.abs(f - bk[0]), Math.abs(r - bk[1])) >= 2);
  if (!wk) return null;
  for (const p of PIECES[mat]) {
    const ok = p === 'p' ? (_f: number, r: number) => r >= 1 && r <= 5 : () => true;
    if (!put(p, ok)) return null;
  }
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let s = '', e = 0;
    for (let f = 0; f < 8; f++) { const p = board[r][f]; if (!p) e++; else { if (e) s += e; e = 0; s += p; } }
    if (e) s += e;
    rows.push(s);
  }
  const fen = rows.join('/') + ' w - - 0 1';
  try {
    const c = new Chess(fen);
    const t = new Chess(fen.replace(' w ', ' b '));
    if (t.inCheck()) return null; // black in check with white to move: illegal
    if (c.isGameOver()) return null;
    // No white piece hanging to the black king at the start.
    for (const m of t.moves({ verbose: true })) if (m.captured && m.piece === 'k') return null;
    return fen;
  } catch {
    return null;
  }
}

function tb(fen: string) {
  for (let i = 0; i < 4; i++) {
    const out = execFileSync('curl', ['-s', '-m', '30', '-w', '\n%{http_code}', 'https://tablebase.lichess.ovh/standard?fen=' + encodeURIComponent(fen)]).toString();
    const code = out.slice(out.lastIndexOf('\n') + 1);
    if (code === '429') { execFileSync('sleep', ['60']); continue; }
    execFileSync('sleep', ['0.25']);
    return JSON.parse(out.slice(0, out.lastIndexOf('\n')));
  }
  return null;
}

const out: { fen: string; par: number; mat: Mat }[] = [];
const count: Record<string, number> = {};
const mats: Mat[] = ['KQK', 'KRK', 'KBBK', 'KBNK', 'KQKP', 'KRKP'];
let requests = 0;
for (const mat of mats) {
  for (let tries = 0; tries < 320; tries++) {
    const need = BUCKETS.filter((b) => (count[`${mat}${b[0]}`] ?? 0) < WANT);
    if (!need.length) break;
    const shortNeeded = need.some((b) => b[0] <= 4);
    const fen = randomFen(mat, shortNeeded ? 0.85 : 0.3);
    if (!fen) continue;
    const j = tb(fen);
    requests++;
    if (!j || j.category !== 'win' || !j.dtm || j.dtm <= 0) continue;
    const par = Math.ceil(j.dtm / 2);
    const b = BUCKETS.find((x) => par >= x[0] && par <= x[1]);
    if (!b) continue;
    const key = `${mat}${b[0]}`;
    if ((count[key] ?? 0) >= WANT) continue;
    count[key] = (count[key] ?? 0) + 1;
    out.push({ fen, par, mat });
  }
  console.error(mat, BUCKETS.map((b) => `${b[0]}-${b[1]}:${count[`${mat}${b[0]}`] ?? 0}`).join(' '), 'requests so far', requests);
}
writeFileSync('src/data/endgameRush.json', JSON.stringify(out));
console.error('wrote', out.length);
