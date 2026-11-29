import { Grid3x3 } from 'lucide-react';
import { useApp } from '../lib/store/app';

/** Toggle for the red “cut-off squares” overlay in endgame practice. */
export function CutoffToggle({ compact = false }: { compact?: boolean }) {
  const on = useApp((s) => s.settings.cutoffSquares !== false);
  const update = useApp((s) => s.updateSettings);
  return (
    <button
      className={`cutoff-toggle${on ? ' is-on' : ''}${compact ? ' is-compact' : ''}`}
      aria-pressed={on}
      aria-label="Cut-off squares"
      onClick={() => update({ cutoffSquares: !on })}
      title="Tint the squares your pieces cover"
    >
      <Grid3x3 size={compact ? 18 : 15} /> {!compact && 'Cut-off squares'}
    </button>
  );
}

/** Whether the overlay is on. */
export const useCutoff = () => useApp((s) => s.settings.cutoffSquares !== false);
