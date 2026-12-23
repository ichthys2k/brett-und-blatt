import type { WeltBau } from '@brett-und-blatt/weltbau';
import { setzeAuftragMelder, setzeWeltBearbeiter, setzeWeltQuelle } from '@brett-und-blatt/world-mutschelbach';
import { BaustellenVerbindung } from './baustelle';
import './questSources';
import { countWorldEvent } from './questStore';
import { holeStandardBau } from './weltbauStandard';
import { bearbeiteteWelt, ladeBau } from './weltbauStore';

/** Höchstens so oft wird die Stadt beim Zuschauen neu aufgebaut. */
const TAKT = 1500;

/**
 * Lässt die Mehrspieler-Welt Mutschelbach die gemeinsame Stadt zeigen (#2116). Läuft die Baustelle, sieht man jede Änderung
 * live; sonst gilt der veröffentlichte Stand, und ohne den die im Editor gespeicherten Änderungen dieses Geräts.
 */
export async function anbinden(): Promise<void> {
  const standard = await holeStandardBau();
  let doc = standard ? standard.doc : null;
  setzeAuftragMelder(() => countWorldEvent('mutschelbach', 'auftrag'));
  setzeWeltBearbeiter((welt) => bearbeiteteWelt(welt, doc ?? ladeBau()));
  setzeWeltQuelle((melde) => {
    let gezeigt = doc ? JSON.stringify(doc) : '';
    let neuestes: WeltBau | null = null;
    let warte: ReturnType<typeof setTimeout> | undefined;
    let zuletzt = 0;
    const zeige = () => {
      warte = undefined;
      zuletzt = Date.now();
      const text = JSON.stringify(neuestes);
      if (text === gezeigt) return;
      gezeigt = text;
      doc = neuestes;
      melde();
    };
    const verbindung = new BaustellenVerbindung(null, (s) => {
      if (s.status !== 'live') return;
      neuestes = s.doc;
      warte ??= setTimeout(zeige, Math.max(0, zuletzt + TAKT - Date.now()));
    });
    return () => {
      clearTimeout(warte);
      verbindung.beende();
    };
  });
}
