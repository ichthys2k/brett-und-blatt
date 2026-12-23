/*
 * Prüflauf für die Stadt (#2116, Etappe 5 des Ausbaus): findet, was beim Spielen nicht klappt, bevor es jemand merkt.
 * Rein aus dem Änderungsdokument und der Frage „ist hier frei?“; nichts wird dabei geändert.
 */
import { AUFTRAEGE, AUFTRAG_TITEL, spielbar, STATION_NAH } from './auftraege';
import type { WeltBau } from './types';
import { TIERE } from './wesen';
import { budgetJeZone, ZONE_BUDGET, ZONE_METER, zoneVon } from './zonen';

export interface Befund {
  art: 'auftrag' | 'station' | 'wesen' | 'zone';
  /** `false`: nur ein Hinweis. */
  fehler: boolean;
  text: string;
  /** Wohin die Kamera springen soll. */
  p: [number, number];
}

/** Weiter als so weit vom Start wird nicht nach Wegen gesucht. */
const SUCHWEITE = 250;
const RAND = 30;

/** Alle Meterfelder, die man vom Start aus zu Fuß erreicht, soweit sie für die Ziele nötig sind. */
export function erreichbar(frei: (x: number, z: number) => boolean, start: readonly [number, number], ziele: readonly (readonly [number, number])[]): (x: number, z: number, nah: number) => boolean {
  const punkte = [start, ...ziele];
  const grenze = (w: number) => Math.min(SUCHWEITE, Math.max(-SUCHWEITE, w));
  const x0 = Math.floor(grenze(Math.min(...punkte.map((p) => p[0])) - RAND));
  const x1 = Math.ceil(grenze(Math.max(...punkte.map((p) => p[0])) + RAND));
  const z0 = Math.floor(grenze(Math.min(...punkte.map((p) => p[1])) - RAND));
  const z1 = Math.ceil(grenze(Math.max(...punkte.map((p) => p[1])) + RAND));
  const breit = x1 - x0 + 1;
  const gesehen = new Uint8Array(breit * (z1 - z0 + 1));
  const da = new Uint8Array(gesehen.length);
  const offen: [number, number][] = [];
  const nimm = (x: number, z: number) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return;
    const i = (z - z0) * breit + (x - x0);
    if (gesehen[i]) return;
    gesehen[i] = 1;
    if (!frei(x, z)) return;
    da[i] = 1;
    offen.push([x, z]);
  };
  nimm(Math.round(start[0]), Math.round(start[1]));
  while (offen.length) {
    const [x, z] = offen.pop()!;
    nimm(x + 1, z);
    nimm(x - 1, z);
    nimm(x, z + 1);
    nimm(x, z - 1);
  }
  return (x, z, nah) => {
    for (let a = Math.ceil(x - nah); a <= x + nah; a += 1)
      for (let b = Math.ceil(z - nah); b <= z + nah; b += 1)
        if (a >= x0 && a <= x1 && b >= z0 && b <= z1 && da[(b - z0) * breit + (a - x0)] && Math.hypot(a - x, b - z) <= nah) return true;
    return false;
  };
}

export function pruefeStadt(doc: WeltBau, frei: (x: number, z: number) => boolean, start: readonly [number, number]): Befund[] {
  const befunde: Befund[] = [];
  const auftraege = doc.auftraege ?? [];
  const stationen = auftraege.flatMap((q) => q.s.map((p) => [p[0], p[2]] as const));
  const kommtHin = stationen.length ? erreichbar(frei, start, stationen) : null;
  for (const q of auftraege) {
    const name = AUFTRAG_TITEL[q.t]!;
    if (!spielbar(q)) befunde.push({ art: 'auftrag', fehler: true, text: `${name}: braucht noch ${AUFTRAEGE[q.a].min - q.s.length === 1 ? 'eine Station' : `${AUFTRAEGE[q.a].min - q.s.length} Stationen`}.`, p: [q.s[0]![0], q.s[0]![2]] });
    q.s.forEach((p, i) => {
      if (!kommtHin!(p[0], p[2], STATION_NAH)) befunde.push({ art: 'station', fehler: true, text: `${name}: Station ${i + 1} ist zu Fuß nicht erreichbar.`, p: [p[0], p[2]] });
    });
  }
  for (const w of doc.wesen ?? []) {
    let platz = 0;
    for (let k = 0; k < 24; k += 1) {
      const r = w.r * Math.sqrt((k + 0.5) / 24);
      if (frei(w.p[0] + Math.cos(k * 2.4) * r, w.p[2] + Math.sin(k * 2.4) * r)) platz += 1;
    }
    const wer = w.a === 'bewohner' ? 'Bewohner' : TIERE[w.a].name;
    if (platz < 6) befunde.push({ art: 'wesen', fehler: platz === 0, text: platz === 0 ? `${wer}: im Revier ist kein freier Platz.` : `${wer}: im Revier ist es sehr eng.`, p: [w.p[0], w.p[2]] });
  }
  const budget = budgetJeZone(doc.neu, doc.flaechen ?? [], doc.wirkungen ?? [], doc.wesen ?? [], auftraege);
  // Eine Stelle je Zone, um dorthin zu springen.
  const orte = new Map<string, [number, number]>();
  for (const t of doc.neu) orte.set(zoneVon(t.pos[0], t.pos[2]), [t.pos[0], t.pos[2]]);
  for (const [zone, punkte] of budget) {
    if (punkte <= ZONE_BUDGET * 0.9) continue;
    const [a, b] = zone.split(',').map(Number) as [number, number];
    const voll = punkte > ZONE_BUDGET;
    befunde.push({ art: 'zone', fehler: voll, text: voll ? `Eine Zone ist überfüllt (${punkte} von ${ZONE_BUDGET} Punkten): Auf Handys kann es ruckeln.` : `Eine Zone ist fast voll (${punkte} von ${ZONE_BUDGET} Punkten).`, p: orte.get(zone) ?? [(a + 0.5) * ZONE_METER, (b + 0.5) * ZONE_METER] });
  }
  return befunde.sort((a, b) => Number(b.fehler) - Number(a.fehler));
}
