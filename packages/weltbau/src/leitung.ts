/*
 * Die Baustelle auf dem Server (#2116) ohne Anbieterbindung: Einladungen, Stand, Verlauf je Person, Sicherungen,
 * Baustopp und Zurücknehmen. Der Adapter (Durable Object) kümmert sich nur um Verbindungen und den Betreiber-Schlüssel.
 * Gespeichert wird je Einladung nur ein frei vergebenes Kürzel und der Prüfwert des Links, nie ein Passname.
 */
import { annehmen, ruecknahmePerson, VERLAUF_EINTRAEGE_MAX, VERLAUF_TAGE, type Angenommen, type Sperre, type Verlaufseintrag } from './baustelle';
import { anwendenSchritte, ruecknahme, unterschied, zerlegen, zusammensetzen, type Eintrag, type Schritt, type Stand } from './live';
import type { WeltBau } from './types';

/** Die wenigen Speicherbefehle, die die Baustelle braucht (passt auf den Speicher eines Durable Objects). */
export interface Ablage {
  get(key: string): Promise<unknown>;
  put(entries: Record<string, unknown>): Promise<void>;
  delete(keys: string[]): Promise<void>;
  list(prefix: string): Promise<Map<string, unknown>>;
}

export interface Einladung {
  id: string;
  kuerzel: string;
  hash: string;
  gesperrt: boolean;
  /** Gelöscht: ohne Kürzel und Prüfwert; die Nummer bleibt, damit sie nie neu vergeben wird. */
  geloescht?: boolean;
  angelegt: number;
}

export interface Umgebung {
  sperren: readonly Sperre[];
  jetzt: () => number;
  /** SHA-256 als Hex. */
  hash: (text: string) => Promise<string>;
  zufall: () => string;
  /** Womit eine noch leere Baustelle beginnt (die bisher veröffentlichte Stadt). */
  saat: () => Promise<WeltBau | null>;
  /** Ein Stand mit kleinerer Zahl wird beim Laden einmal geleert (`BUILT_RESET`). */
  baureset: number;
}

interface Meta {
  stopp?: boolean;
  zaehler?: number;
  letzteSicherung?: number;
  baureset?: number;
}

export const EINLADUNGEN_MAX = 100;
const SICHERUNG_ABSTAND = 10 * 60_000;
const SICHERUNG_TAGE = 14;
const SICHERUNG_MAX = 200;
const SICHERUNG_JE_TEIL = 100;
const TAG = 86_400_000;
/*
 * Vorsilbe der Einträge des Stands. `e2:` seit dem Neustart der Stadt am 28.12.2026: Alles, was davor gebaut wurde,
 * liegt unberührt unter `e:` und wird nicht mehr gelesen.
 */
const EINTRAG = 'e2:';

const zeit = (z: number): string => String(z).padStart(13, '0');

interface Sicherung {
  z: number;
  anzahl: number;
  teile: number;
}

export class Baustelle {
  private stand = new Map<string, Eintrag>();
  private einladungen: Einladung[] = [];
  private stopp = false;
  private zaehler = 0;
  private letzteSicherung = 0;
  private geladen: Promise<void> | null = null;
  constructor(
    private ablage: Ablage,
    private umgebung: Umgebung,
  ) {}

  laden(): Promise<void> {
    this.geladen ??= this.lade().catch((e: unknown) => {
      this.geladen = null;
      throw e;
    });
    return this.geladen;
  }

  private async lade(): Promise<void> {
    this.stand = new Map();
    const meta = (await this.ablage.get('meta')) as Meta | undefined;
    this.einladungen = ((await this.ablage.get('einladungen')) as Einladung[] | undefined) ?? [];
    this.stopp = meta?.stopp === true;
    this.zaehler = meta?.zaehler ?? 0;
    this.letzteSicherung = meta?.letzteSicherung ?? 0;
    const leeren = meta !== undefined && (meta.baureset ?? 0) < this.umgebung.baureset;
    if (leeren) {
      // Alles Gebaute samt Verlauf und Sicherungen; Einladungen, Baustopp und Zähler bleiben.
      for (const vorsilbe of [EINTRAG, 'j:', 's:', 'sd:']) await this.ablage.delete([...(await this.ablage.list(vorsilbe)).keys()]);
      this.letzteSicherung = 0;
    }
    for (const [k, v] of await this.ablage.list(EINTRAG)) this.stand.set(k.slice(EINTRAG.length), v as Eintrag);
    // Nach dem Leeren steht wie beim ersten Mal die veröffentlichte Standardstadt da, falls es eine gibt.
    if (!meta || leeren) {
      const doc = await this.umgebung.saat();
      if (doc) await this.speichere(zerlegen(doc), [...zerlegen(doc).keys()]);
      await this.speichereMeta();
    }
  }

  get baustopp(): boolean {
    return this.stopp;
  }

  alles(): [string, Eintrag][] {
    return [...this.stand];
  }

  private speichereMeta(): Promise<void> {
    return this.ablage.put({ meta: { stopp: this.stopp, zaehler: this.zaehler, letzteSicherung: this.letzteSicherung, baureset: this.umgebung.baureset } });
  }

  private async speichere(neu: Map<string, Eintrag>, geaendert: readonly string[]): Promise<void> {
    this.stand = neu;
    const put: Record<string, unknown> = {};
    const weg: string[] = [];
    for (const k of geaendert) {
      const v = neu.get(k);
      if (v === undefined) weg.push(`${EINTRAG}${k}`);
      else put[`${EINTRAG}${k}`] = v;
    }
    await this.ablage.put(put);
    await this.ablage.delete(weg);
  }

  // ---------- Bauen ----------

  /** Die Einladung zu einem Link, sofern sie gilt. */
  async einladungFuer(token: unknown): Promise<Einladung | null> {
    await this.laden();
    if (typeof token !== 'string' || token.length < 16 || token.length > 80) return null;
    const hash = await this.umgebung.hash(token);
    return this.einladungen.find((e) => e.hash === hash && !e.gesperrt) ?? null;
  }

  darfBauen(person: string): boolean {
    return this.einladungen.some((e) => e.id === person && !e.gesperrt);
  }

  /** Eigene Vorsilbe je Verbindung, damit sich Kennungen nie überschneiden. */
  async neuePraefix(person: string): Promise<string> {
    await this.laden();
    this.zaehler += 1;
    await this.speichereMeta();
    return `${person}-${this.zaehler.toString(36)}`;
  }

  async baue(person: string, schritte: unknown): Promise<Angenommen> {
    await this.laden();
    const r = annehmen(this.stand, schritte, this.stopp || !this.darfBauen(person), this.umgebung.sperren);
    if (r.geaendert.length > 0) {
      await this.sichereWennFaellig();
      await this.speichere(r.stand, r.geaendert);
      await this.schreibeVerlauf(person, r.gemacht);
    }
    return r;
  }

  private async schreibeVerlauf(p: string, schritte: readonly Schritt[]): Promise<number> {
    const z = this.umgebung.jetzt();
    const put: Record<string, unknown> = {};
    for (const s of schritte) {
      this.zaehler += 1;
      put[`j:${zeit(z)}:${String(this.zaehler).padStart(9, '0')}`] = { ...s, p, z } satisfies Verlaufseintrag;
    }
    await this.ablage.put(put);
    await this.speichereMeta();
    return z;
  }

  private async verlauf(): Promise<Verlaufseintrag[]> {
    return [...(await this.ablage.list('j:'))].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v as Verlaufseintrag);
  }

  // ---------- Sicherungen ----------

  private async sichereWennFaellig(): Promise<void> {
    if (this.umgebung.jetzt() - this.letzteSicherung >= SICHERUNG_ABSTAND) await this.sichere();
  }

  /** Legt den jetzigen Stand ab und räumt Altes weg. */
  async sichere(): Promise<number> {
    const z = this.umgebung.jetzt();
    const paare = [...this.stand];
    const teile = Math.ceil(paare.length / SICHERUNG_JE_TEIL);
    for (let i = 0; i < teile; i += 1) await this.ablage.put({ [`sd:${zeit(z)}:${i}`]: paare.slice(i * SICHERUNG_JE_TEIL, (i + 1) * SICHERUNG_JE_TEIL) });
    await this.ablage.put({ [`s:${zeit(z)}`]: { z, anzahl: paare.length, teile } });
    this.letzteSicherung = z;
    await this.speichereMeta();
    await this.raeumeAuf();
    return z;
  }

  /** Räumt Abgelaufenes weg, auch wenn gerade niemand baut. Ergibt, ob noch etwas mit Ablaufzeit da ist. */
  async raeume(): Promise<boolean> {
    await this.laden();
    await this.raeumeAuf();
    return (await this.ablage.list('j:')).size + (await this.ablage.list('s:')).size > 0;
  }

  async sicherungen(): Promise<Sicherung[]> {
    await this.laden();
    return this.liste();
  }

  /** Ohne `laden`, damit auch das Laden selbst sichern kann. */
  private async liste(): Promise<Sicherung[]> {
    return [...(await this.ablage.list('s:')).values()].map((v) => v as Sicherung).sort((a, b) => b.z - a.z);
  }

  private async raeumeAuf(): Promise<void> {
    const jetzt = this.umgebung.jetzt();
    const alte = (await this.liste()).filter((s, i) => i >= SICHERUNG_MAX || jetzt - s.z > SICHERUNG_TAGE * TAG);
    const weg = alte.flatMap((s) => [`s:${zeit(s.z)}`, ...Array.from({ length: s.teile }, (_, i) => `sd:${zeit(s.z)}:${i}`)]);
    const verlauf = [...(await this.ablage.list('j:'))].sort(([a], [b]) => (a < b ? -1 : 1));
    const zuViel = verlauf.length - VERLAUF_EINTRAEGE_MAX;
    weg.push(...verlauf.filter(([, v], i) => i < zuViel || jetzt - (v as Verlaufseintrag).z > VERLAUF_TAGE * TAG).map(([k]) => k));
    await this.ablage.delete(weg);
  }

  /** Stellt eine Sicherung wieder her (vorher wird der jetzige Stand gesichert). Ergibt `false`, wenn es sie nicht gibt. */
  async wiederherstellen(z: number): Promise<boolean> {
    await this.laden();
    const info = (await this.sicherungen()).find((s) => s.z === z);
    if (!info) return false;
    const ziel = new Map<string, Eintrag>();
    for (let i = 0; i < info.teile; i += 1) {
      for (const [k, v] of ((await this.ablage.get(`sd:${zeit(z)}:${i}`)) as [string, Eintrag][] | undefined) ?? []) ziel.set(k, v);
    }
    await this.sichere();
    const geaendert = [...new Set([...this.stand.keys(), ...ziel.keys()])];
    await this.speichere(ziel, geaendert);
    return true;
  }

  // ---------- Betreiber ----------

  /**
   * Der veröffentlichte Stand wird zur gemeinsamen Stadt („Für alle veröffentlichen“): Er ersetzt die Baustelle, der jetzige
   * Stand wird vorher gesichert. `null` ohne veröffentlichten Stand.
   */
  async uebernimmVeroeffentlichtes(): Promise<number | null> {
    await this.laden();
    return this.ersetzeDurchVeroeffentlichtes();
  }

  private async ersetzeDurchVeroeffentlichtes(): Promise<number | null> {
    const doc = await this.umgebung.saat();
    if (!doc) return null;
    const ziel = zerlegen(doc);
    const sicherung = await this.sichere();
    await this.speichere(ziel, [...new Set([...this.stand.keys(), ...ziel.keys()])]);
    return sicherung;
  }

  async einladen(kuerzel: unknown): Promise<{ id: string; token: string } | null> {
    await this.laden();
    if (this.einladungen.length >= EINLADUNGEN_MAX) return null;
    const token = this.umgebung.zufall();
    const nr = this.einladungen.reduce((n, e) => Math.max(n, Number(e.id.slice(1))), 0) + 1;
    const name = typeof kuerzel === 'string' ? kuerzel.replace(/[\p{C}<>]/gu, '').trim().slice(0, 16) : '';
    const e: Einladung = { id: `e${nr}`, kuerzel: name || `Person ${nr}`, hash: await this.umgebung.hash(token), gesperrt: false, angelegt: this.umgebung.jetzt() };
    this.einladungen = [...this.einladungen, e];
    await this.ablage.put({ einladungen: this.einladungen });
    return { id: e.id, token };
  }

  async sperre(id: unknown, gesperrt: boolean): Promise<boolean> {
    await this.laden();
    if (!this.einladungen.some((e) => e.id === id && !e.geloescht)) return false;
    this.einladungen = this.einladungen.map((e) => (e.id === id ? { ...e, gesperrt } : e));
    await this.ablage.put({ einladungen: this.einladungen });
    return true;
  }

  /** Löscht Kürzel und Prüfwert einer Einladung. */
  async loesche(id: unknown): Promise<boolean> {
    await this.laden();
    if (!this.einladungen.some((e) => e.id === id)) return false;
    this.einladungen = this.einladungen.map((e) => (e.id === id ? { id: e.id, kuerzel: `Person ${e.id.slice(1)}`, hash: '', gesperrt: true, geloescht: true, angelegt: e.angelegt } : e));
    await this.ablage.put({ einladungen: this.einladungen });
    return true;
  }

  async setzeStopp(stopp: boolean): Promise<void> {
    await this.laden();
    this.stopp = stopp;
    await this.speichereMeta();
  }

  /** Einladungen mit dem, was sie im Verlauf getan haben. */
  async personen(): Promise<(Omit<Einladung, 'hash'> & { schritte: number; von: number | null; bis: number | null })[]> {
    await this.laden();
    const verlauf = await this.verlauf();
    return this.einladungen.map(({ hash: _hash, ...e }) => {
      const eigene = verlauf.filter((v) => v.p === e.id);
      return { ...e, schritte: eigene.length, von: eigene[0]?.z ?? null, bis: eigene[eigene.length - 1]?.z ?? null };
    });
  }

  /**
   * Alles einer Person aus einem Zeitraum zurücknehmen. Mit `probe` nur die Vorschau. Sonst wird die Rücknahme selbst im
   * Verlauf vermerkt (Person `leitung`), ihre Zeit `z` widerruft sie wieder.
   */
  async nimmZurueck(person: string, von: number, bis: number, probe: boolean): Promise<{ entfernt: number; wiederhergestellt: number; behalten: number; z: number | null; geaendert: string[] }> {
    await this.laden();
    const verlauf = await this.verlauf();
    const r = ruecknahmePerson(this.stand, verlauf, person, von, bis);
    const zahlen = { entfernt: r.entfernt, wiederhergestellt: r.wiederhergestellt, behalten: r.behalten };
    if (probe || r.schritte.length === 0) return { ...zahlen, z: null, geaendert: [] };
    return { ...zahlen, ...(await this.alsLeitung(r.schritte)) };
  }

  /** Widerruft eine Rücknahme (an ihrer Zeit `z` erkannt). */
  async widerrufe(z: number): Promise<{ z: number | null; geaendert: string[] }> {
    await this.laden();
    const eintraege = (await this.verlauf()).filter((e) => e.p === 'leitung' && e.z === z);
    const s = ruecknahme(this.stand, eintraege);
    return s.length === 0 ? { z: null, geaendert: [] } : this.alsLeitung(s);
  }

  private async alsLeitung(schritte: Schritt[]): Promise<{ z: number; geaendert: string[] }> {
    await this.sichere();
    const neu = anwendenSchritte(this.stand, schritte);
    const gemacht = unterschied(this.stand, neu);
    const geaendert = gemacht.map((s) => s.k);
    await this.speichere(neu, geaendert);
    return { z: await this.schreibeVerlauf('leitung', gemacht), geaendert };
  }

  /** Jetzige Werte bestimmter Schlüssel (für die Meldung an alle nach einem Eingriff). */
  werte(keys: readonly string[]): [string, Eintrag | null][] {
    return keys.map((k) => [k, this.stand.get(k) ?? null]);
  }

  get jetzigerStand(): Stand {
    return this.stand;
  }
}
