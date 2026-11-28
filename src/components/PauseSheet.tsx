import type { ReactNode } from 'react';
import { Play } from 'lucide-react';
import { AppearanceSettings } from './AppearanceSettings';
import { Button, Sheet } from './ui';

/** Mid-game pause: the clock stops while it's open, and look-and-feel settings can be changed. */
export function PauseSheet({ open, onClose, note, children }: { open: boolean; onClose: () => void; note?: string; children?: ReactNode }) {
  if (!open) return null;
  return (
    <Sheet open onClose={onClose} title="Paused">
      {note && <p className="muted small mb8">{note}</p>}
      <Button size="lg" icon={<Play size={18} />} onClick={onClose} style={{ width: '100%' }}>
        Resume
      </Button>
      <div className="pause-settings">
        <AppearanceSettings compact />
      </div>
      {children && <div className="row mt16">{children}</div>}
    </Sheet>
  );
}
