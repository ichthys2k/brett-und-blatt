/** Was beide Graben-Proben teilen: Stand, Beutel, gewählter Stoff, Klänge und der Satz zur Sicherung. */
import { MATERIALS, type MaterialId } from '@brett-und-blatt/gelaende';
import { choiceAt, nextChoice, stepChoice, type Choice, type Deed, type DigWork } from '@brett-und-blatt/graben';
import type { SoundName } from '@brett-und-blatt/ui';
import { amountOf, type Bag, type Gear } from '@brett-und-blatt/werkort';
import { useCallback, useEffect, useState } from 'react';
import { sound } from '../../lib/sound';
import type { DigSource, SaveState } from './digSaver';
import { useDigSave } from './useDigSave';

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
  // Abgeben und Helfen lobt die Welt selbst, mit Ton.
  if (deed.kind === 'brought' || deed.kind === 'helped') return;
  if (deed.kind === 'slid') sound.play('aufbau-rutschen');
  else if (deed.kind === 'chopped' || deed.kind === 'wildChopped') sound.play('abbau-schlag-holz-a', { rate });
  else if (deed.kind === 'felled' || deed.kind === 'wildFelled') sound.play('aufbau-baum');
  else if (deed.kind === 'planted') sound.play('aufbau-pflanzen');
  else if (deed.kind === 'crafted') sound.play('basteln-fertig');
  else if (deed.kind === 'built' || deed.kind === 'cleared') sound.play('aufbau-werkbank');
  else if (deed.kind === 'stoked') sound.play('aufbau-ofen');
  else if (deed.kind === 'smelted' || (deed.kind === 'dug' && deed.wares > 0 && keyOf(deed.material) === 'bog-iron')) sound.play('aufbau-erz');
  else if (deed.kind === 'dug' && SOFT.has(keyOf(deed.material))) {
    const now = performance.now();
    if (now - shovelAt < SHOVEL_GAP_MS) return;
    shovelAt = now;
    sound.play('aufbau-graben', { rate });
  } else if (deed.kind === 'dug') sound.play(STONE[Math.floor(Math.random() * STONE.length)]!, { rate });
  else sound.play(deed.kind === 'dumped' || deed.kind === 'dropped' || deed.kind === 'discarded' || deed.kind === 'picked' ? 'kenney-aufprall-weich' : 'kenney-hud-geht-nicht', { volume: 0.6 });
}

export interface Digging {
  work: DigWork | null;
  bag: Bag | null;
  gear: Gear | null;
  chosen: Choice;
  warning: string | undefined;
  /** Dieses Fenster sichert den Stand. */
  saves: boolean;
  /** Zeigt Beutel und Werkzeug neu an. */
  refresh(): void;
  restart(): void;
  /** Nach jedem Bild mit Ereignissen: Klang, Beutel, Wahl. */
  dug(deeds: readonly Deed[]): void;
  make(make: (work: DigWork) => Deed | null): Deed | null;
  choose(slot: number): void;
  step(delta: -1 | 1): void;
}

/** Der eigene Stand auf diesem Gerät. */
export function useDigging(source: DigSource | null): Digging {
  const { work, state, restart } = useDigSave(source);
  return { ...useDigTools(work), warning: SAVE_NOTES[state], saves: state === 'ok', restart };
}

/** Beutel, Wahl und Klänge zu einem Werkort, gleich woher er kommt. */
export function useDigTools(work: DigWork | null): Omit<Digging, 'warning' | 'saves' | 'restart'> {
  const [bag, setBag] = useState<Bag | null>(null);
  const [chosen, setChosen] = useState<Choice>(MATERIALS[0]!.id);
  const [gear, setGear] = useState<Gear | null>(null);
  const show = useCallback(() => {
    setBag(work?.bag ?? null);
    setGear(work?.gear ?? null);
  }, [work]);
  useEffect(show, [show]);
  // Auch die Fabrik nimmt aus dem Beutel und legt hinein („Beutel abladen“), ohne sich hier zu melden. Unverändertes zeichnet nichts neu.
  useEffect(() => {
    const look = setInterval(show, 300);
    return () => clearInterval(look);
  }, [show]);
  const forest = Boolean(work?.forest);

  const dug = useCallback((deeds: readonly Deed[]) => {
    if (!work) return;
    show();
    for (const deed of deeds) {
      play(deed);
      // Wer mit einem leeren Fach schütten will, bekommt gleich eines mit Inhalt.
      if (deed.kind === 'refused' && deed.reason === 'empty') setChosen((now) => (now === 'sapling' ? now : (work.bag.materials.find(([, n]) => n > 0)?.[0] ?? now)));
      if (deed.kind === 'dug') setChosen((now) => nextChoice(work.bag, now, deed.material));
      // Wer nichts zum Schütten hat, kann gleich nachpflanzen.
      if (deed.kind === 'felled' && deed.saplings > 0) setChosen((now) => (now === 'sapling' || amountOf(work.bag.materials, now) > 0 ? now : 'sapling'));
    }
  }, [work, show]);
  const make = useCallback((how: (work: DigWork) => Deed | null) => {
    const deed = work && how(work);
    if (deed) play(deed);
    show();
    return deed;
  }, [work, show]);
  const choose = useCallback((slot: number) => setChosen((now) => (work && choiceAt(slot, forest, work.bag, now)) ?? now), [work, forest]);
  const step = useCallback((delta: -1 | 1) => setChosen((now) => (work ? stepChoice(now, delta, forest, work.bag) : now)), [work, forest]);
  return { work, bag, gear, make, chosen, refresh: show, dug, choose, step };
}
