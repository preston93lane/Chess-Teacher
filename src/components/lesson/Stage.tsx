import type { ReactNode } from 'react';
import { Check, Volume2, VolumeX, X } from 'lucide-react';
import { useApp } from '../../lib/store/app';
import { canSpeak, primeSpeech, stopSpeech } from '../../lib/lesson/speech';
import type { Tok } from '../../lib/lesson/narration';
import type { Mood } from '../../lib/path/types';
import { Rookie } from '../Mascot';

/**
 * The lesson stage: one fixed screen, never scrolls.
 *
 *   top bar      close · progress · voice
 *   narration    Rookie and what he's saying
 *   board        as big as the space allows
 *   tray         move list, answers or puzzle dots (optional)
 *   action bar   verdict and buttons
 *
 * Without a board, Rookie takes the middle of the screen.
 */
export function Stage({
  top,
  say,
  board,
  tray,
  actions,
  className = '',
  boardClass = '',
}: {
  top: ReactNode;
  say: ReactNode;
  board?: ReactNode;
  tray?: ReactNode;
  actions: ReactNode;
  className?: string;
  /** "is-right" / "is-wrong" flash the board. */
  boardClass?: string;
}) {
  return (
    <div className={`stage${board ? '' : ' is-talk'} ${className}`} onPointerDownCapture={primeSpeech}>
      <div className="stage-top">{top}</div>
      {board ? (
        <>
          <div className="stage-say">{say}</div>
          <div className="stage-board">
            <div className={`stage-board-sq ${boardClass}`}>{board}</div>
          </div>
        </>
      ) : (
        <div className="stage-hero">{say}</div>
      )}
      {tray ? <div className="stage-tray">{tray}</div> : <div className="stage-tray is-empty" />}
      {actions}
    </div>
  );
}

export function StageTop({ progress, onClose, right, label }: { progress: number; onClose: () => void; right?: ReactNode; label?: string }) {
  return (
    <>
      <button className="stage-icon" aria-label="Close" onClick={onClose}>
        <X size={24} />
      </button>
      <div className="stage-progress" role="progressbar" aria-label={label ?? 'Lesson progress'} aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${Math.max(3, Math.min(1, progress) * 100)}%` }} />
      </div>
      <VoiceToggle />
      {right}
    </>
  );
}

export function VoiceToggle() {
  const on = useApp((s) => s.settings.narration !== false);
  const update = useApp((s) => s.updateSettings);
  if (!canSpeak) return null;
  return (
    <button
      className={`stage-icon${on ? ' is-on' : ''}`}
      aria-label={on ? 'Mute Rookie' : 'Let Rookie speak'}
      aria-pressed={on}
      onClick={() => {
        if (on) stopSpeech();
        update({ narration: !on });
      }}
    >
      {on ? <Volume2 size={22} /> : <VolumeX size={22} />}
    </button>
  );
}

/** Rookie and his speech bubble. Words fill in as he says them. */
export function Say({
  toks,
  said = Infinity,
  mood = 'happy',
  tag,
  beat,
  onTap,
  crown,
  lead,
}: {
  toks: Tok[];
  said?: number;
  mood?: Mood;
  /** Tactic label pinned to the bubble: "Fork", "Pin"… */
  tag?: string;
  /** Position within a run of beats (shows dots when there are several). */
  beat?: { i: number; n: number };
  /** Tap the bubble to move on. */
  onTap?: () => void;
  crown?: boolean;
  /** Bold lead-in before the text, e.g. the move being described. */
  lead?: string;
}) {
  const plain = toks.map((t) => t.t).join('');
  // Don't repeat the move if the sentence already starts with it.
  const bare = (x: string) => x.trimStart().replace(/^(\d+\.(\.\.)?|…|\.\.\.)\s*/, '');
  const showLead = !!lead && !bare(plain).startsWith(bare(lead));
  const length = plain.length + (showLead ? lead!.length : 0) + (tag?.length ?? 0);
  return (
    <div className={`say${onTap ? ' is-tappable' : ''}`}>
      <Rookie mood={mood} size={58} crown={crown} className="say-rookie" />
      <div
        className={`say-bubble${length > 150 ? ' is-long' : ''}`}
        onClick={onTap}
        role={onTap ? 'button' : undefined}
        tabIndex={onTap ? 0 : undefined}
        onKeyDown={onTap ? (e) => (e.key === 'Enter' || e.key === ' ') && onTap() : undefined}
      >
        <p className="say-text" aria-live="polite">
          {tag && <span className="say-tag">{tag}</span>}
          {showLead && <b className="say-lead">{lead} </b>}
          {toks.map((t, i) => {
            const dim = i >= said ? ' is-ahead' : '';
            if (t.kind === 'sq')
              return (
                <span key={i} className={`tk-sq${dim}`}>
                  {t.t}
                </span>
              );
            if (t.kind === 'move')
              return (
                <span key={i} className={`tk-move${dim}`}>
                  {t.t}
                </span>
              );
            return (
              <span key={i} className={dim ? 'is-ahead' : undefined}>
                {t.t}
              </span>
            );
          })}
        </p>
        {beat && beat.n > 1 && (
          <span className="say-beats" aria-label={`${beat.i + 1} of ${beat.n}`}>
            {Array.from({ length: beat.n }, (_, k) => (
              <i key={k} className={k === beat.i ? 'is-on' : k < beat.i ? 'is-past' : ''} />
            ))}
          </span>
        )}
      </div>
    </div>
  );
}

export type ActionTone = 'idle' | 'good' | 'bad';

/** The bottom bar: a short verdict on the left, buttons on the right. */
export function ActionBar({ tone = 'idle', title, note, turn, children }: { tone?: ActionTone; title?: string; note?: string; turn?: 'w' | 'b'; children?: ReactNode }) {
  return (
    <div className={`stage-actions is-${tone}`}>
      {turn && (
        <div className="stage-verdict is-turn">
          <b>
            <i className={`turn-dot is-${turn}`} />
            Your turn
          </b>
          <span>{note ?? `${turn === 'w' ? 'White' : 'Black'} to move`}</span>
        </div>
      )}
      {!turn && (title || note) && (
        <div className="stage-verdict">
          {title && (
            <b>
              {tone === 'good' && <Check size={20} strokeWidth={3} />}
              {tone === 'bad' && <X size={20} strokeWidth={3} />}
              {title}
            </b>
          )}
          {note && <span>{note}</span>}
        </div>
      )}
      <div className="stage-buttons">{children}</div>
    </div>
  );
}

/** A big action button in the bar. */
export function StageButton({ children, onClick, kind = 'primary', disabled, label, icon }: { children?: ReactNode; onClick?: () => void; kind?: 'primary' | 'quiet' | 'icon'; disabled?: boolean; label?: string; icon?: ReactNode }) {
  return (
    <button className={`stage-btn is-${kind}`} onClick={onClick} disabled={disabled} aria-label={label}>
      {icon}
      {children}
    </button>
  );
}
