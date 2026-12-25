/*
 * Die Baustelle auf dem Server (#2116) ohne Anbieterbindung: Einladungen, Stand, Verlauf je Person, Sicherungen,
 * Baustopp und Zurücknehmen. Der Adapter (Durable Object) kümmert sich nur um Verbindungen und den Betreiber-Schlüssel.
 * Gespeichert wird je Einladung nur ein frei vergebenes Kürzel und der Prüfwert des Links, nie ein Passname.
 */
import { annehmen, istSchutz, ruecknahmePerson, VERLAUF_EINTRAEGE_MAX, VERLAUF_TAGE, type Angenommen, type Sperre, type Verlaufseintrag } from './baustelle';
import { ALT_MAX, altBauZellen, altZellenAusSchritten } from './grund';
import { WELT_SEED } from '@brett-und-blatt/world-mutschelbach/grund';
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
}

export const EINLADUNGEN_MAX = 100;
const SICHERUNG_ABSTAND = 10 * 60_000;
const SICHERUNG_TAGE = 14;
const SICHERUNG_MAX = 200;
const SICHERUNG_JE_TEIL = 100;
const TAG = 86_400_000;

const zeit = (z: number): string => String(z).padStart(13, '0');

interface Sicherung {
  z: number;
  anzahl: number;
  teile: number;
  /** Fehlt bei Sicherungen von vor dem neuen Boden (#2249). */
  grund?: 2;
  kranz?: 1;
}

/** Ergänzt Bestandsschutz (`h:` Echaz, `k:` Klimakranz) im Stand und nennt die neuen Schlüssel. */
function schuetze(stand: Map<string, Eintrag>, zellen: readonly (readonly [number, number])[], art: 'h' | 'k' = 'h'): string[] {
  let anzahl = 0;
  for (const k of stand.keys()) if (k.startsWith(`${art}:`)) anzahl += 1;
  const neu: string[] = [];
  for (const [i, j] of zellen) {
    const k = `${art}:${i},${j}`;
    if (stand.has(k) || anzahl + neu.length >= ALT_MAX) continue;
    stand.set(k, true);
    neu.push(k);
  }
  return neu;
}

export class Baustelle {
  private stand = new Map<string, Eintrag>();
  private einladungen: Einladung[] = [];
  private stopp = false;
  private zaehler = 0;
  private letzteSicherung = 0;
  private geladen: Promise<void> | null = null;
  /** Seit wann der neue Boden gilt (#2249); Verlaufseinträge davor stammen vom alten. */
  private grundAb = 0;
  /** Dasselbe für den Umbau Klimakranz. */
  private kranzAb = 0;
  /**
   * Beim Umbau berechneter Bestandsschutz (`h:…`). Er liegt nur unter `schutz` im Speicher und wird beim Laden in den Stand
   * gelegt, nie als `e:`-Eintrag: Ohne diesen Schlüssel und mit dem alten Code ist die Baustelle wie vorher.
   */
  private schutz = new Set<string>();
  /** Ob der vor dem 23.12.2026 veröffentlichte Stand schon nachgeholt ist. */
  private uebernommen = false;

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
    const meta = (await this.ablage.get('meta')) as { stopp?: boolean; zaehler?: number; letzteSicherung?: number; grund?: number; grundAb?: number; kranz?: number; kranzAb?: number; uebernommen?: boolean } | undefined;
    this.einladungen = ((await this.ablage.get('einladungen')) as Einladung[] | undefined) ?? [];
    this.stopp = meta?.stopp === true;
    this.zaehler = meta?.zaehler ?? 0;
    this.letzteSicherung = meta?.letzteSicherung ?? 0;
    this.grundAb = meta?.grundAb ?? this.umgebung.jetzt();
    this.kranzAb = meta?.kranzAb ?? this.umgebung.jetzt();
    for (const [k, v] of await this.ablage.list('e:')) this.stand.set(k.slice(2), v as Eintrag);
    // Höchstens `ALT_MAX` Zahlenpaare (unter 200 kB), weit unter der Wertgrenze des Speichers (2 MB).
    const gemerkt = ((await this.ablage.get('schutz')) as [number, number][] | undefined) ?? [];
    this.schutz = new Set(schuetze(this.stand, gemerkt));
    const gemerktKranz = ((await this.ablage.get('schutzKranz')) as [number, number][] | undefined) ?? [];
    for (const k of schuetze(this.stand, gemerktKranz, 'k')) this.schutz.add(k);
    this.uebernommen = !meta || meta.uebernommen === true;
    if (!meta) {
      const doc = await this.umgebung.saat();
      if (doc) await this.speichere(zerlegen(doc), [...zerlegen(doc).keys()]);
      await this.speichereMeta();
      return;
    }
    if (meta.grund !== 2) {
      // Einmalig nach dem Umbau der Echaz (#2249): festhalten, wo für schon Gebautes der alte Boden bleibt.
      const alt = altBauZellen(zusammensetzen(this.stand, 'mutschelbach', ''), WELT_SEED);
      for (const k of schuetze(this.stand, alt)) this.schutz.add(k);
      // Erst der Schutz, dann der Vermerk: Bricht es dazwischen ab, wird beim nächsten Laden neu gerechnet.
      await this.speichereSchutz();
    }
    if (meta.kranz !== 1) {
      // Einmalig nach dem Umbau Klimakranz: ebenso für alles, was auf dem Boden davor gebaut wurde.
      const alt = altBauZellen(zusammensetzen(this.stand, 'mutschelbach', ''), WELT_SEED, 'kranz');
      for (const k of schuetze(this.stand, alt, 'k')) this.schutz.add(k);
      await this.speichereSchutz();
    }
    if (meta.grund !== 2 || meta.kranz !== 1) await this.speichereMeta();
    if (!this.uebernommen) {
      // Einmalig (23.12.2026): Was vorher veröffentlicht wurde, kam nie auf der Baustelle an.
      await this.ersetzeDurchVeroeffentlichtes();
      this.uebernommen = true;
      await this.speichereMeta();
    }
  }

  get baustopp(): boolean {
    return this.stopp;
  }

  alles(): [string, Eintrag][] {
    return [...this.stand];
  }

  private speichereSchutz(): Promise<void> {
    const zellen = (art: string) => [...this.schutz].filter((k) => k.startsWith(art)).map((k) => k.slice(2).split(',').map(Number));
    return this.ablage.put({ schutz: zellen('h:'), schutzKranz: zellen('k:') });
  }

  private speichereMeta(): Promise<void> {
    return this.ablage.put({ meta: { stopp: this.stopp, zaehler: this.zaehler, letzteSicherung: this.letzteSicherung, grund: 2, grundAb: this.grundAb, kranz: 1, kranzAb: this.kranzAb, uebernommen: this.uebernommen } });
  }

  private async speichere(neu: Map<string, Eintrag>, geaendert: readonly string[]): Promise<void> {
    this.stand = neu;
    const put: Record<string, unknown> = {};
    const weg: string[] = [];
    for (const k of geaendert) {
      if (this.schutz.has(k)) continue;
      const v = neu.get(k);
      if (v === undefined) weg.push(`e:${k}`);
      else put[`e:${k}`] = v;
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

  /**
   * `neuerBoden`: Die Verbindung kennt den neuen Boden (`grund: 2` in `hallo`). Sonst ist es ein alter, zwischengespeicherter
   * Client, und was er baut, bekommt Bestandsschutz (#2249). `kranz`: Sie kennt auch den Boden des Klimakranzes.
   */
  async baue(person: string, schritte: unknown, neuerBoden = true, kranz = neuerBoden): Promise<Angenommen> {
    await this.laden();
    const r = annehmen(this.stand, schritte, this.stopp || !this.darfBauen(person), this.umgebung.sperren);
    if (r.geaendert.length > 0) {
      await this.sichereWennFaellig();
      const dazu = [
        ...(neuerBoden ? [] : schuetze(r.stand, altZellenAusSchritten(r.gemacht, WELT_SEED))),
        ...(kranz ? [] : schuetze(r.stand, altZellenAusSchritten(r.gemacht, WELT_SEED, 'kranz'), 'k')),
      ];
      for (const k of dazu) {
        r.geaendert.push(k);
        r.werte.push([k, true]);
      }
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
    // Ohne den Schutz aus `schutz`: Er wird nie zurückgenommen und beim Laden ohnehin dazugelegt.
    const paare = [...this.stand].filter(([k]) => !this.schutz.has(k));
    const teile = Math.ceil(paare.length / SICHERUNG_JE_TEIL);
    for (let i = 0; i < teile; i += 1) await this.ablage.put({ [`sd:${zeit(z)}:${i}`]: paare.slice(i * SICHERUNG_JE_TEIL, (i + 1) * SICHERUNG_JE_TEIL) });
    await this.ablage.put({ [`s:${zeit(z)}`]: { z, anzahl: paare.length, teile, grund: 2, kranz: 1 } });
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
    // Sicherung von vor dem neuen Boden: Schutz für das Zurückgeholte nachtragen.
    if (info.grund !== 2) schuetze(ziel, altBauZellen(zusammensetzen(ziel, 'mutschelbach', ''), WELT_SEED));
    if (info.kranz !== 1) schuetze(ziel, altBauZellen(zusammensetzen(ziel, 'mutschelbach', ''), WELT_SEED, 'kranz'), 'k');
    // Bestandsschutz bleibt auch beim Zurückspielen eines älteren Stands.
    for (const [k, v] of this.stand) if (istSchutz(k)) ziel.set(k, v);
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
    // Bestandsschutz am Fluss (#2249): Zellen des neuen Stands (`doc.alt`) kommen nach `schutz`, vorhandene bleiben.
    for (const k of schuetze(this.stand, doc.alt ?? [])) this.schutz.add(k);
    for (const k of schuetze(this.stand, doc.altKranz ?? [], 'k')) this.schutz.add(k);
    await this.speichereSchutz();
    for (const k of [...ziel.keys()]) if (istSchutz(k)) ziel.delete(k);
    for (const [k, v] of this.stand) if (istSchutz(k)) ziel.set(k, v);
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
    const eigene = verlauf.filter((e) => e.p === person && e.z >= von && e.z <= bis);
    return { ...zahlen, ...(await this.alsLeitung(r.schritte, eigene)) };
  }

  /** Widerruft eine Rücknahme (an ihrer Zeit `z` erkannt). */
  async widerrufe(z: number): Promise<{ z: number | null; geaendert: string[] }> {
    await this.laden();
    const eintraege = (await this.verlauf()).filter((e) => e.p === 'leitung' && e.z === z);
    const s = ruecknahme(this.stand, eintraege);
    return s.length === 0 ? { z: null, geaendert: [] } : this.alsLeitung(s, eintraege);
  }

  private async alsLeitung(schritte: Schritt[], quelle: readonly Verlaufseintrag[]): Promise<{ z: number; geaendert: string[] }> {
    await this.sichere();
    // Bestandsschutz wird nie weggenommen.
    const neu = anwendenSchritte(this.stand, schritte.filter((s) => s.v !== null || !istSchutz(s.k)));
    const gemacht = unterschied(this.stand, neu);
    const geaendert = gemacht.map((s) => s.k);
    // Zurückgeholtes aus der Zeit vor dem neuen Boden bekommt ihn nachträglich.
    const alte = new Set(quelle.filter((e) => e.z < this.grundAb).map((e) => e.k));
    geaendert.push(...schuetze(neu, altZellenAusSchritten(gemacht.filter((s) => alte.has(s.k)), WELT_SEED)));
    const vorKranz = new Set(quelle.filter((e) => e.z < this.kranzAb).map((e) => e.k));
    geaendert.push(...schuetze(neu, altZellenAusSchritten(gemacht.filter((s) => vorKranz.has(s.k)), WELT_SEED, 'kranz'), 'k'));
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
