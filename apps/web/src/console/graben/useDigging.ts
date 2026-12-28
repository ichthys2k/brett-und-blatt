/** Was beide Graben-Proben teilen: Stand, Beutel, gewählter Stoff, Klänge und der Satz zur Sicherung. */
import { MATERIALS, type MaterialId } from '@brett-und-blatt/gelaende';
import { materialAt, nextChoice, slotOf, type Deed, type DigWork } from '@brett-und-blatt/graben';
import type { SoundName } from '@brett-und-blatt/ui';
import type { Bag } from '@brett-und-blatt/werkort';
import { useCallback, useEffect, useState } from 'react';
import { sound } from '../../lib/sound';
import { useDigSave, type DigSource, type SaveState } from './useDigSave';

const SAVE_NOTES: Partial<Record<SaveState, string>> = {
  foreign: 'Die Grube ist in einem anderen Fenster offen. Hier wird nichts gespeichert.',
  unreadable: 'Der gespeicherte Stand lässt sich nicht lesen. Er bleibt liegen, hier wird nichts gespeichert.',
  blocked: 'Dieser Browser speichert nichts. Beim Neuladen ist die Grube weg.',
  full: 'Der Speicher ist voll. Die letzten Änderungen sind nicht gesichert.',
};

/** Hier klingt die Schaufel, alles andere ist Stein. */
const SOFT = new Set(['soil', 'clay', 'river-sand']);
/** Der Schaufelklang dauert eine Sekunde, gestochen wird viermal je Sekunde: nur jeder zweite Stich klingt. */
const SHOVEL_GAP_MS = 450;
let shovelAt = -SHOVEL_GAP_MS;
const STONE: readonly SoundName[] = ['abbau-schlag-stein-b', 'abbau-schlag-stein-c'];

export const keyOf = (material: MaterialId): string => MATERIALS.find((m) => m.id === material)!.key;

function play(deed: Deed): void {
  const rate = 0.94 + Math.random() * 0.12;
  if (deed.kind === 'slid') sound.play('aufbau-rutschen');
  else if (deed.kind === 'dug' && SOFT.has(keyOf(deed.material))) {
    const now = performance.now();
    if (now - shovelAt < SHOVEL_GAP_MS) return;
    shovelAt = now;
    sound.play('aufbau-graben', { rate });
  } else if (deed.kind === 'dug') sound.play(STONE[Math.floor(Math.random() * STONE.length)]!, { rate });
  else sound.play(deed.kind === 'dumped' ? 'kenney-aufprall-weich' : 'kenney-hud-geht-nicht', { volume: 0.6 });
}

export interface Digging {
  work: DigWork | null;
  bag: Bag | null;
  chosen: MaterialId;
  warning: string | undefined;
  restart(): void;
  /** Nach jedem Bild mit Ereignissen: Klang, Beutel, Wahl. */
  dug(deeds: readonly Deed[]): void;
  choose(slot: number): void;
  step(delta: -1 | 1): void;
}

export function useDigging(source: DigSource | null): Digging {
  const { work, state, restart } = useDigSave(source);
  const [bag, setBag] = useState<Bag | null>(null);
  const [chosen, setChosen] = useState<MaterialId>(MATERIALS[0]!.id);
  useEffect(() => setBag(work?.bag ?? null), [work]);

  const dug = useCallback((deeds: readonly Deed[]) => {
    if (!work) return;
    setBag(work.bag);
    for (const deed of deeds) {
      play(deed);
      if (deed.kind === 'dug') setChosen((now) => nextChoice(work.bag, now, deed.material));
    }
  }, [work]);
  const choose = useCallback((slot: number) => setChosen((now) => materialAt(slot) ?? now), []);
  const step = useCallback((delta: -1 | 1) => setChosen((now) => MATERIALS[(slotOf(now) + delta + MATERIALS.length) % MATERIALS.length]!.id), []);
  return { work, bag, chosen, warning: SAVE_NOTES[state], restart, dug, choose, step };
}
