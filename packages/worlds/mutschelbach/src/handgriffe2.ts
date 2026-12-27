/*
 * Die Handgriffe der dritten Welle (#2452): Blumen pflegen, Satzglieder läuten, englischen Wegbeschreibungen folgen, nach
 * Planquadraten graben, Stoffe trennen, eine Uhr stellen. Reine Logik, Bedienung wie bei den anderen Handgriffen: Der erste
 * Knopf tut etwas, der zweite wählt etwas anderes. Alles Dauerhafte steckt in den erledigten Teilen, `Lage` gilt nur für den
 * Besuch, und von jedem Stand aus geht es weiter.
 */
import type { AuftragsAktion, AuftragsTafel, Lage } from './auftraege';
import type { AuftragsMechanik, Ortspunkt, Satzrunde, Wegschritt, Zelle } from './auftragsDaten';
import { standHoehe } from './bruecke';
import type { Bauhilfe } from './handgriffe';
import type { Welt } from './welt';

export type Lernhandgriff = Extract<AuftragsMechanik, { art: 'pflegen' | 'satz' | 'weg' | 'graben' | 'trennen' | 'uhr' }>;
type Art<A extends Lernhandgriff['art']> = Extract<Lernhandgriff, { art: A }>;

export const istLernhandgriff = (m: AuftragsMechanik): m is Lernhandgriff =>
  m.art === 'pflegen' || m.art === 'satz' || m.art === 'weg' || m.art === 'graben' || m.art === 'trennen' || m.art === 'uhr';

// --- Pflanzen ---

export const PFLEGE: readonly string[] = ['Gießen', 'Eimer wegnehmen', 'Kompost dazugeben', 'Wasser abgießen'];

// --- Satzglocken ---

export const satzrunde = (m: Art<'satz'>, erledigt: ReadonlySet<string>) => m.runden.find((r) => !erledigt.has(r.teil)) ?? null;

export const glockenId = (nr: number): string => `glocke${nr}`;

/** Darf diese Glocke als Nächste klingen? Nach den festen ersten Gliedern ist die Reihenfolge frei. */
export function passt(r: Satzrunde, gelaeutet: readonly string[], nr: number): boolean {
  if (gelaeutet.includes(glockenId(nr))) return false;
  return gelaeutet.length >= r.anfang.length || r.anfang[gelaeutet.length] === nr;
}

/** Der Satz aus den geläuteten Glocken, mit großem Anfang und, wenn er fertig ist, mit Satzzeichen. */
export function satzText(r: Satzrunde, gelaeutet: readonly string[]): string {
  const text = gelaeutet.map((id) => r.woerter[Number(id.slice(-1))]!).join(' ');
  if (!text) return '';
  const frage = r.anfang.length === 1;
  return `${text[0]!.toUpperCase()}${text.slice(1)}${gelaeutet.length === r.woerter.length ? (frage ? '?' : '.') : ' …'}`;
}

// --- Wegbeschreibung ---

/** Blickrichtungen im Uhrzeigersinn: Norden, Osten, Süden, Westen. */
const RICHTUNGEN: readonly Zelle[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export const ENGLISCH: Readonly<Record<Wegschritt, string>> = {
  straight: 'Go straight on.',
  left: 'Turn left.',
  right: 'Turn right.',
};

export const steinId = ([c, r]: Zelle): string => `stein${c}_${r}`;

export interface Wegpunkt {
  feld: Zelle;
  blick: number;
}

const weiterGehen = ({ feld, blick }: Wegpunkt, s: Wegschritt): Wegpunkt => {
  const b = (blick + (s === 'left' ? 3 : s === 'right' ? 1 : 0)) % 4;
  const [dc, dr] = RICHTUNGEN[b]!;
  return { feld: [feld[0] + dc, feld[1] + dr], blick: b };
};

/** Alle Punkte einer Strecke ab `von`, der erste ist `von`. */
export function wegpunkte(von: Wegpunkt, schritte: readonly Wegschritt[]): Wegpunkt[] {
  return schritte.reduce<Wegpunkt[]>((l, s) => [...l, weiterGehen(l.at(-1)!, s)], [von]);
}

/** Die laufende Strecke: ihr Anfang ergibt sich aus den schon gelaufenen. */
export function laufend(m: Art<'weg'>, erledigt: ReadonlySet<string>) {
  let punkt: Wegpunkt = { feld: m.start, blick: m.blick };
  for (const s of m.strecken) {
    if (!erledigt.has(s.teil)) return { strecke: s, punkte: wegpunkte(punkt, s.schritte) };
    punkt = wegpunkte(punkt, s.schritte).at(-1)!;
  }
  return null;
}

// --- Schatzsuche ---

export const feldName = ([c, r]: Zelle): string => `${'ABCDEFGH'[c]}${r + 1}`;
export const feldOrt = (m: Art<'graben'>, [c, r]: Zelle, ursprung: Ortspunkt = m.ursprung): Ortspunkt => [ursprung[0] + c * m.weite, ursprung[1] + r * m.weite];
export const felder = (m: Art<'graben'>): Zelle[] => Array.from({ length: m.groesse * m.groesse }, (_, i) => [i % m.groesse, Math.floor(i / m.groesse)] as const);
export const schatz = (m: Art<'graben'>, erledigt: ReadonlySet<string>) => m.schaetze.find((s) => !erledigt.has(s.teil)) ?? null;

/** In welche Himmelsrichtung es von `von` nach `nach` geht. */
export function richtungsWort(von: Zelle, nach: Zelle): string {
  const ns = nach[1] < von[1] ? 'Norden' : nach[1] > von[1] ? 'Süden' : '';
  const ow = nach[0] > von[0] ? 'Osten' : nach[0] < von[0] ? 'Westen' : '';
  return [ns, ow].filter(Boolean).join(' und nach ');
}

// --- Uhr ---

export const UHR_WAHL: readonly string[] = ['Großer Zeiger: 5 Minuten weiter', 'Kleiner Zeiger: 1 Stunde weiter', 'Glocke läuten: fertig!'];
export const zeitText = (stunde: number, minute: number): string => `${stunde}:${String(minute).padStart(2, '0')} Uhr`;
export const uhrstand = (lage: Lage) => lage.uhr ?? { stunde: 12, minute: 0 };
export const uhrRunde = (m: Art<'uhr'>, erledigt: ReadonlySet<string>) => m.zeiten.find((z) => !erledigt.has(z.teil)) ?? null;

// --- Gemeinsame Schnittstelle ---

export function lernTeile(m: Lernhandgriff): string[] {
  switch (m.art) {
    case 'pflegen':
      return m.toepfe.map((t) => t.teil);
    case 'satz':
      return m.runden.map((r) => r.teil);
    case 'weg':
      return m.strecken.map((s) => s.teil);
    case 'graben':
      return m.schaetze.map((s) => s.teil);
    case 'trennen':
      return m.schritte.map((s) => s.teil);
    case 'uhr':
      return m.zeiten.map((z) => z.teil);
  }
}

const gitter = (m: Art<'weg'>): Zelle[] => Array.from({ length: m.spalten * m.zeilen }, (_, i) => [i % m.spalten, Math.floor(i / m.spalten)] as const);
export const steinOrt = (m: Art<'weg'>, [c, r]: Zelle, ursprung: Ortspunkt = m.ursprung): Ortspunkt => [ursprung[0] + c * m.weite, ursprung[1] + r * m.weite];

export function lernPlaetze(m: Lernhandgriff): Ortspunkt[] {
  switch (m.art) {
    case 'pflegen':
      return m.toepfe.map((t) => t.platz);
    case 'satz':
      return [...m.glocken];
    case 'weg':
      return gitter(m).map((z) => steinOrt(m, z));
    case 'graben':
      return felder(m).map((z) => feldOrt(m, z));
    case 'trennen':
      return [m.tisch.platz];
    case 'uhr':
      return [m.turm.platz];
  }
}

/** Ein Raster rückt nur als Ganzes, sonst stimmen Wege und Planquadrate nicht. */
function raster(welt: Welt, h: Bauhilfe, ursprung: Ortspunkt, zellen: readonly Zelle[], ort: (z: Zelle, u: Ortspunkt) => Ortspunkt, id: (z: Zelle) => string): boolean {
  for (let r = 0; r <= 9; r += 1) {
    for (let i = 0; i < (r ? 12 : 1); i += 1) {
      const u: Ortspunkt = [ursprung[0] + Math.cos((i * Math.PI) / 6) * r, ursprung[1] + Math.sin((i * Math.PI) / 6) * r];
      if (!zellen.every((z) => h.frei(...ort(z, u)))) continue;
      for (const z of zellen) {
        const [x, zz] = ort(z, u);
        h.stationen[id(z)] = { x, y: standHoehe(welt.relief, x, zz), z: zz };
      }
      return true;
    }
  }
  return false;
}

export function lernBau(welt: Welt, m: Lernhandgriff, h: Bauhilfe): boolean {
  switch (m.art) {
    case 'pflegen':
      return m.toepfe.every((t) => h.setze(t.teil, t.platz));
    case 'satz':
      return m.glocken.every((p, i) => h.setze(glockenId(i), p));
    case 'weg':
      return raster(welt, h, m.ursprung, gitter(m), (z, u) => steinOrt(m, z, u), steinId);
    case 'graben':
      return raster(welt, h, m.ursprung, felder(m), (z, u) => feldOrt(m, z, u), feldName);
    case 'trennen':
      return h.setze(m.tisch.id, m.tisch.platz);
    case 'uhr':
      return h.setze(m.turm.id, m.turm.platz);
  }
}

export function lernAktiv(m: Lernhandgriff, erledigt: ReadonlySet<string>): string[] {
  if (lernTeile(m).every((t) => erledigt.has(t))) return [];
  switch (m.art) {
    case 'pflegen':
      return m.toepfe.filter((t) => !erledigt.has(t.teil)).map((t) => t.teil);
    case 'satz':
      return m.glocken.map((_, i) => glockenId(i));
    case 'weg':
      return gitter(m).map(steinId);
    case 'graben':
      return felder(m).map(feldName);
    case 'trennen':
      return [m.tisch.id];
    case 'uhr':
      return [m.turm.id];
  }
}

export function lernTafel(m: Lernhandgriff, erledigt: ReadonlySet<string>, lage: Lage, station: string): AuftragsTafel | null {
  const waehle = (liste: number) => (lage.wahl ?? 0) % liste;
  switch (m.art) {
    case 'pflegen': {
      const t = m.toepfe.find((x) => x.teil === station)!;
      return {
        titel: t.name,
        text: t.text,
        knoepfe: [
          { label: PFLEGE[waehle(PFLEGE.length)]!, aktion: { art: 'pflegen', topf: t.teil } },
          { label: 'Etwas anderes', aktion: { art: 'weiter' } },
        ],
      };
    }
    case 'satz': {
      const r = satzrunde(m, erledigt)!;
      const nr = Number(station.slice(-1));
      const gelaeutet = lage.gelaeutet ?? [];
      const satz = satzText(r, gelaeutet);
      return {
        titel: `Glocke „${r.woerter[nr]}“`,
        text: `${r.aufgabe}${satz ? ` Bisher: ${satz}` : ''}`,
        knoepfe: gelaeutet.includes(station) ? [{ label: 'Satz neu beginnen', aktion: { art: 'zuruecklegen' } }] : [{ label: 'Läuten', aktion: { art: 'laeuten', glocke: station } }],
      };
    }
    case 'weg': {
      const l = laufend(m, erledigt)!;
      const nr = lage.schritt ?? 0;
      const hier = steinId(l.punkte[nr]!.feld) === station;
      return hier
        ? { titel: `To the ${l.strecke.ziel}!`, text: `${ENGLISCH[l.strecke.schritte[nr]!]} Geh dann zum nächsten Stein. Der Pfeil zeigt, wohin du gerade schaust.`, knoepfe: [] }
        : { titel: 'Pflasterstein', text: `Dein Weg beginnt beim gelben Stein mit dem Pfeil. Ziel: the ${l.strecke.ziel}.`, knoepfe: [] };
    }
    case 'graben': {
      const s = schatz(m, erledigt)!;
      return {
        titel: `Planquadrat ${station}`,
        text: `Schatzkarte: ${s.karte}`,
        knoepfe: [{ label: 'Hier graben', aktion: { art: 'graben', feld: station } }],
      };
    }
    case 'trennen': {
      const stand = m.schritte.filter((s) => erledigt.has(s.teil)).map((s) => s.label);
      const s = m.schritte[waehle(m.schritte.length)]!;
      return {
        titel: m.tisch.name,
        text: `Im Topf waren Steinchen, Sand, Salz und Eisenspäne. ${stand.length ? `Schon gemacht: ${stand.join(', ')}.` : 'Trenne alles wieder.'}`,
        knoepfe: [
          { label: `${s.label}`, aktion: { art: 'trennen' } },
          { label: 'Anderes Verfahren', aktion: { art: 'weiter' } },
        ],
      };
    }
    case 'uhr': {
      const z = uhrRunde(m, erledigt)!;
      const { stunde, minute } = uhrstand(lage);
      return {
        titel: z.englisch,
        text: `Stell die Uhr auf diese Zeit. Jetzt steht sie auf ${zeitText(stunde, minute)}.`,
        knoepfe: [
          { label: UHR_WAHL[waehle(UHR_WAHL.length)]!, aktion: { art: 'stellen' } },
          { label: 'Anderes wählen', aktion: { art: 'weiter' } },
        ],
      };
    }
  }
}

export function lernTun(m: Lernhandgriff, erledigt: ReadonlySet<string>, lage: Lage, aktion: AuftragsAktion): { lage: Lage; meldung?: string; teil?: string } {
  switch (m.art) {
    case 'pflegen': {
      if (aktion.art !== 'pflegen') return { lage };
      const t = m.toepfe.find((x) => x.teil === aktion.topf);
      if (!t || erledigt.has(t.teil)) return { lage };
      return (lage.wahl ?? 0) % PFLEGE.length === t.mittel ? { lage: { ...lage, wahl: 0 }, teil: t.teil, meldung: t.lob } : { lage, meldung: t.hinweis };
    }
    case 'satz': {
      if (aktion.art === 'zuruecklegen') return { lage: { ...lage, gelaeutet: [] } };
      const r = satzrunde(m, erledigt);
      if (aktion.art !== 'laeuten' || !r) return { lage };
      const alt = lage.gelaeutet ?? [];
      const nr = Number(aktion.glocke.slice(-1));
      if (alt.includes(aktion.glocke)) return { lage };
      if (!passt(r, alt, nr)) return { lage, meldung: `Bim … das passt an dieser Stelle noch nicht. ${r.hinweis}` };
      const gelaeutet = [...alt, aktion.glocke];
      if (gelaeutet.length < r.woerter.length) return { lage: { ...lage, gelaeutet }, meldung: satzText(r, gelaeutet) };
      return { lage: { ...lage, gelaeutet: [] }, teil: r.teil, meldung: `Ding dong! ${satzText(r, gelaeutet)}` };
    }
    case 'weg': {
      const l = laufend(m, erledigt);
      if (aktion.art !== 'betreten' || !l) return { lage };
      const nr = lage.schritt ?? 0;
      const hier = l.punkte[nr]!.feld;
      const ziel = l.punkte[nr + 1]!.feld;
      if (aktion.station === steinId(hier)) return { lage: { ...lage, schritt: nr } };
      if (aktion.station === steinId(ziel)) {
        if (nr + 1 === l.strecke.schritte.length) return { lage: { ...lage, schritt: 0 }, teil: l.strecke.teil, meldung: `Well done! This is the ${l.strecke.ziel}.` };
        return { lage: { ...lage, schritt: nr + 1 }, meldung: ENGLISCH[l.strecke.schritte[nr + 1]!] };
      }
      // Nur ein falscher Nachbar bekommt einen Hinweis; weiter entfernte Steine liegen einfach auf dem Weg.
      const falsch = RICHTUNGEN.some(([dc, dr]) => aktion.station === steinId([hier[0] + dc, hier[1] + dr]));
      return falsch && lage.schritt !== undefined ? { lage, meldung: `Not that way. ${ENGLISCH[l.strecke.schritte[nr]!]} Geh zurück zum gelben Stein und schau auf den Pfeil.` } : { lage };
    }
    case 'graben': {
      const s = schatz(m, erledigt);
      if (aktion.art !== 'graben' || !s) return { lage };
      const feld = felder(m).find((z) => feldName(z) === aktion.feld);
      if (!feld) return { lage };
      const gegraben = [...new Set([...(lage.gegraben ?? []), aktion.feld])];
      if (feldName(s.feld) === aktion.feld) return { lage: { ...lage, gegraben }, teil: s.teil, meldung: s.lob };
      return { lage: { ...lage, gegraben }, meldung: `In ${aktion.feld} liegt nichts. Der Schatz liegt von hier aus weiter nach ${richtungsWort(feld, s.feld)}.` };
    }
    case 'trennen': {
      if (aktion.art !== 'trennen') return { lage };
      const s = m.schritte[(lage.wahl ?? 0) % m.schritte.length]!;
      if (erledigt.has(s.teil)) return { lage, meldung: `„${s.label}“ hast du schon gemacht. Wähle ein anderes Verfahren.` };
      if (s.braucht.some((t) => !erledigt.has(t))) return { lage, meldung: s.hinweis };
      return { lage, teil: s.teil, meldung: s.lob };
    }
    case 'uhr': {
      const z = uhrRunde(m, erledigt);
      if (aktion.art !== 'stellen' || !z) return { lage };
      const { stunde, minute } = uhrstand(lage);
      const nr = (lage.wahl ?? 0) % UHR_WAHL.length;
      if (nr === 0) return { lage: { ...lage, uhr: { stunde, minute: (minute + 5) % 60 } } };
      if (nr === 1) return { lage: { ...lage, uhr: { stunde: (stunde % 12) + 1, minute } } };
      if (stunde === z.stunde && minute === z.minute) return { lage: { ...lage, wahl: 0 }, teil: z.teil, meldung: `Right! ${z.englisch} (${zeitText(stunde, minute)})` };
      return { lage, meldung: `Noch nicht. ${z.hinweis}` };
    }
  }
}

export function lernHinweis(m: Lernhandgriff, erledigt: ReadonlySet<string>, lage: Lage): string | null {
  if (m.art === 'satz') {
    const r = satzrunde(m, erledigt);
    return r && lage.gelaeutet?.length ? satzText(r, lage.gelaeutet) : null;
  }
  if (m.art === 'weg') {
    const l = laufend(m, erledigt);
    return l && lage.schritt !== undefined ? `To the ${l.strecke.ziel}: ${ENGLISCH[l.strecke.schritte[lage.schritt]!]}` : null;
  }
  return null;
}
