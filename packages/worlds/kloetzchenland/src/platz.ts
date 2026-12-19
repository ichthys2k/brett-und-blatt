/*
 * Warte-Aktivitäten und Treffpunkt-Tafel am Startplatz (L5 #1872, Vorhaben #1865).
 * Reine Logik ohne three, React und DOM: wo Bänke, Baumstümpfe, Lagerfeuer und Tafel stehen, welcher Sitz in
 * Reichweite ist, wer am Feuer sitzt und wie die Tafel zählt. Die Bühne zeichnet nur (`ui/PlatzProps.tsx`).
 *
 * Leitplanken (docs/jugendschutz.md): nur feste Texte aus Listen, nie Freitext und nie Namen anderer Personen;
 * die Tafel zählt nur eine Zahl; keine Wertung, keine Rangliste, keine Bezahl- oder Zufallsmechanik.
 * Ausgeblendete Personen (#1869) zählen nicht mit, im Ruhemodus (#1868) erscheint kein fremdes Wärme-Zeichen.
 */

/** Ein Punkt in der Ebene (Blöcke; die Höhe liest die Bühne aus dem Gelände). */
export interface Punkt {
  x: number;
  z: number;
}

export type SitzArt = 'bank' | 'stumpf';

export interface Sitz {
  /** Feste Kennung (`bank-nord-1`), nur für Abgleiche. */
  id: string;
  art: SitzArt;
  x: number;
  z: number;
  /** Blickrichtung (Drehung um die Hochachse, 0 = nach +z) – zum Feuer hin. */
  yaw: number;
  /** Sitzt man hier am Feuer? Dann zeigt die Welt das Wärme-Zeichen. */
  amFeuer: boolean;
}

/**
 * Mitte des Lagerfeuers: ein paar Schritte nordwestlich des Startpunkts (8,5 | 8,5), auf dem Land am Dorfplatz
 * (südlich davon beginnt im Startgelände der See). Wo Gelände fehlt (Wasser, Baum, anderer Seed), fällt der Sitz weg.
 */
export const FEUER: Punkt = { x: 6.6, z: 4.8 };

/** Mitte der Tafel auf dem Dorfplatz, nahe dem Start und dem Marktstand, blickt nach Süden (+z). */
export const TAFEL: Punkt = { x: 10.6, z: 4.6 };

/** Bis hierher (in Blöcken, Abstand zur Feuermitte) zählt ein Sitz als „am Feuer“. */
export const FEUER_WAERME_RADIUS = 3.4;

/** Wie nah man an einem Sitz stehen muss, damit „Hinsetzen“ angeboten wird (Blöcke). */
export const SITZ_REICHWEITE = 1.7;

/** Blickrichtung (Drehung um die Hochachse, 0 = nach +z) von `von` nach `nach`. */
export function blickRichtung(von: Punkt, nach: Punkt): number {
  return Math.atan2(nach.x - von.x, nach.z - von.z);
}

function sitz(id: string, art: SitzArt, x: number, z: number, ziel: Punkt = FEUER): Sitz {
  const p = { x, z };
  const yaw = Math.round(blickRichtung(p, ziel) * 1000) / 1000;
  return { id, art, x, z, yaw, amFeuer: Math.hypot(x - FEUER.x, z - FEUER.z) <= FEUER_WAERME_RADIUS };
}

/** Bänke: je zwei Plätze, Nord-, West- und Ost-Bank um das Feuer; dazu eine Bank gegenüber der Tafel. */
export const BAENKE: readonly { id: string; mitte: Punkt; /** Drehung der Bank (Länge entlang x nach dieser Drehung). */ yaw: number }[] = [
  { id: 'bank-nord', mitte: { x: 6.6, z: 2.7 }, yaw: 0 },
  { id: 'bank-west', mitte: { x: 4.5, z: 4.8 }, yaw: Math.PI / 2 },
  { id: 'bank-ost', mitte: { x: 8.7, z: 4.8 }, yaw: Math.PI / 2 },
  { id: 'bank-markt', mitte: { x: 10.6, z: 6.4 }, yaw: 0 },
];

/** Baumstümpfe am Feuer (je ein Platz). */
export const STUEMPFE: readonly (Punkt & { id: string })[] = [
  { id: 'stumpf-sw', x: 5.8, z: 6.3 },
  { id: 'stumpf-so', x: 7.4, z: 6.7 },
];

function bankSitze(): Sitz[] {
  const out: Sitz[] = [];
  for (const b of BAENKE) {
    // Die Bank am Markt blickt zur Tafel, die anderen zum Feuer.
    const ziel = b.id === 'bank-markt' ? { x: TAFEL.x, z: TAFEL.z } : FEUER;
    // Zwei Plätze entlang der Länge der Bank (Länge liegt bei yaw 0 auf x, bei yaw π/2 auf z).
    const laengs = b.yaw === 0 ? { x: 1, z: 0 } : { x: 0, z: 1 };
    for (const [i, d] of [-0.45, 0.45].entries()) {
      out.push(sitz(`${b.id}-${i + 1}`, 'bank', b.mitte.x + laengs.x * d, b.mitte.z + laengs.z * d, ziel));
    }
  }
  return out;
}

/** Alle Sitzplätze der Welt in fester Reihenfolge. */
export const SITZE: readonly Sitz[] = [...bankSitze(), ...STUEMPFE.map((s) => sitz(s.id, 'stumpf', s.x, s.z))];

/** Der nächste freie Sitz in Reichweite oder `null`. `besetzt` = Kennungen, die schon jemand nutzt (nur lokal bekannt). */
export function naechsterSitz(x: number, z: number, besetzt: ReadonlySet<string> = new Set(), reichweite = SITZ_REICHWEITE, sitze: readonly Sitz[] = SITZE): Sitz | null {
  let best: Sitz | null = null;
  let bestD = reichweite * reichweite;
  for (const s of sitze) {
    if (besetzt.has(s.id)) continue;
    const d = (x - s.x) ** 2 + (z - s.z) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/** Sitzt jemand an diesem Ort (Abstand zu einem Sitz höchstens 0,3 Blöcke)? Liefert den Sitz, sonst `null`. */
export function sitzAn(x: number, z: number, sitze: readonly Sitz[] = SITZE): Sitz | null {
  return naechsterSitz(x, z, new Set(), 0.3, sitze);
}

/** Eigener Sitz im Lauf: Ziel (mit Geländehöhe) und ob die Figur schon angekommen ist. */
export interface SitzHalt {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  angekommen: boolean;
  /** Die Figur steht an einer Angelstelle (#1944): gleitet wie beim Sitzen, zeigt aber keine Sitzhaltung. */
  angeln?: true;
}

/** So schnell gleitet die Figur zum Platz (Blöcke je Sekunde) – kein Sprung der Lage, also kein Teleport im Netz. */
export const SITZ_GLEITEN = 3;

/** Aufstehen: Eingabe der Bewegung ab dieser Stärke, oder Springen. */
export const AUFSTEHEN_AB = 0.3;
export function sollAufstehen(move: readonly [number, number], jump: boolean): boolean {
  return jump || Math.hypot(move[0], move[1]) > AUFSTEHEN_AB;
}

// ---------------------------------------------------------------------------------------------------------------------
// Lagerfeuer: wer sitzt wo

/** Eine sichtbare Person für die Wärme-Zeichen: eigene oder fremde Lage und aktuelle Aktion. */
export interface PersonLage {
  id: string;
  eigen: boolean;
  pos: readonly [number, number, number];
  action: string | null;
}

/**
 * Wer bekommt das Wärme-Zeichen? Sitzende (`action === 'sitzen'`) in `FEUER_WAERME_RADIUS` um das Feuer.
 * Fremde nicht im Ruhemodus und nicht, wenn sie für mich ausgeblendet sind; die eigene Person immer.
 */
export function waermeZeichen(personen: readonly PersonLage[], opts: { ruhig: boolean; ausgeblendet: (id: string) => boolean; max?: number }): PersonLage[] {
  const out: PersonLage[] = [];
  for (const p of personen) {
    if (p.action !== 'sitzen') continue;
    if (!p.eigen && (opts.ruhig || opts.ausgeblendet(p.id))) continue;
    if (Math.hypot(p.pos[0] - FEUER.x, p.pos[2] - FEUER.z) > FEUER_WAERME_RADIUS) continue;
    out.push(p);
    if (out.length >= (opts.max ?? 8)) break;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Treffpunkt-Tafel auf dem Marktplatz

/** So nah muss man sein, damit die Knöpfe erscheinen. */
export const TAFEL_REICHWEITE = 3.2;
/** Die Zahl zählt Personen in diesem Umkreis um die Tafel (Blöcke). */
export const TAFEL_UMKREIS = 14;

export type PortalId = 'rumpelpfad' | 'bibliothek';

export interface Portal {
  id: PortalId;
  /** Beschriftung des Knopfes – fester Text. */
  label: string;
  /** Kurzer fester Satz darunter (nur für Hinweise und Hilfe). */
  hinweis: string;
}

/** Feste Auswahl: keine Eingabe, keine Namen. Der Rumpelpfad ist ein Hindernislauf (`#/rumpelpfad`). */
export const PORTALE: readonly Portal[] = [
  { id: 'rumpelpfad', label: 'Rumpelpfad', hinweis: 'Hindernislauf' },
  { id: 'bibliothek', label: 'Zurück zur Bibliothek', hinweis: 'Alle Spiele' },
];

export function istPortalId(v: unknown): v is PortalId {
  return PORTALE.some((p) => p.id === v);
}

/** Ziel in der Web-App; nur diese festen Wege, daher kein offener Weiterleiter. */
export const PORTAL_ZIELE: Readonly<Record<PortalId, string>> = {
  rumpelpfad: '#/rumpelpfad',
  bibliothek: '#/bibliothek',
};

export function nahBeiTafel(x: number, z: number, reichweite = TAFEL_REICHWEITE): boolean {
  return Math.hypot(x - TAFEL.x, z - TAFEL.z) <= reichweite;
}

/** Wie viele Personen sind im Umkreis der Tafel? Die eigene zählt mit, Ausgeblendete nicht. */
export function tafelAnzahl(
  eigenePos: readonly [number, number, number],
  fremde: readonly { id: string; pos: readonly [number, number, number] }[],
  ausgeblendet: (id: string) => boolean = () => false,
  umkreis = TAFEL_UMKREIS,
): number {
  let n = Math.hypot(eigenePos[0] - TAFEL.x, eigenePos[2] - TAFEL.z) <= umkreis ? 1 : 0;
  for (const f of fremde) {
    if (ausgeblendet(f.id)) continue;
    if (Math.hypot(f.pos[0] - TAFEL.x, f.pos[2] - TAFEL.z) <= umkreis) n += 1;
  }
  return n;
}

/** Fester Satz zur Zahl; Mehrzahl und Einzahl, nie ein Name. */
export function tafelText(anzahl: number): string {
  if (anzahl <= 1) return 'Treffpunkt: Du bist gerade allein hier.';
  return `Treffpunkt: ${anzahl} Personen hier in der Nähe.`;
}

/** Zustand der Tafel für die Anzeige: fester Text und feste Knöpfe. */
export interface TafelAnsicht {
  text: string;
  portale: readonly Portal[];
}

export function tafelAnsicht(anzahl: number): TafelAnsicht {
  return { text: tafelText(anzahl), portale: PORTALE };
}

/** Rückschalter: `?platz=0` (oder gespeichert `0` unter `brett-und-blatt:platz`) blendet Bänke, Feuer und Tafel aus. */
export function platzEnabled(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): boolean {
  const q = /[?&]platz=([^&#]*)/.exec(search)?.[1];
  if (q === '0' || q === 'aus') return false;
  try {
    return globalThis.localStorage?.getItem('brett-und-blatt:platz') !== '0';
  } catch {
    return true;
  }
}
