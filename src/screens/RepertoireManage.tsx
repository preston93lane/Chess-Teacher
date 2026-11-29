import { useMemo, useState } from 'react';
import { BookOpen, Copy, Pencil, RotateCcw, Shuffle, Sparkles, Trash2 } from 'lucide-react';
import { uid, type Color } from '../lib/chess/core';
import { useApp } from '../lib/store/app';
import { getOpening, parseLine } from '../lib/openings/book';
import { buildTree, isLearned, key, moveLabel, summary } from '../lib/repTrainer';
import { addPath, fromLibrary, setNote } from '../lib/repertoire';
import { navigate, query, useRoute } from '../lib/router';
import { Button, Empty, Header, Sheet, Toggle } from '../components/ui';
import { toast } from '../components/Toast';

const NAME: Record<Color, string> = { w: 'White', b: 'Black' };

function movesText(sans: string[], from = 0) {
  return sans
    .slice(from)
    .map((s, i) => {
      const ply = from + i;
      return ply % 2 === 0 ? `${ply / 2 + 1}.${s}` : i === 0 ? `${Math.floor(ply / 2) + 1}…${s}` : s;
    })
    .join(' ');
}

/** /repertoire/manage/:openingId — what you train in one opening, and what Rookie added. */
export function RepertoireManage({ openingId }: { openingId: string }) {
  const q = query(useRoute());
  const opening = getOpening(openingId);
  const inRep = useApp((s) => s.repertoire[openingId]);
  const custom = useApp((s) => (openingId.startsWith('rep:') ? s.customReps[openingId.slice(4)] : undefined));
  const stats = useApp((s) => s.repTrain[openingId]) ?? {};
  const growth = useApp((s) => s.repGrowth[openingId]);
  const excluded = useApp((s) => s.repExcluded[openingId]) ?? [];
  const setExcluded = useApp((s) => s.setRepExcluded);
  const removeGrowth = useApp((s) => s.removeRepGrowth);
  const resetTrain = useApp((s) => s.resetRepTrain);
  const toggleRepertoire = useApp((s) => s.toggleRepertoire);
  const saveRep = useApp((s) => s.saveRep);
  const profile = useApp((s) => s.learn.profile);
  const [confirm, setConfirm] = useState<null | 'reset' | 'remove'>(null);

  const side: Color = (q.get('side') as Color) ?? inRep?.side ?? custom?.side ?? opening?.side ?? 'w';
  const all = useMemo(() => (opening ? buildTree(opening, { growth }) : null), [opening, growth]);
  const training = useMemo(() => (opening ? buildTree(opening, { growth, excluded }) : null), [opening, growth, excluded]);

  if (!opening || !all || !training) {
    return (
      <div className="page">
        <Header title="Repertoire" backTo="/repertoire" />
        <Empty title="Opening not found" />
      </div>
    );
  }
  const sum = summary(training.lines, side, stats);
  const baseLines = opening.lines
    .map((l) => {
      try {
        return { id: l.id, name: l.name, sans: parseLine(opening, l.id).sans };
      } catch {
        return null;
      }
    })
    .filter((x): x is { id: string; name: string; sans: string[] } => !!x);
  const added = (growth?.log ?? []).filter((x) => growth?.paths.includes(x.path)).slice().reverse();
  const inPlan = profile && [profile.white, profile.vsE4, profile.vsD4].includes(openingId);

  const toggleLine = (id: string, on: boolean) => {
    const next = on ? excluded.filter((x) => x !== id) : [...excluded, id];
    if (next.length >= baseLines.length) {
      toast('Keep at least one line to train.');
      return;
    }
    setExcluded(openingId, next);
  };

  const makeCopy = () => {
    const id = uid('r');
    let rep = fromLibrary(opening, id, `My ${opening.name}`);
    rep = { ...rep, side };
    for (const p of growth?.paths ?? []) rep = addPath(rep, p.split(' '));
    for (const [k, note] of Object.entries(growth?.notes ?? {})) rep = setNote(rep, k.split(' '), note);
    saveRep(rep);
    toast('Editable copy created — change any move in the builder.');
    navigate(`/repertoire/${id}`);
  };

  return (
    <div className="page page-narrow">
      <Header title={opening.name} backTo="/repertoire" sub={`${NAME[side]}, ${sum.learnedLines} of ${sum.lines} lines learned, ${sum.due} move${sum.due === 1 ? '' : 's'} due`} />

      <div className="row mb12">
        <Button icon={<Shuffle size={16} />} onClick={() => navigate(`/reptrain/${openingId}/tree?side=${side}${sum.learnedLines ? '&only=learned' : ''}`)} disabled={!sum.learnedLines}>
          Practise
        </Button>
        <Button variant="secondary" icon={<BookOpen size={16} />} onClick={() => navigate(`/reptrain/${openingId}/learn?side=${side}`)} disabled={sum.learnedLines >= sum.lines}>
          Learn new lines
        </Button>
      </div>

      <section className="section">
        <h2 className="section-title">Lines you train</h2>
        <p className="muted small mb8">Switch a line off to stop practising it. Its moves stay in the opening; you can switch it back on any time.</p>
        <div className="list">
          {baseLines.map((l) => {
            const on = !excluded.includes(l.id);
            const learned = isLearned({ id: l.id, name: l.name, sans: l.sans }, side, stats);
            return (
              <div key={l.id} className={`list-item rep-manage-line${on ? '' : ' is-off'}`}>
                <span className="list-item-main">
                  <span className="list-item-title">{l.name}</span>
                  <span className="list-item-sub num">{movesText(l.sans.slice(0, 10))}{l.sans.length > 10 ? ' …' : ''}</span>
                  <span className={`small ${learned ? 'tone-text-best' : 'faint'}`}>{learned ? 'Learned' : 'Not learned yet'}</span>
                </span>
                <Toggle checked={on} onChange={(v) => toggleLine(l.id, v)} label={on ? 'On' : 'Off'} />
              </div>
            );
          })}
        </div>
      </section>

      <section className="section">
        <h2 className="section-title">
          <Sparkles size={18} className="inline-icon" /> Added by Rookie
        </h2>
        {added.length === 0 ? (
          <p className="muted small">Nothing yet. When you practise a line cleanly and know it well, Rookie extends it with the engine: one move deeper, or the opponent’s second- and third-best replies as new branches, always with your best answer.</p>
        ) : (
          <div className="list">
            {added.map((a) => {
              const sans = a.path.split(' ');
              const from = a.from ?? Math.max(0, sans.length - 2);
              return (
                <div key={a.path} className="list-item">
                  <span className="list-item-main">
                    <span className="list-item-title">{a.kind === 'branch' ? `New branch: ${moveLabel(from, sans[from])}` : 'One move deeper'}</span>
                    <span className="list-item-sub num">
                      <span className="faint">{movesText(sans.slice(Math.max(0, from - 2), from), Math.max(0, from - 2))} </span>
                      <strong>{movesText(sans, from)}</strong>
                    </span>
                    {growth?.notes[a.path] && <span className="faint small">{growth.notes[a.path]}</span>}
                  </span>
                  <Button size="sm" variant="ghost" icon={<Trash2 size={15} />} onClick={() => removeGrowth(openingId, key(sans.slice(0, from + 1)))}>
                    Remove
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="section">
        <h2 className="section-title">Change it</h2>
        <div className="stack">
          {custom ? (
            <Button variant="secondary" icon={<Pencil size={16} />} onClick={() => navigate(`/repertoire/${custom.id}`)}>
              Edit moves in the builder
            </Button>
          ) : (
            <Button variant="secondary" icon={<Copy size={16} />} onClick={makeCopy}>
              Make an editable copy
            </Button>
          )}
          {!custom && <p className="faint small">Library lines can’t be changed, but a copy can: change any move, add your own lines, delete branches.</p>}
          {inPlan && (
            <Button variant="secondary" onClick={() => navigate('/learn?change=1')}>
              Swap it for another opening in your Learn plan
            </Button>
          )}
          <Button variant="ghost" icon={<RotateCcw size={16} />} onClick={() => setConfirm('reset')}>
            Reset progress
          </Button>
          {inRep && (
            <Button variant="ghost" icon={<Trash2 size={16} />} onClick={() => setConfirm('remove')}>
              Remove from my repertoire
            </Button>
          )}
        </div>
      </section>

      <Sheet open={!!confirm} onClose={() => setConfirm(null)} title={confirm === 'reset' ? 'Reset this opening?' : 'Remove from your repertoire?'}>
        <p className="muted">
          {confirm === 'reset'
            ? 'Every move goes back to unlearned and Rookie’s additions are removed. The lines themselves stay.'
            : `${opening.name} leaves your repertoire and your training progress for it is cleared.${inPlan ? ' It stays in your Learn plan until you swap it.' : ''}`}
        </p>
        <div className="row mt16">
          <Button
            variant="danger"
            onClick={() => {
              resetTrain(openingId);
              if (confirm === 'remove' && inRep) toggleRepertoire(openingId, inRep.side);
              setConfirm(null);
              toast(confirm === 'reset' ? 'Progress reset.' : 'Removed from your repertoire.');
              if (confirm === 'remove') navigate('/repertoire');
            }}
          >
            {confirm === 'reset' ? 'Reset' : 'Remove'}
          </Button>
          <Button variant="ghost" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
