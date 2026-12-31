import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { ganz, weiter } from '../bauplan';

/*
 * Versuch (Testlink `#/welt/mutschelbach?spaeter=1`): Fernes wird erst nach dem Ladebild gebaut, in kleinen Häppchen je
 * Bild. Ohne den Schalter entsteht alles wie bisher in einem Zug. Hier darf nur liegen, was reine Kulisse ist (keine
 * Kollision), sonst liefe man durch noch nicht Gebautes.
 */

function gewaehlt(): boolean {
  const g = globalThis as { location?: { hash?: string; search?: string } };
  return /[?&]spaeter=1(&|$)/.test(`${g.location?.search ?? ''}${g.location?.hash ?? ''}`);
}

export const SPAETER: boolean = gewaehlt();

/** So viel Zeit darf ein Bild fürs Nachbauen nehmen (ms); nach einem ohnehin langen Bild weniger. */
const BUDGET_MS = 8;
const BUDGET_LANG_MS = 4;
/** Abstand zwischen zwei nachgebauten Figuren (ms). */
const FIGUR_PAUSE_MS = 150;

let steht = false;
let letzteFigur = 0;

/** Das Ladebild ist weg (oder die Stadt wird abgebaut). */
export function stadtSteht(ja: boolean): void {
  steht = ja;
}

/** Ob eine ferne Figur jetzt gebaut werden darf: erst nach dem Laden und eine nach der anderen. */
export function darfFigurBauen(): boolean {
  if (!SPAETER) return true;
  const jetzt = performance.now();
  if (!steht || jetzt - letzteFigur < FIGUR_PAUSE_MS) return false;
  letzteFigur = jetzt;
  return true;
}

/**
 * Wie `useMemo` für einen Bauplan. Mit dem Testschalter kommt zuerst `leer`, und gebaut wird nach dem Laden in Häppchen;
 * `eilt` (man ist schon nah dran) baut den Rest sofort.
 */
export function useSpaeter<T>(baue: () => Generator<void, T>, deps: readonly unknown[], leer: T, eilt: (x: number, z: number) => boolean): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sofort = useMemo(() => (SPAETER ? null : ganz(baue())), deps);
  const [fertig, setFertig] = useState<{ deps: readonly unknown[]; wert: T } | null>(null);
  const offen = useRef<{ deps: readonly unknown[]; bau: Generator<void, T> } | null>(null);
  const passt = (d: readonly unknown[]) => d.length === deps.length && d.every((x, i) => x === deps[i]);
  useFrame(({ camera }, dt) => {
    if (!SPAETER || (fertig && passt(fertig.deps))) return;
    const dringend = eilt(camera.position.x, camera.position.z);
    if (!steht && !dringend) return;
    if (!offen.current || !passt(offen.current.deps)) offen.current = { deps, bau: baue() };
    const { bau } = offen.current;
    const schritt = dringend ? { done: true as const, value: ganz(bau) } : weiter(bau, dt > 0.1 ? BUDGET_LANG_MS : BUDGET_MS);
    if (!schritt.done) return;
    offen.current = null;
    setFertig({ deps, wert: schritt.value });
  });
  return sofort ?? fertig?.wert ?? leer;
}
