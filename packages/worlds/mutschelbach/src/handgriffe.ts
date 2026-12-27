/*
 * Die Handgriffe der zweiten Welle (#2452): werfen, angeln, wiegen, Trittsteine, Licht lenken, Tiere führen. Reine Logik;
 * `auftraege.ts` reicht diese Arten hierher weiter. Bedienung überall gleich: Der erste Knopf (E, LT, Finger) tut etwas, der
 * zweite (R, Steuerkreuz rechts) wählt etwas anderes. Es gibt kein Zielen auf Zeit, keinen Zufall und nichts zu verlieren.
 * Gemeldet werden nur erledigte Teile; alles andere (`Lage`) gilt nur für den Besuch.
 */
import { SNOWBALL, simulateThrow, type ThrowParams, type Vec3 } from '@brett-und-blatt/welt3d/light';
import type { AuftragsAktion, AuftragsTafel, Lage } from './auftraege';
import type { AuftragsMechanik, Ortspunkt, Zelle } from './auftragsDaten';
import { standHoehe } from './bruecke';
import type { Stelle } from './geschichtsort';
import { uferZ } from './muehle';
import { WASSER_Y } from './relief';
import type { Welt } from './welt';
import { bergAktiv, bergBau, bergPlaetze, bergTafel, bergTeile, bergTun, istBerghandgriff, type Berghandgriff } from './handgriffe3';
import { istLernhandgriff, lernAktiv, lernBau, lernHinweis, lernPlaetze, lernTafel, lernTeile, lernTun, type Lernhandgriff } from './handgriffe2';

export type Handgriff = Extract<AuftragsMechanik, { art: 'werfen' | 'angeln' | 'wiegen' | 'trittsteine' | 'spiegel' | 'huetten' }> | Lernhandgriff | Berghandgriff;
type Art<A extends Handgriff['art']> = Extract<Handgriff, { art: A }>;

export const istHandgriff = (m: AuftragsMechanik): m is Handgriff =>
  m.art === 'werfen' || m.art === 'angeln' || m.art === 'wiegen' || m.art === 'trittsteine' || m.art === 'spiegel' || m.art === 'huetten' || istLernhandgriff(m) || istBerghandgriff(m);

const komma = (n: number): string => String(n).replace('.', ',');

// --- Werfen ---

/** Wo die Körbe stehen, gesehen von der Wurflinie (Blick nach Norden). */
export const KORB_ORTE: readonly (readonly [dx: number, dz: number])[] = [
  [-1.8, -4.6],
  [0, -5.2],
  [1.8, -4.6],
];
export const KORB_HOEHE = 0.55;
export const HAND_HOEHE = 1.3;
const SAECKCHEN: ThrowParams = { ...SNOWBALL, radius: 0.14, minSpeed: 3, maxSpeed: 12 };
const BOGEN = 0.75;

/**
 * Die Flugbahn zum gewählten Korb: Gezielt wird von allein, gesucht ist nur die Stärke, mit der das Säckchen auf Korbhöhe
 * genau dort ankommt. `von` ist die Hand, `nach` die Korböffnung (auf Höhe 0 gerechnet ab dem Boden).
 */
export function wurfBahn(von: Vec3, nach: Vec3): Vec3[] {
  const [dx, dz] = [nach[0] - von[0], nach[2] - von[2]];
  const weite = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, -dz);
  let [unten, oben] = [0.001, 1];
  let bahn: Vec3[] = [];
  for (let i = 0; i < 18; i += 1) {
    const power = (unten + oben) / 2;
    const r = simulateThrow([0, von[1], 0], { yaw, pitch: BOGEN, power }, SAECKCHEN, () => [], 3)!;
    // Der erste Punkt, an dem es im Fallen wieder auf Korbhöhe ist.
    const ende = r.points.findIndex((p, j) => j > 0 && p[1] < r.points[j - 1]![1] && p[1] <= nach[1]);
    bahn = r.points.slice(0, ende < 0 ? r.points.length : ende + 1);
    const letzter = bahn.at(-1)!;
    if (Math.hypot(letzter[0], letzter[2]) < weite) unten = power;
    else oben = power;
  }
  return bahn.map(([x, y, z]) => [von[0] + x, y, von[2] + z] as Vec3);
}

export const wurfrunde = (m: Art<'werfen'>, erledigt: ReadonlySet<string>) => m.runden.find((r) => !erledigt.has(r.teil)) ?? null;

export const gewaehlterKorb = (lage: Lage): number => (lage.wahl ?? 0) % 3;

// --- Angeln ---

/** Der nächste Fisch ab `ab`, dessen Zahl noch nicht im Eimer liegt. Die Reihenfolge steht fest. */
function naechsterFisch(m: Art<'angeln'>, erledigt: ReadonlySet<string>, ab: number): number {
  for (let i = 0; i < m.fische.length; i += 1) {
    const nr = (ab + i) % m.fische.length;
    const teil = m.fische[nr]!.teil;
    if (!teil || !erledigt.has(teil)) return nr;
  }
  return ab % m.fische.length;
}

// --- Wiegen ---

export const GEWICHTE: readonly number[] = [500, 200, 100, 50];
/** Zur Wahl stehen die Gewichte und das Herunternehmen. */
const AUFLEGE_WAHL = GEWICHTE.length + 1;

export const waagerunde = (m: Art<'wiegen'>, erledigt: ReadonlySet<string>) => m.runden.find((r) => !erledigt.has(r.teil)) ?? null;

export function waagestand(m: Art<'wiegen'>, erledigt: ReadonlySet<string>, lage: Lage): { links: number; rechts: number } | null {
  const r = waagerunde(m, erledigt);
  return r ? { links: r.pakete * r.paket + r.dazu, rechts: (lage.gewichte ?? []).reduce((a, b) => a + b, 0) } : null;
}

export const gramm = (g: number): string => (g >= 1000 ? `${komma(g / 1000)} kg` : `${g} g`);

// --- Licht ---

export type Richtung = readonly [dc: number, dz: number];

export const stellung = (m: Art<'spiegel'>, id: string, gedreht: readonly string[] = []): '/' | '\\' => {
  const start = m.spiegel.find((s) => s.id === id)!.start;
  return gedreht.includes(id) ? (start === '/' ? '\\' : '/') : start;
};

/** So weit (Meter) stehen Spiegel und Laternen nördlich ihrer Stelle, damit die Figur sie nicht verdeckt. */
export const SPIEGEL_VERSATZ = 1.2;

/** Verfolgt den Strahl von der Laterne: Zellen, durch die er läuft, und welche Laterne er trifft. */
export function strahl(m: Art<'spiegel'>, gedreht: readonly string[] = []): { weg: Zelle[]; trifft: string | null } {
  let [c, r] = m.quelle;
  let [dc, dr] = [1, 0] as Richtung;
  const weg: Zelle[] = [[c, r]];
  const alle = [...m.spiegel.map((s) => s.zelle), ...m.fenster.map((f) => f.zelle), m.quelle];
  const grenze = [Math.min(...alle.map((z) => z[0])), Math.max(...alle.map((z) => z[0])), Math.min(...alle.map((z) => z[1])), Math.max(...alle.map((z) => z[1]))] as const;
  for (let schritt = 0; schritt < 40; schritt += 1) {
    [c, r] = [c + dc, r + dr];
    if (c < grenze[0] || c > grenze[1] || r < grenze[2] || r > grenze[3]) break;
    weg.push([c, r]);
    const fenster = m.fenster.find((f) => f.zelle[0] === c && f.zelle[1] === r);
    if (fenster) return { weg, trifft: fenster.teil };
    const spiegel = m.spiegel.find((s) => s.zelle[0] === c && s.zelle[1] === r);
    // „\“ lenkt Ost nach Süd, „/“ lenkt Ost nach Nord (Süden ist unten).
    if (spiegel) [dc, dr] = stellung(m, spiegel.id, gedreht) === '\\' ? [dr, dc] : [-dr, -dc];
  }
  return { weg, trifft: null };
}

// --- Tiere führen ---

export const gatterFuer = (m: Art<'huetten'>, zahl: number): string | null => m.gatter.find((g) => zahl % g.teiler === 0)?.id ?? null;

export const teilerHinweis = (teiler: number): string =>
  teiler === 3 ? 'Durch 3: Zähle die Ziffern zusammen. Geht die Summe durch 3?' : teiler === 2 ? 'Durch 2: Die letzte Ziffer ist 0, 2, 4, 6 oder 8.' : 'Durch 5: Die letzte Ziffer ist 0 oder 5.';

// --- Gemeinsame Schnittstelle ---

export function handgriffTeile(m: Handgriff): string[] {
  if (istLernhandgriff(m)) return lernTeile(m);
  if (istBerghandgriff(m)) return bergTeile(m);
  switch (m.art) {
    case 'werfen':
    case 'wiegen':
      return m.runden.map((r) => r.teil);
    case 'angeln':
      return m.fische.flatMap((f) => (f.teil ? [f.teil] : []));
    case 'trittsteine':
      return m.steine.map((s) => s.teil);
    case 'spiegel':
      return m.fenster.map((f) => f.teil);
    case 'huetten':
      return m.tiere.map((t) => t.teil);
  }
}

/** Wo eine Gitterzelle liegt, wenn das Gitter bei `ursprung` beginnt. */
export const zellenOrt = (ursprung: Ortspunkt, zelle: number, [c, r]: Zelle): Ortspunkt => [ursprung[0] + (c - 1) * zelle, ursprung[1] + (r - 1) * zelle];

/** Alle Punkte, um die herum Gebautes zählt. */
export function handgriffPlaetze(m: Handgriff): Ortspunkt[] {
  if (istLernhandgriff(m)) return lernPlaetze(m);
  if (istBerghandgriff(m)) return bergPlaetze(m);
  switch (m.art) {
    case 'werfen':
      return [m.linie.platz, ...KORB_ORTE.map(([dx, dz]) => [m.linie.platz[0] + dx, m.linie.platz[1] + dz] as Ortspunkt)];
    case 'angeln':
      return [[m.stelle.platz[0], 270]];
    case 'wiegen':
      return [m.waage.platz];
    case 'trittsteine':
      return m.steine.map((s) => s.platz);
    case 'spiegel':
      return [m.quelle, ...m.spiegel.map((s) => s.zelle), ...m.fenster.map((f) => f.zelle)].map((z) => zellenOrt(m.ursprung, m.zelle, z));
    case 'huetten':
      return [...m.tiere.map((t) => t.platz), ...m.gatter.map((g) => g.platz)];
  }
}

export interface Bauhilfe {
  stationen: Record<string, Stelle>;
  funde: Record<string, Stelle>;
  frei: (x: number, z: number) => boolean;
  setze: (id: string, wunsch: Ortspunkt, passt?: (x: number, z: number) => boolean) => boolean;
}

/** Stellt die Stellen in die Welt; `false`: kein Platz. */
export function handgriffBau(welt: Welt, m: Handgriff, h: Bauhilfe): boolean {
  if (istLernhandgriff(m)) return lernBau(welt, m, h);
  if (istBerghandgriff(m)) return bergBau(m, h);
  switch (m.art) {
    case 'werfen':
      // Auch für die Körbe muss Platz sein.
      return h.setze(m.linie.id, m.linie.platz, (x, z) => KORB_ORTE.every(([dx, dz]) => h.frei(x + dx, z + dz)));
    case 'angeln': {
      for (const d of [0, 2, -2, 4, -4, 6, -6]) {
        const x = m.stelle.platz[0] + d;
        const u = uferZ(welt, x);
        if (u === null || !h.frei(x, u - 0.9)) continue;
        h.stationen[m.stelle.id] = { x, y: standHoehe(welt.relief, x, u - 0.9), z: u - 0.9 };
        h.funde[m.stelle.id] = { x, y: WASSER_Y, z: u + 1.2 };
        return true;
      }
      return false;
    }
    case 'wiegen':
      return h.setze(m.waage.id, m.waage.platz);
    case 'trittsteine':
      return m.steine.every((s) => h.setze(s.teil, s.platz));
    case 'huetten':
      return m.tiere.every((t) => h.setze(t.teil, t.platz)) && m.gatter.every((g) => h.setze(g.id, g.platz));
    case 'spiegel': {
      // Das Gitter rückt nur als Ganzes, sonst stimmen die Winkel nicht.
      const zellen = [m.quelle, ...m.spiegel.map((s) => s.zelle), ...m.fenster.map((f) => f.zelle)];
      for (let r = 0; r <= 9; r += 1) {
        for (let i = 0; i < (r ? 12 : 1); i += 1) {
          const ursprung: Ortspunkt = [m.ursprung[0] + Math.cos((i * Math.PI) / 6) * r, m.ursprung[1] + Math.sin((i * Math.PI) / 6) * r];
          if (!zellen.every((z) => h.frei(...zellenOrt(ursprung, m.zelle, z)))) continue;
          for (const s of m.spiegel) {
            const [x, z] = zellenOrt(ursprung, m.zelle, s.zelle);
            h.stationen[s.id] = { x, y: standHoehe(welt.relief, x, z), z };
          }
          for (const f of [...m.fenster, { teil: 'quelle', zelle: m.quelle }]) {
            const [x, z] = zellenOrt(ursprung, m.zelle, f.zelle);
            h.funde[f.teil] = { x, y: standHoehe(welt.relief, x, z), z };
          }
          return true;
        }
      }
      return false;
    }
  }
}

/** Die Stellen, an denen während der Tat etwas zu tun ist. */
export function handgriffAktiv(m: Handgriff, erledigt: ReadonlySet<string>): string[] {
  if (istLernhandgriff(m)) return lernAktiv(m, erledigt);
  if (istBerghandgriff(m)) return bergAktiv(m, erledigt);
  const offen = handgriffTeile(m).some((t) => !erledigt.has(t));
  switch (m.art) {
    case 'werfen':
      return offen ? [m.linie.id] : [];
    case 'angeln':
      return offen ? [m.stelle.id] : [];
    case 'wiegen':
      return offen ? [m.waage.id] : [];
    case 'spiegel':
      return offen ? m.spiegel.map((s) => s.id) : [];
    case 'trittsteine':
      return m.steine.filter((s) => !erledigt.has(s.teil)).map((s) => s.teil);
    case 'huetten':
      return offen ? [...m.tiere.filter((t) => !erledigt.has(t.teil)).map((t) => t.teil), ...m.gatter.map((g) => g.id)] : [];
  }
}

export function handgriffTafel(m: Handgriff, erledigt: ReadonlySet<string>, lage: Lage, station: string): AuftragsTafel | null {
  if (istLernhandgriff(m)) return lernTafel(m, erledigt, lage, station);
  if (istBerghandgriff(m)) return bergTafel(m, erledigt, lage, station);
  switch (m.art) {
    case 'werfen': {
      const r = wurfrunde(m, erledigt)!;
      const nr = gewaehlterKorb(lage);
      return {
        titel: `Säckchen: ${r.rechnung}`,
        text: `Körbe: ${r.koerbe.map(komma).join(' | ')}. Gewählt ist der ${['linke', 'mittlere', 'rechte'][nr]} mit ${komma(r.koerbe[nr]!)}.`,
        knoepfe: [
          { label: `Auf Korb ${komma(r.koerbe[nr]!)} werfen`, aktion: { art: 'werfen' } },
          { label: 'Anderer Korb', aktion: { art: 'weiter' } },
        ],
      };
    }
    case 'angeln': {
      if (lage.fisch === undefined || lage.fisch === null) return { titel: m.stelle.name, text: 'Holzfische mit Zahlen schwimmen hier. Primzahlen kommen in den Eimer.', knoepfe: [{ label: 'Angel auswerfen', aktion: { art: 'auswerfen' } }] };
      const f = m.fische[lage.fisch]!;
      return {
        titel: `Am Haken: die ${f.zahl}`,
        text: 'Ist das eine Primzahl? Eine Primzahl hat genau zwei Teiler.',
        knoepfe: [
          { label: 'In den Eimer', aktion: { art: 'fang', behalten: true } },
          { label: 'Zurück ins Wasser', aktion: { art: 'fang', behalten: false } },
        ],
      };
    }
    case 'wiegen': {
      const r = waagerunde(m, erledigt)!;
      const { links, rechts } = waagestand(m, erledigt, lage)!;
      const links_text = `Links: ${r.pakete} gleiche Pakete${r.dazu ? ` und ${gramm(r.dazu)}` : ''}.`;
      if (links === rechts) {
        const antwort = r.wahl[(lage.wahl ?? 0) % r.wahl.length]!;
        return {
          titel: 'Im Gleichgewicht!',
          text: `${links_text} Rechts: ${gramm(rechts)}. Wie schwer ist ein Paket?`,
          knoepfe: [
            { label: `Ein Paket: ${gramm(antwort)}`, aktion: { art: 'antworten' } },
            { label: 'Andere Antwort', aktion: { art: 'weiter' } },
          ],
        };
      }
      const nr = (lage.wahl ?? 0) % AUFLEGE_WAHL;
      const stand = rechts === 0 ? 'Rechts liegt noch nichts.' : `Rechts: ${gramm(rechts)}, ${rechts > links ? 'das ist zu schwer' : 'das ist noch zu leicht'}.`;
      return {
        titel: m.waage.name,
        text: `${links_text} ${stand}`,
        knoepfe: [
          { label: nr < GEWICHTE.length ? `${gramm(GEWICHTE[nr]!)} auflegen` : 'Letztes Gewicht herunter', aktion: { art: 'auflegen' } },
          { label: 'Anderes wählen', aktion: { art: 'weiter' } },
        ],
      };
    }
    case 'trittsteine': {
      const s = m.steine.find((x) => x.teil === station)!;
      return { titel: `Stein ${s.schild}`, text: 'Tritt von der kleinsten zur größten Zahl auf die Steine.', knoepfe: [] };
    }
    case 'spiegel':
      return { titel: 'Ein Spiegel', text: 'Dreh ihn und sieh, wohin das Licht läuft.', knoepfe: [{ label: 'Spiegel drehen', aktion: { art: 'drehen', spiegel: station } }] };
    case 'huetten': {
      const t = m.tiere.find((x) => x.teil === station);
      if (t) {
        if (lage.traegt === t.teil) return { titel: 'Weideplatz', text: `Hier stand das Schaf mit der ${t.zahl}.`, knoepfe: [{ label: 'Schaf hier lassen', aktion: { art: 'zuruecklegen' } }] };
        if (lage.traegt) return { titel: `Schaf mit der ${t.zahl}`, text: 'Ein Schaf läuft schon mit dir.', knoepfe: [] };
        return { titel: `Schaf mit der ${t.zahl}`, text: 'In welches Gatter gehört es?', knoepfe: [{ label: 'Komm mit!', aktion: { art: 'nehmen', ding: t.teil } }] };
      }
      const g = m.gatter.find((x) => x.id === station)!;
      return {
        titel: `Gatter: durch ${g.teiler} teilbar`,
        text: lage.traegt ? 'Passt die Zahl deines Schafs hierher?' : 'Hol zuerst ein Schaf von der Weide.',
        knoepfe: lage.traegt ? [{ label: 'Ins Gatter schicken', aktion: { art: 'betreten', station: g.id } }] : [],
      };
    }
  }
}

export function handgriffTun(m: Handgriff, erledigt: ReadonlySet<string>, lage: Lage, aktion: AuftragsAktion): { lage: Lage; meldung?: string; teil?: string } {
  if (aktion.art === 'weiter') return { lage: { ...lage, wahl: (lage.wahl ?? 0) + 1 } };
  if (istLernhandgriff(m)) return lernTun(m, erledigt, lage, aktion);
  if (istBerghandgriff(m)) return bergTun(m, erledigt, lage, aktion);
  switch (m.art) {
    case 'werfen': {
      const r = wurfrunde(m, erledigt);
      if (aktion.art !== 'werfen' || !r) return { lage };
      const korb = gewaehlterKorb(lage);
      const treffer = korb === r.richtig;
      const neu: Lage = { ...lage, wurf: { teil: r.teil, korb, treffer, lauf: (lage.wurf?.lauf ?? 0) + 1 } };
      return treffer ? { lage: { ...neu, wahl: 0 }, teil: r.teil, meldung: `Plumps: ${r.rechnung} = ${komma(r.koerbe[korb]!)}.` } : { lage: neu, meldung: `Das Säckchen hüpft wieder heraus. ${r.hinweis}` };
    }
    case 'angeln': {
      if (aktion.art === 'auswerfen') {
        if (lage.fisch !== undefined && lage.fisch !== null) return { lage };
        const nr = naechsterFisch(m, erledigt, lage.zug ?? 0);
        return { lage: { ...lage, fisch: nr, zug: nr + 1 } };
      }
      if (aktion.art !== 'fang' || lage.fisch === undefined || lage.fisch === null) return { lage };
      const f = m.fische[lage.fisch]!;
      const neu: Lage = { ...lage, fisch: null };
      if (f.teil && aktion.behalten) return erledigt.has(f.teil) ? { lage: neu } : { lage: neu, teil: f.teil, meldung: `In den Eimer: ${f.warum}.` };
      if (f.teil) return { lage: neu, meldung: `${f.warum}: eine Primzahl! Er schwimmt später wieder vorbei.` };
      return { lage: neu, meldung: aktion.behalten ? `${f.warum}, also keine Primzahl. Er darf wieder ins Wasser.` : `Richtig, ${f.warum}: keine Primzahl.` };
    }
    case 'wiegen': {
      const r = waagerunde(m, erledigt);
      if (!r) return { lage };
      const { links, rechts } = waagestand(m, erledigt, lage)!;
      const gewichte = lage.gewichte ?? [];
      if (aktion.art === 'auflegen' && links !== rechts) {
        const nr = (lage.wahl ?? 0) % AUFLEGE_WAHL;
        const neu = nr < GEWICHTE.length ? [...gewichte, GEWICHTE[nr]!].slice(-12) : gewichte.slice(0, -1);
        const summe = neu.reduce((a, b) => a + b, 0);
        // Passt es, beginnt die Wahl der Antwort vorn.
        return { lage: { ...lage, gewichte: neu, ...(summe === links ? { wahl: 0 } : {}) } };
      }
      if (aktion.art !== 'antworten' || links !== rechts) return { lage };
      if (r.wahl[(lage.wahl ?? 0) % r.wahl.length] === r.paket) return { lage: { traegt: null, karren: [] }, teil: r.teil, meldung: `Genau: ein Paket wiegt ${gramm(r.paket)}.` };
      return { lage, meldung: r.dazu ? `Nimm auf beiden Seiten erst ${gramm(r.dazu)} weg. Den Rest teilst du durch ${r.pakete}.` : `Alle ${r.pakete} Pakete zusammen wiegen ${gramm(rechts)}. Teile durch ${r.pakete}.` };
    }
    case 'trittsteine': {
      if (aktion.art !== 'betreten') return { lage };
      const s = m.steine.find((x) => x.teil === aktion.station);
      if (!s || erledigt.has(s.teil)) return { lage };
      const kleiner = m.steine.some((x) => !erledigt.has(x.teil) && x.wert < s.wert);
      if (kleiner) return { lage, meldung: `${s.schild} kommt noch nicht: Es gibt noch eine kleinere Zahl ohne Licht.` };
      return { lage, teil: s.teil, meldung: `${s.schild} leuchtet!` };
    }
    case 'spiegel': {
      if (aktion.art !== 'drehen' || !m.spiegel.some((s) => s.id === aktion.spiegel)) return { lage };
      const alt = lage.gedreht ?? [];
      const gedreht = alt.includes(aktion.spiegel) ? alt.filter((id) => id !== aktion.spiegel) : [...alt, aktion.spiegel];
      const neu: Lage = { ...lage, gedreht };
      const ziel = m.fenster.find((f) => f.teil === strahl(m, gedreht).trifft);
      if (!ziel) return { lage: neu };
      return erledigt.has(ziel.teil) ? { lage: neu, meldung: `${ziel.name} brennt schon. Such eine andere.` } : { lage: neu, teil: ziel.teil, meldung: `${ziel.name} leuchtet!` };
    }
    case 'huetten': {
      if (aktion.art === 'zuruecklegen') return { lage: { ...lage, traegt: null } };
      if (aktion.art === 'nehmen') return !lage.traegt && !erledigt.has(aktion.ding) && m.tiere.some((t) => t.teil === aktion.ding) ? { lage: { ...lage, traegt: aktion.ding }, meldung: 'Määh! Das Schaf läuft dir nach.' } : { lage };
      if (aktion.art !== 'betreten') return { lage };
      const t = m.tiere.find((x) => x.teil === lage.traegt);
      const g = m.gatter.find((x) => x.id === aktion.station);
      if (!t || !g) return { lage };
      if (gatterFuer(m, t.zahl) !== g.id) return { lage, meldung: `Die ${t.zahl} ist nicht durch ${g.teiler} teilbar. ${teilerHinweis(g.teiler)}` };
      return { lage: { ...lage, traegt: null }, teil: t.teil, meldung: `${t.zahl} : ${g.teiler} = ${t.zahl / g.teiler}. Das Schaf ist im Gatter!` };
    }
  }
}

/** Zeile unter dem Ortsnamen. */
export function handgriffHinweis(m: Handgriff, lage: Lage, erledigt: ReadonlySet<string> = new Set()): string | null {
  if (istLernhandgriff(m)) return lernHinweis(m, erledigt, lage);
  if (istBerghandgriff(m)) return null;
  if (m.art !== 'huetten' || !lage.traegt) return null;
  return `Das Schaf mit der ${m.tiere.find((t) => t.teil === lage.traegt)!.zahl} läuft mit`;
}
