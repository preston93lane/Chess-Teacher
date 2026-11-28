import { useApp, type BoardTheme, type ThemePref } from '../lib/store/app';
import { PIECE_SETS, pieceUrl } from '../lib/pieces';
import { MiniBoard } from './MiniBoard';
import { Segmented, Toggle } from './ui';

export const BOARD_THEMES: { id: BoardTheme; name: string }[] = [
  { id: 'slate', name: 'Slate' },
  { id: 'walnut', name: 'Walnut' },
  { id: 'brown', name: 'Brown' },
  { id: 'green', name: 'Tournament' },
  { id: 'blue', name: 'Ice' },
  { id: 'sage', name: 'Sage' },
  { id: 'purple', name: 'Lavender' },
  { id: 'coral', name: 'Coral' },
  { id: 'mono', name: 'Graphite' },
  { id: 'night', name: 'Night' },
];

const PREVIEW = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';

/**
 * Look-and-feel settings (theme, board, pieces, coordinates, move dots, sounds,
 * auto-queen). Used on the Settings screen and in the in-game pause sheet.
 */
export function AppearanceSettings({ compact = false }: { compact?: boolean }) {
  const s = useApp((x) => x.settings);
  const update = useApp((x) => x.updateSettings);
  const pieceSet = s.pieceSet ?? 'cburnett';
  return (
    <div className={compact ? 'appearance is-compact' : 'appearance'}>
      <div className="field">
        <span className="field-label">Theme</span>
        <Segmented
          value={s.theme}
          onChange={(v: ThemePref) => update({ theme: v })}
          options={[
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
            { value: 'system', label: 'System' },
          ]}
        />
      </div>
      <div className="field mt16">
        <span className="field-label">Board</span>
        <div className="theme-swatches">
          {BOARD_THEMES.map((t) => (
            <button key={t.id} className={`swatch${s.boardTheme === t.id ? ' is-on' : ''}`} onClick={() => update({ boardTheme: t.id })} aria-pressed={s.boardTheme === t.id}>
              <MiniBoard fen={PREVIEW} theme={t.id} />
              <span>{t.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="field mt16">
        <span className="field-label">Pieces</span>
        <div className="piece-sets">
          {PIECE_SETS.map((p) => (
            <button key={p.id} className={`piece-set${pieceSet === p.id ? ' is-on' : ''}`} onClick={() => update({ pieceSet: p.id })} aria-pressed={pieceSet === p.id}>
              <span className={`piece-set-demo board-${s.boardTheme}`}>
                <img src={pieceUrl(p.id, 'wN')} alt="" />
                <img src={pieceUrl(p.id, 'bQ')} alt="" />
              </span>
              <span>{p.name}</span>
            </button>
          ))}
        </div>
      </div>
      <Toggle checked={s.coordinates} onChange={(v) => update({ coordinates: v })} label="Board coordinates" />
      <Toggle checked={s.moveDots !== false} onChange={(v) => update({ moveDots: v })} label="Show possible moves" hint="Dots on the squares the selected piece can move to." />
      <Toggle checked={s.sound} onChange={(v) => update({ sound: v })} label="Sounds" />
      <Toggle checked={s.autoQueen} onChange={(v) => update({ autoQueen: v })} label="Always promote to a queen" />
    </div>
  );
}
