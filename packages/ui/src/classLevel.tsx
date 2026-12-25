import { deriveItems, Rng, type ChoiceItem, type LearnItem } from '@brett-und-blatt/engine';
import { CLASS_LEVELS, classLevelName, type ClassLevel } from '@brett-und-blatt/engine/raetsel/levels';
import { SpeakButton } from './SpeakButton';
import { speakUiSequence, speechMode } from './speech';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

/*
 * Klassenstufe für die eingebauten Rätsel: einmal gefragt, nur auf diesem Gerät gemerkt (nicht im Pass, nicht auf dem Server) und
 * jederzeit änderbar. Eigener Lernstoff geht immer vor; dann wird gar nicht gefragt.
 */

const KEY = 'brett-und-blatt:klassenstufe';
const listeners = new Set<() => void>();

function read(): ClassLevel | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    const value = raw === null ? Number.NaN : Number(raw);
    return (CLASS_LEVELS as readonly number[]).includes(value) ? (value as ClassLevel) : memory;
  } catch {
    return memory;
  }
}

/** Ohne Speicher gilt die Wahl bis zum Neuladen. */
let memory: ClassLevel | null = null;

export function setClassLevel(level: ClassLevel): void {
  memory = level;
  try {
    window.localStorage.setItem(KEY, String(level));
  } catch {
    // ohne Speicher reicht `memory`
  }
  listeners.forEach((l) => l());
}

export function useClassLevel(): ClassLevel | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read,
    () => null,
  );
}

export async function loadClassRiddles(level: ClassLevel): Promise<ChoiceItem[]> {
  const { classRiddles } = await import('@brett-und-blatt/engine/raetsel');
  return classRiddles(level);
}

/** Ab so vielen eigenen Fragen gilt der eigene Lernstoff statt der Rätsel nach Klassenstufe. */
const OWN_MIN = 4;
const NONE: readonly LearnItem[] = [];

export interface RiddleStock {
  /** Womit gefragt wird: eigener Lernstoff, sonst die Rätsel der Stufe (gemischt), sonst leer. */
  items: readonly LearnItem[];
  /** Kein eigener Lernstoff: Es gilt die Klassenstufe. */
  byClass: boolean;
  level: ClassLevel | null;
  /** Vor der ersten Frage muss die Stufe noch gewählt werden. */
  needsLevel: boolean;
  /** Die Rätsel der Stufe werden noch geladen. */
  loading: boolean;
}

/** Der Fragenvorrat eines Rätsels: `own` ist der eigene Lernstoff (eigene Sammlung, importierte Pakete). */
export function useRiddleStock(own: readonly LearnItem[]): RiddleStock {
  const level = useClassLevel();
  const byClass = useMemo(() => own.length < 1 || deriveItems(own, 'choice', Rng.fromSeed('raetsel', 'eigen'), { wrongCount: 3 }).length < OWN_MIN, [own]);
  const [loaded, setLoaded] = useState<{ level: ClassLevel; items: ChoiceItem[] } | null>(null);
  useEffect(() => {
    if (!byClass || level === null) return;
    let cancelled = false;
    void loadClassRiddles(level).then((items) => {
      if (!cancelled) setLoaded({ level, items: Rng.fromSeed(String(Math.random()), 'raetsel').shuffle(items) });
    });
    return () => {
      cancelled = true;
    };
  }, [byClass, level]);
  const ready = loaded !== null && loaded.level === level;
  return {
    items: !byClass ? own : ready ? loaded.items : NONE,
    byClass,
    level,
    needsLevel: byClass && level === null,
    loading: byClass && level !== null && !ready,
  };
}

/**
 * Vorlesen im Rätselfenster: Lautsprecher-Knopf (fehlt, wenn „Vorlesen“ aus ist); mit `auto` (Kindergarten) wird jede neue Frage
 * gleich samt Antworten vorgelesen.
 */
export function RiddleVoice({ question, options, auto }: { question: string; options: readonly string[]; auto: boolean }) {
  const speak = () => void speakUiSequence([question, ...options], { force: true });
  useEffect(() => {
    if (auto && speechMode() !== 'off') speak();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question, options.join('|'), auto]);
  return <SpeakButton speak={speak} />;
}

/** Die Frage nach der Klassenstufe: ein Knopf je Stufe. */
export function ClassLevelChooser({ onPick, title = 'In welcher Klasse bist du?' }: { onPick?: (level: ClassLevel) => void; title?: string }) {
  const level = useClassLevel();
  const pick = useCallback(
    (next: ClassLevel) => {
      setClassLevel(next);
      onPick?.(next);
    },
    [onPick],
  );
  return (
    <div className="space-y-2" data-class-chooser>
      <p className="text-base font-semibold">{title}</p>
      <div className="grid grid-cols-7 gap-1.5">
        {CLASS_LEVELS.map((value) => (
          <button
            key={value}
            type="button"
            className={`bub-game-button min-h-11 min-w-11 ${value === 0 ? 'col-span-7' : ''} ${value === level ? 'bub-game-button-primary' : ''}`}
            aria-label={classLevelName(value)}
            aria-pressed={value === level}
            data-class-level={value}
            onClick={() => pick(value)}
          >
            {value === 0 ? '🧸 Kindergarten' : value}
          </button>
        ))}
      </div>
    </div>
  );
}
