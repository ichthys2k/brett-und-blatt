/** Der Einstieg: Mats' Satz zu jedem Handgriff und eine Fahne am Ziel. */
import { Icon } from '@brett-und-blatt/ui';
import { GUIDE_LINES, GUIDE_SPEAKER, guideStep, type Spot } from '@brett-und-blatt/graben';
import { useEffect, useRef, useState } from 'react';
import { guideTarget, type DigBinding } from '../graben';
import { DEPOSITS, areaOf, digSiteAt, guideSite, siteDistance } from '../grabgebiete';
import type { Marke } from '../karte/ansicht';

/** So lange steht ein Satz da; das Ziel oben bleibt. */
const LINE_MS = 14_000;

/** Kommt man so lange nicht weiter, steht der Satz noch einmal da. */
const REMIND_MS = 45_000;
/** Kurz über den Rand treten zählt nicht als Weglaufen. */
const AWAY_MS = 1_500;
/** Weiter weg ist jemand mit Absicht woanders. */
const AWAY_M = 100;
/** Auf dem Weg zum anderen Gebiet reicht die Fahne weiter: Zwischen den beiden liegen rund 250 m. */
const WAY_M = 500;
/** Auf dem Drachen oder Greif ist man schnell am Ziel vorbei: Die Fahne bleibt, bis man wirklich weit weg ist. */
const FLY_M = 1_000;

export interface DigGuide {
  /** Mats' Satz zum Handgriff, für den Platz des Ziels. */
  line: string | null;
  mark: Marke | null;
  /** Gebaut wird jetzt in der Werkstatt: Ihr Knopf leuchtet. */
  workshop: boolean;
}

/** `here`: im Gebiet. `feet`: wo die Figur ist, `null` in VR und Nebenwelten. `walks`: zu Fuß, nicht im Flug oder Boot. `say`: Satz neben dem Gebiet, wo es keinen Platz fürs Ziel gibt. */
export function useDigGuide(graben: DigBinding | undefined, here: boolean, feet: Spot | null, walks: boolean, say: (line: string) => void): DigGuide {
  // Wo es keinen Einstieg gibt (ohne `guide`), schweigt Mats.
  const step = graben?.guide ? guideStep(graben.bag, graben.gear, graben.work.stations, graben.work.now) : null;
  const area = graben ? areaOf(graben.work) : DEPOSITS;
  const site = feet && walks && digSiteAt(area, feet.x, feet.z);
  /** Beim Bohnerz gilt ein anderer Satz als auf dem Weg dorthin. */
  const key = step === 'iron:bog-iron' && site !== area.oreSite ? 'iron:way' : step;
  const last = useRef<string | null>(null);
  if (site) last.current = site;
  const said = useRef(new Set<string>());
  /** Der Handgriff von eben; ein doppelt laufender Effekt (Strict Mode) sagt ihn trotzdem. */
  const current = useRef<string | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const [mark, setMark] = useState<Marke | null>(null);
  const latest = useRef({ graben, feet, say });
  latest.current = { graben, feet, say };
  // „Neu anfangen“ bringt einen neuen Stand: Dann erklärt Mats alles noch einmal.
  const work = graben?.work;
  useEffect(() => said.current.clear(), [work]);

  useEffect(() => {
    setLine(null);
    // Beim Schmelzen gibt es nichts zu sagen; wer schon mit Eisen kommt, braucht keinen Einstieg mehr.
    if (!here || key === null || key === 'iron:wait' || (key === 'done' && said.current.size === 0)) {
      current.current = null;
      return undefined;
    }
    const text = GUIDE_LINES[key]!;
    const show = () => {
      setLine(text);
      timers.push(window.setTimeout(() => setLine(null), LINE_MS));
    };
    const timers: number[] = [];
    if (!said.current.has(key) || current.current === key) {
      said.current.add(key);
      show();
      latest.current.graben!.guide?.onSay(text);
    }
    current.current = key;
    const again = key === 'done' ? 0 : window.setInterval(show, REMIND_MS);
    return () => {
      window.clearInterval(again);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [key, work, here]);

  const goal = step === null ? null : guideSite(area, step);
  const outside = !here && goal !== null && step !== 'done' && said.current.size > 0 && feet !== null;
  /** Unterwegs zum anderen Gebiet, weil der nächste Handgriff dort ist. */
  const travels = outside && goal !== (last.current ?? goal) && siteDistance(area, goal, feet.x, feet.z) < (walks ? WAY_M : FLY_M);
  const away = outside && goal === (last.current ?? goal) && siteDistance(area, goal, feet.x, feet.z) < (walks ? AWAY_M : FLY_M);
  useEffect(() => {
    if (!away || !walks) return undefined;
    const timer = window.setTimeout(() => {
      latest.current.say(GUIDE_LINES.away!);
      latest.current.graben?.guide?.onSay(GUIDE_LINES.away!);
    }, AWAY_MS);
    return () => window.clearTimeout(timer);
  }, [away, walks]);

  // Nach jedem Stich neu, damit die Fahne nicht am gefällten Baum stehen bleibt.
  const bag = graben?.bag;
  useEffect(() => {
    const { graben: now, feet: at } = latest.current;
    const target = (here || travels || away) && now && step ? (guideTarget(step, now.work, at ?? area.start) ?? (away ? area.start : null)) : null;
    setMark((old) => (old?.x === target?.x && old?.z === target?.z ? old : target && { x: target.x, z: target.z, name: GUIDE_SPEAKER }));
  }, [area, away, travels, here, step, bag]);

  return { line, mark, workshop: here && (step === 'axe:make' || step === 'bench:make' || step === 'oven:make') };
}

/** Mats' Satz; er steht kurz an der Stelle des Ziels, auf Druck liest er ihn noch einmal vor. */
export function GuideCard({ line, guide }: { line: string; guide: DigBinding['guide'] }) {
  const inside = (
    <>
      {guide && <img src={guide.portrait} alt="" width={44} height={44} />}
      <span>{line}</span>
      {guide?.onRepeat && <Icon name="lautsprecher" size={20} />}
    </>
  );
  return guide?.onRepeat ? (
    <button type="button" className="mutschelbach-mats" data-mats="" aria-label={`${GUIDE_SPEAKER}: ${line} Noch einmal vorlesen`} onClick={guide.onRepeat}>{inside}</button>
  ) : (
    <div className="mutschelbach-mats" data-mats="" role="status">{inside}</div>
  );
}
