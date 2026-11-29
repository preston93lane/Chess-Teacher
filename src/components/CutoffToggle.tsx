import { Grid3x3 } from 'lucide-react';
import { useApp } from '../lib/store/app';

/** Toggle for the red “cut-off squares” overlay in endgame practice. */
export function CutoffToggle() {
  const on = useApp((s) => s.settings.cutoffSquares !== false);
  const update = useApp((s) => s.updateSettings);
  return (
    <button className={`cutoff-toggle${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => update({ cutoffSquares: !on })} title="Tint the squares your pieces cover">
      <Grid3x3 size={15} /> Cut-off squares
    </button>
  );
}

/** Whether the overlay is on. */
export const useCutoff = () => useApp((s) => s.settings.cutoffSquares !== false);
