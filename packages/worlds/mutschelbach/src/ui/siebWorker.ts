/* Rechnet die Sichttabelle der neuen Stadt abseits vom Zeichnen (#2945, `siebPlan.ts`). */
import { Sichttabelle, type Kasten } from '../stadtNeu/sicht';
import type { Welt } from '../welt';
import type { SiebAntwort, SiebFrage } from './siebPlan';

export type SiebNachricht = { teile: Welt['teile']; haeuser: Welt['zeilenHaeuser'] } | SiebFrage;

const faden = self as unknown as { onmessage: ((e: MessageEvent<SiebNachricht>) => void) | null; postMessage(antwort: SiebAntwort): void };
let tabelle: Sichttabelle | undefined;
// Die Tabelle merkt sich je Kasten: Derselbe Kasten muss dasselbe Feld bleiben.
const kaesten: Kasten[] = [];

faden.onmessage = ({ data }) => {
  if ('teile' in data) {
    tabelle = new Sichttabelle(data.teile, data.haeuser);
    return;
  }
  const { zelle, ab } = data;
  const verdeckt = data.kaesten.map((k, n) => tabelle!.verdeckt(zelle, (kaesten[ab + n] ??= k)));
  faden.postMessage({ zelle, ab, verdeckt });
};
