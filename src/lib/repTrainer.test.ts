import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { getOpening } from './openings/book';
import { buildTree, key, myKeys, orderByNeed } from './repTrainer';
import { readyToGrow } from './repGrowth';
import { newCardState, schedule } from './srs/scheduler';

const italian = getOpening('italian')!;

describe('repertoire training tree', () => {
  it('folds Rookie’s deeper moves into the line they extend', () => {
    const base = buildTree(italian);
    const first = base.lines[0];
    const deeper = [...first.sans, ...extra(first.sans)];
    const t = buildTree(italian, { growth: { paths: [key(deeper)], notes: {} } });
    expect(t.lines.length).toBe(base.lines.length);
    expect(t.lines.some((l) => key(l.sans) === key(deeper))).toBe(true);
    expect(t.lines.some((l) => key(l.sans) === key(first.sans))).toBe(false);
  });

  it('leaves out lines you switched off', () => {
    const base = buildTree(italian);
    const off = base.lines[0].id;
    const t = buildTree(italian, { excluded: [off] });
    expect(t.lines.some((l) => l.id === off)).toBe(false);
    expect(t.lines.length).toBe(base.lines.length - 1);
  });

  it('orders practice by need: due moves first, never-practised last', () => {
    const { lines } = buildTree(italian);
    const now = Date.now();
    const stats: Record<string, ReturnType<typeof newCardState>> = {};
    // Line 0: learned and not due. Line 1: learned and due.
    for (const k of myKeys(lines[0].sans, 'w')) stats[k] = { ...newCardState(now), due: now + 86400000 };
    for (const k of myKeys(lines[1].sans, 'w')) stats[k] = { ...stats[k], ...newCardState(now), due: now - 1000 };
    const order = orderByNeed(lines.slice(0, 2), 'w', stats, now);
    expect(order[0].id).toBe(lines[1].id);
  });

  it('grows a line only once every move has been reviewed twice', () => {
    const line = buildTree(italian).lines[0];
    const stats: Record<string, ReturnType<typeof newCardState>> = {};
    for (const k of myKeys(line.sans, 'w')) stats[k] = schedule(newCardState(), 'good');
    expect(readyToGrow(line, 'w', stats)).toBe(false);
    for (const k of myKeys(line.sans, 'w')) stats[k] = schedule(stats[k], 'good');
    expect(readyToGrow(line, 'w', stats)).toBe(true);
  });
});

/** Two legal plies to extend a line with (for the test). */
function extra(sans: string[]) {
  const c = new Chess();
  for (const s of sans) c.move(s);
  const a = c.moves()[0];
  c.move(a);
  const b = c.moves()[0];
  return [a, b];
}
