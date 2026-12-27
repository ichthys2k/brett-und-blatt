/* Rennen und Punkte auf der Schlittenbahn: Sterne zum Einsammeln, Computergegner und Rempler. Rein und deterministisch. */
import { flaeche, punktBei, type Bahn } from './bahn';
import { schritt, startSchlitten, zielS, type Lenkung, type Schlitten } from './fahrt';

export interface Stern {
  s: number;
  d: number;
}

/** Sterne in kleinen Ketten, mal links, mal rechts: Wer alle will, muss die Linie wählen. */
export function sterne(bahn: Bahn): Stern[] {
  const out: Stern[] = [];
  for (let n = 0, s = 70; s < zielS(bahn) - 40; n += 1, s += 110) {
    const d = [-3, 2.5, 0, 3.5, -2][n % 5]!;
    for (let i = 0; i < 3; i += 1) out.push({ s: s + i * 7, d });
  }
  return out;
}

export interface Gegner {
  name: string;
  farbe: string;
  /** Unter dieser Krümmung duckt er sich (0 = nie). */
  mut: number;
  f: Schlitten;
  /** Ein Freund auf einem anderen Gerät: folgt seinen gemeldeten Ständen statt selbst zu rechnen. */
  fern?: Fern;
}

export interface Fern {
  id: string;
  s: number;
  d: number;
  y: number;
  v: number;
  /** Schritte seit der letzten Meldung. */
  alter: number;
  /** Ist wieder abgestiegen: zählt in der Wertung, wird aber nicht mehr gezeichnet. */
  weg?: boolean;
}

const FARBEN = ['#2f8f4e', '#8a4fbf', '#c23b3b', '#2f6fd6', '#d98a1f', '#168a8a', '#b0447a', '#5b6b2f'] as const;
const SPUREN = [-3.6, -1.2, 1.2, 3.6, -2.4, 0, 2.4, 0] as const;
/** So lange ohne Meldung, dann fährt jemand nicht mehr mit (10 Sekunden). */
const STILL_TAKTE = 600;

const FAHRER = [
  { name: 'Karle', farbe: '#2f8f4e', mut: 0, d: -3.6 },
  { name: 'Frieda', farbe: '#8a4fbf', mut: 0.006, d: -1.2 },
  { name: 'Xaver', farbe: '#c23b3b', mut: 0.014, d: 3.6 },
] as const;

export interface Rennen {
  f: Schlitten;
  gegner: Gegner[];
  sterne: readonly Stern[];
  /** Eingesammelte Sterne (Nummern). */
  geholt: Set<number>;
  /** Sekunden in der Luft, zusammengezählt. */
  luftzeit: number;
}

export function startRennen(bahn: Bahn, mitGegnern: boolean): Rennen {
  return {
    f: startSchlitten(bahn, mitGegnern ? 1.2 : 0),
    gegner: mitGegnern ? FAHRER.map((g) => ({ name: g.name, farbe: g.farbe, mut: g.mut, f: startSchlitten(bahn, g.d) })) : [],
    sterne: sterne(bahn),
    geholt: new Set(),
    luftzeit: 0,
  };
}

/** Rennen mit Freunden: Alle Geräte bekommen dieselbe Reihenfolge und damit dieselben Startspuren und Farben. */
export function startFreundeRennen(bahn: Bahn, ich: string, wer: readonly { id: string; name: string }[]): Rennen {
  const spur = (id: string) => Math.max(0, wer.findIndex((w) => w.id === id)) % SPUREN.length;
  return {
    f: startSchlitten(bahn, SPUREN[spur(ich)]),
    gegner: wer
      .filter((w) => w.id !== ich)
      .map((w) => {
        const f = startSchlitten(bahn, SPUREN[spur(w.id)]);
        return { name: w.name, farbe: FARBEN[spur(w.id)]!, mut: 0, f, fern: { id: w.id, s: f.s, d: f.d, y: f.y, v: f.v, alter: 0 } };
      }),
    sterne: sterne(bahn),
    geholt: new Set(),
    luftzeit: 0,
  };
}

/** Ein Schritt für einen fernen Schlitten: mit dem gemeldeten Tempo weiter und sanft auf den gemeldeten Stand zu. */
function folge(bahn: Bahn, f: Schlitten, fern: Fern): void {
  fern.alter += 1;
  if (f.ziel !== null) return;
  // Höchstens eine halbe Sekunde vorausschätzen: Bleibt die Meldung aus, wartet der Schlitten.
  if (fern.alter <= 30) fern.s = Math.min(fern.s + fern.v / 60, zielS(bahn));
  f.s += (fern.s - f.s) * 0.15;
  f.quer = (fern.d - f.d) * 2;
  f.d += (fern.d - f.d) * 0.15;
  f.y += (fern.y - f.y) * 0.25;
  f.v = fern.v;
  f.luft = f.y > flaeche(bahn, f.s, f.d).y + 0.4;
}

/** Lenkt einen Computergegner: auf seiner Linie bleiben und die Kurve vorausnehmen. */
export function autopilot(bahn: Bahn, f: Schlitten, mut: number): Lenkung {
  const vorn = punktBei(bahn, f.s + f.v * 0.5).k;
  const seite = Math.max(-1, Math.min(1, -f.d * 0.25 - f.quer * 0.2 + vorn * f.v * f.v * 0.05));
  return { seite, ducken: Math.abs(vorn) < mut, bremsen: false, sprung: false };
}

/** Zwei Schlitten, die ineinanderfahren, schieben sich zur Seite. */
function rempeln(a: Schlitten, b: Schlitten): void {
  const [ds, dd] = [a.s - b.s, a.d - b.d];
  if (Math.abs(ds) > 1.5 || Math.abs(dd) > 0.95 || Math.abs(a.y - b.y) > 0.8) return;
  const r = (dd >= 0 ? 1 : -1) * (0.95 - Math.abs(dd)) * 0.5;
  a.d += r;
  b.d -= r;
  a.quer += r * 3;
  b.quer -= r * 3;
}

/** Ein Schritt für alle. */
export function rennSchritt(bahn: Bahn, r: Rennen, l: Lenkung): void {
  const vorher = r.f.s;
  schritt(bahn, r.f, l);
  if (r.f.luft && r.f.ziel === null) r.luftzeit += 1 / 60;
  for (const g of r.gegner) {
    if (g.fern) folge(bahn, g.f, g.fern);
    else schritt(bahn, g.f, autopilot(bahn, g.f, g.mut));
  }
  if (r.gegner.some((g) => g.fern && g.f.ziel === null && g.fern.alter > STILL_TAKTE)) r.gegner = r.gegner.filter((g) => !(g.fern && g.f.ziel === null && g.fern.alter > STILL_TAKTE));
  // Mit Freunden gibt es keine Rempler: Ihr Stand kommt verzögert an, ein Stoß träfe ins Leere.
  const alle = [r.f, ...r.gegner.filter((g) => !g.fern).map((g) => g.f)];
  for (let i = 0; i < alle.length; i += 1) for (let j = i + 1; j < alle.length; j += 1) rempeln(alle[i]!, alle[j]!);
  r.sterne.forEach((t, i) => {
    if (t.s >= vorher - 0.5 && t.s <= r.f.s + 0.5 && Math.abs(t.d - r.f.d) < 1.6 && !r.f.luft) r.geholt.add(i);
  });
}

/** Platz des Spielers: 1 ist vorn. */
export function platz(r: Rennen): number {
  const { f } = r;
  return 1 + r.gegner.filter((g) => (g.f.ziel !== null && f.ziel !== null ? g.f.ziel < f.ziel : g.f.ziel !== null || (f.ziel === null && g.f.s > f.s))).length;
}

export interface Punkte {
  sterne: number;
  sprung: number;
  tempo: number;
  sauber: number;
  platz: number;
  summe: number;
}

export function punkte(r: Rennen): Punkte {
  const ziel = r.f.ziel;
  const p = {
    sterne: r.geholt.size * 100,
    sprung: Math.round(r.luftzeit * 10) * 20,
    tempo: ziel === null ? 0 : Math.max(0, Math.round((160 - ziel) * 30)),
    sauber: ziel !== null && r.f.stoesse === 0 ? 1500 : 0,
    platz: ziel === null || r.gegner.length === 0 ? 0 : ([2000, 1000, 500, 0][platz(r) - 1] ?? 0),
  };
  return { ...p, summe: p.sterne + p.sprung + p.tempo + p.sauber + p.platz };
}
