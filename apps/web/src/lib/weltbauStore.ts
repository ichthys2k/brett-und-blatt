import { WELT_ID, WELT_SEED, mitBlockern, mitRelief, weltAufGrund, type Welt } from '@brett-und-blatt/world-mutschelbach';
import { GelaendeFeld, anwenden, istLeer, folgeGelaende, folgtDemGelaende, reliefMitFeld, lesenAusText, schreiben, leeresBau, type Vorlage, type WeltBau } from '@brett-und-blatt/weltbau';

/*
 * Speicher des Welt-Editors (#2116) je Gerät: das Änderungsdokument der Welt und die eigenen Vorlagen. Nichts davon
 * geht an einen Server; Teilen läuft über Export und Import einer Datei.
 */

const KEY = `brett-und-blatt:weltbau:${WELT_ID}`;
const VORLAGEN_KEY = `brett-und-blatt:weltbau:vorlagen`;

function lokal(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function ladeBau(): WeltBau {
  const s = lokal();
  const text = s?.getItem(KEY);
  return text ? lesenAusText(text, WELT_ID, WELT_SEED).doc : leeresBau(WELT_ID, WELT_SEED);
}

/** `true`, wenn gespeichert (oder leer gelöscht); `false`, wenn zu groß oder der Speicher nicht geht. */
export function speichereBau(doc: WeltBau): boolean {
  const s = lokal();
  if (!s) return false;
  try {
    if (istLeer(doc)) {
      s.removeItem(KEY);
      return true;
    }
    const text = schreiben(doc);
    if (text === null) return false;
    s.setItem(KEY, text);
    return true;
  } catch {
    return false;
  }
}

export function ladeVorlagen(): Vorlage[] {
  const s = lokal();
  try {
    const raw = JSON.parse(s?.getItem(VORLAGEN_KEY) ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((v): v is Vorlage => typeof v === 'object' && v !== null && typeof (v as Vorlage).id === 'string' && Array.isArray((v as Vorlage).teile)).slice(0, 50);
  } catch {
    return [];
  }
}

export function speichereVorlagen(liste: readonly Vorlage[]): void {
  try {
    lokal()?.setItem(VORLAGEN_KEY, JSON.stringify(liste.slice(0, 50)));
  } catch {
    /* Speicher voll: Vorlagen bleiben dann nur in dieser Sitzung */
  }
}

/** Gelände und Relief bleiben dieselben Objekte, solange sich am Gelände nichts ändert (die Bühne baut dann nichts neu). */
let merk: { gelaende: WeltBau['gelaende']; basis: Welt['relief']; feld: GelaendeFeld; relief: Welt['relief'] } | null = null;

function gelaendeVon(welt: Welt, doc: WeltBau): { feld: GelaendeFeld; relief: Welt['relief'] } {
  if (merk && merk.gelaende === doc.gelaende && merk.basis === welt.relief) return merk;
  const feld = GelaendeFeld.ausDoc(doc.gelaende);
  merk = { gelaende: doc.gelaende, basis: welt.relief, feld, relief: feld.leer() ? welt.relief : reliefMitFeld(welt.relief, feld) };
  return merk;
}

/** Die Welt mit den gespeicherten Änderungen (Teile, Blocker und Kollision neu gerechnet). */
export function bearbeiteteWelt(welt: Welt, doc: WeltBau): Welt {
  if (istLeer(doc) && !doc.alt?.length && !doc.altKranz?.length) return welt;
  // Zuerst der Boden mit Bestandsschutz (#2249), darauf Gelände und Teile des Dokuments.
  const auf = weltAufGrund(welt, doc.alt, doc.altKranz);
  const { feld, relief } = gelaendeVon(auf, doc);
  const r = anwenden(auf.teile, auf.blocker, doc, relief.y);
  // Bäume wachsen mit dem Gelände; Stadt, Bauten und eigene Teile bleiben, wo sie sind.
  const teile = folgeGelaende(r.teile, feld, folgtDemGelaende(doc.bewegt));
  const mitB = mitBlockern(auf, r.blocker);
  return { ...(feld.leer() ? mitB : mitRelief(mitB, relief)), teile, ...(doc.stimmung ? { stimmung: doc.stimmung } : {}), ...(doc.wirkungen ? { wirkungen: doc.wirkungen } : {}), ...(doc.wesen ? { wesen: doc.wesen } : {}), ...(doc.auftraege ? { auftraege: doc.auftraege } : {}) };
}
