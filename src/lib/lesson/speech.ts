/**
 * Rookie's voice (Web Speech API) and the hook that ties narration to the
 * board: squares and moves light up as Rookie says them.
 */
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../store/app';
import type { Arrow, Mark } from '../../components/Board';
import { linkText, spokenText, type Tok } from './narration';

const synth: SpeechSynthesis | null = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
export const canSpeak = !!synth;

let voice: SpeechSynthesisVoice | null = null;
const PREFERRED = ['Samantha', 'Karen', 'Moira', 'Tessa', 'Daniel', 'Google US English', 'Microsoft Aria', 'Microsoft Jenny'];
function pickVoice() {
  if (!synth) return null;
  if (voice) return voice;
  const all = synth.getVoices().filter((v) => v.lang?.toLowerCase().startsWith('en'));
  voice = PREFERRED.map((n) => all.find((v) => v.name.includes(n))).find(Boolean) ?? all.find((v) => v.localService) ?? all[0] ?? null;
  return voice;
}
if (synth) synth.onvoiceschanged = () => {
  voice = null;
  pickVoice();
};

let primed = false;
/** iOS only allows speech that starts from a tap: call this from a pointer handler once. */
export function primeSpeech() {
  if (!synth || primed) return;
  primed = true;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  synth.speak(u);
}

export function stopSpeech() {
  synth?.cancel();
}

/**
 * Speak `text` whenever `key` changes. Returns how far it has got (a
 * character offset into `text`), or Infinity once done, muted or unsupported.
 */
export function useSpeech(key: string, text: string, enabled: boolean) {
  const [progress, setProgress] = useState(Infinity);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!synth || !enabled || !text.trim()) {
      setProgress(Infinity);
      return;
    }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    if (v) u.voice = v;
    u.rate = 1.03;
    u.pitch = 1.12;
    let sawBoundary = false;
    let started = false;
    let alive = true;
    let t1 = 0;
    u.onstart = () => {
      started = true;
      // No word events (some browsers): show everything rather than leave it dim.
      t1 = window.setTimeout(() => {
        if (!sawBoundary && alive) setProgress(Infinity);
      }, 450);
    };
    u.onboundary = (e) => {
      sawBoundary = true;
      if (alive) setProgress(e.charIndex + (e.charLength || 1));
    };
    u.onend = () => alive && setProgress(Infinity);
    u.onerror = () => alive && setProgress(Infinity);
    setProgress(0);
    synth.speak(u);
    // Blocked until a tap (iOS): try again on the first tap, and don't keep the text dim.
    const t2 = setTimeout(() => {
      if (!started && alive) {
        setProgress(Infinity);
        const again = () => {
          primeSpeech();
          setRetry((r) => r + 1);
        };
        window.addEventListener('pointerdown', again, { once: true });
      }
    }, 900);
    return () => {
      alive = false;
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, retry]);
  useEffect(() => () => synth?.cancel(), []);
  return progress;
}

export interface Narration {
  toks: Tok[];
  /** Index of the first token not yet spoken (toks.length when all are). */
  said: number;
  /** Board annotations for the words spoken so far. */
  arrows: Arrow[];
  marks: Mark[];
}

/**
 * Link the text to the board and speak it. Squares and moves named in the
 * text are returned as marks and arrows as soon as Rookie has said them.
 */
export function useNarration(key: string, text: string, fens: string[] = []): Narration {
  const enabled = useApp((s) => s.settings.narration !== false);
  const fenKey = fens.join('|');
  const linked = useMemo(() => linkText(text, fens), [text, fenKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const spoken = useMemo(() => spokenText(linked.toks), [linked]);
  const progress = useSpeech(`${key}|${text}`, spoken.text, enabled);
  const said = progress === Infinity ? linked.toks.length : spoken.starts.filter((s) => s < progress).length;
  // Only annotations whose words have been spoken.
  const arrows: Arrow[] = [];
  const marks: Mark[] = [];
  linked.toks.slice(0, said).forEach((t) => {
    if (t.kind === 'move' && !arrows.some((a) => a.from === t.from && a.to === t.to) && arrows.length < 3) arrows.push({ from: t.from, to: t.to, color: 'g' });
    if (t.kind === 'sq' && !marks.some((m) => m.sq === t.sq)) marks.push({ sq: t.sq, color: 'focus' });
  });
  return { toks: linked.toks, said, arrows, marks };
}
