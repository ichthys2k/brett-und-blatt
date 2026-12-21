/*
 * Die sechs Heldinnen und Helden als Daten: Grundwerte, Fähigkeiten mit Zahlen je Rang und kurze Texte. Die Wirkung selbst
 * steht in `abilities.ts`. „Nässe“ senkt die Trockenheit, „Puste“ bezahlt Fähigkeiten.
 */

export const HERO_IDS = ['roessel', 'bruno', 'herzeline', 'joker', 'wuerfel', 'ente'] as const;
export type HeroId = (typeof HERO_IDS)[number];
export const SLOTS = ['q', 'w', 'e', 'r'] as const;
export type SlotId = (typeof SLOTS)[number];
export type HeroRole = 'Flink' | 'Schutz' | 'Hilfe' | 'Schabernack' | 'Glück' | 'Weite';

/** Wie man zielt: `selbst` sofort, `punkt` Bodenpunkt, `linie` Richtung, `kegel` Fächer nach vorn, `freund` Mitspielende. */
export type AimKind = 'selbst' | 'punkt' | 'linie' | 'kegel' | 'freund';

export interface AbilityDef {
  slot: SlotId;
  name: string;
  aim: AimKind;
  /** Reichweite in Metern (0 bei `selbst`). */
  range: number;
  /** `punkt`/`selbst`: Halbmesser der Wirkung; `linie`: ganze Breite; `kegel`: halber Winkel in Radiant. */
  size: number;
  cost: readonly number[];
  cooldown: readonly number[];
  /** Zahlen je Rang (Index 0 = Rang 1). */
  v: Readonly<Record<string, readonly number[]>>;
  /** Zuschlag je Punkt Geschick für einzelne Zahlen. */
  craft?: Readonly<Record<string, number>>;
  /** Kurzer Text mit den Zahlen dieses Rangs (höchstens 140 Zeichen). */
  describe(rank: number, craft?: number): string;
}

export interface HeroStatsBase {
  dry: number;
  dryUp: number;
  puste: number;
  pusteUp: number;
  pusteRegen: number;
  arm: number;
  armUp: number;
  guard: number;
  guardUp: number;
  speed: number;
  range: number;
  /** Sekunden zwischen zwei Würfen. */
  every: number;
  /** Trockenheit je Sekunde ohne Ofen. */
  regen: number;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  short: string;
  role: HeroRole;
  /** Ein Satz für die Auswahl. */
  line: string;
  /** Wie leicht sich die Figur spielt: 1 leicht bis 3 knifflig. */
  ease: 1 | 2 | 3;
  color: string;
  passive: { name: string; text: string };
  base: HeroStatsBase;
  abilities: Readonly<Record<SlotId, AbilityDef>>;
  /** Reihenfolge, in der Punkte von selbst verteilt werden (Stufe 1 bis 8). */
  order: readonly SlotId[];
  /** Empfohlene Ausrüstung in Kaufreihenfolge. */
  build: readonly string[];
}

/** Zahl einer Fähigkeit auf einem Rang (mit Geschick), gerundet auf Zehntel. */
export function abilityValue(def: AbilityDef, key: string, rank: number, craft = 0): number {
  const row = def.v[key];
  if (!row) return 0;
  const base = row[Math.max(0, Math.min(row.length - 1, rank - 1))]!;
  return Math.round((base + craft * (def.craft?.[key] ?? 0)) * 10) / 10;
}

type Say = (n: (key: string) => string) => string;
type Raw = Omit<AbilityDef, 'slot' | 'describe'> & { say: Say };

function ability(slot: SlotId, raw: Raw): AbilityDef {
  const { say, ...rest } = raw;
  const def: AbilityDef = {
    slot,
    ...rest,
    describe: (rank, craft = 0) =>
      say((key) => {
        const v = abilityValue(def, key, Math.max(1, rank), craft);
        return (v >= 10 ? Math.round(v) : v).toString().replace('.', ',');
      }),
  };
  return def;
}
const kit = (q: Raw, w: Raw, e: Raw, r: Raw): HeroDef['abilities'] => ({ q: ability('q', q), w: ability('w', w), e: ability('e', e), r: ability('r', r) });

export const HEROES: Readonly<Record<HeroId, HeroDef>> = {
  roessel: {
    id: 'roessel',
    name: 'Rosa Rössel',
    short: 'Rosa',
    role: 'Flink',
    line: 'Springt wie das Pferd im Schach über Hecken und Mauern.',
    ease: 2,
    color: '#e58aa8',
    passive: { name: 'Schwung', text: 'Nach jedem Sprung macht der nächste Wurf 50 % nasser.' },
    base: { dry: 600, dryUp: 66, puste: 100, pusteUp: 8, pusteRegen: 3.2, arm: 54, armUp: 6, guard: 14, guardUp: 2.4, speed: 4.5, range: 4.6, every: 0.95, regen: 1.8 },
    abilities: kit(
      { name: 'Rösselsprung', aim: 'punkt', range: 4.5, size: 1.9, cost: [28, 30, 32], cooldown: [8, 7, 6], v: { nass: [70, 110, 150] }, craft: { nass: 0.8 }, say: (n) => `Springt im Schachzug (zwei vor, eins zur Seite) über alles hinweg und platscht mit ${n('nass')} Nässe auf.` },
      { name: 'Hufspritzer', aim: 'kegel', range: 4.4, size: 0.6, cost: [30, 34, 38], cooldown: [8, 7.5, 7], v: { nass: [65, 100, 135], langsam: [30, 35, 40] }, craft: { nass: 0.7 }, say: (n) => `Spritzt Schnee nach vorn: ${n('nass')} Nässe, Getroffene sind 1,5 s lang ${n('langsam')} % langsamer.` },
      { name: 'Galopp', aim: 'selbst', range: 0, size: 1.2, cost: [25, 25, 25], cooldown: [14, 12.5, 11], v: { flott: [40, 50, 60], langsam: [25, 30, 35] }, say: (n) => `2,5 s lang ${n('flott')} % schneller. Die glatte Spur bremst Gegner um ${n('langsam')} %.` },
      { name: 'Dreisprung', aim: 'punkt', range: 13, size: 2.4, cost: [60, 60], cooldown: [70, 55], v: { nass: [110, 165] }, craft: { nass: 0.7 }, say: (n) => `Drei Rösselsprünge hintereinander Richtung Ziel, jeder platscht mit ${n('nass')} Nässe auf.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['handschuhe', 'schuhe', 'wurfarm', 'muetze', 'schlitten', 'pudelmuetze', 'schal'],
  },
  bruno: {
    id: 'bruno',
    name: 'Bruno Turm',
    short: 'Bruno',
    role: 'Schutz',
    line: 'Steht fest, baut Schneemauern und tauscht den Platz mit Freunden.',
    ease: 1,
    color: '#8a8f9c',
    passive: { name: 'Dickes Mauerwerk', text: 'Unter 40 % Trockenheit wird er 25 % weniger nass.' },
    base: { dry: 720, dryUp: 84, puste: 90, pusteUp: 7, pusteRegen: 2.9, arm: 51, armUp: 5.3, guard: 24, guardUp: 3.2, speed: 4.1, range: 4.4, every: 1.05, regen: 2.4 },
    abilities: kit(
      { name: 'Stampfer', aim: 'selbst', range: 0, size: 3.4, cost: [30, 33, 36], cooldown: [8, 7.5, 7], v: { nass: [70, 110, 150], langsam: [40, 45, 50] }, craft: { nass: 0.7 }, say: (n) => `Stampft auf: Schnee rutscht rundum, ${n('nass')} Nässe und 1,6 s lang ${n('langsam')} % langsamer.` },
      { name: 'Schneemauer', aim: 'punkt', range: 6.5, size: 2.5, cost: [30, 30, 30], cooldown: [15, 13.5, 12], v: { zeit: [3, 3.7, 4.4] }, say: (n) => `Baut quer eine Mauer aus Schnee. Sie versperrt ${n('zeit')} s lang den Weg.` },
      { name: 'Rochade', aim: 'freund', range: 9, size: 0, cost: [35, 35, 35], cooldown: [15, 13.5, 12], v: { schild: [90, 145, 200] }, craft: { schild: 0.8 }, say: (n) => `Tauscht den Platz mit einem Freund und schirmt ihn 3,5 s lang vor ${n('schild')} Nässe ab. Ohne Freund schützt er sich.` },
      { name: 'Turmfestung', aim: 'selbst', range: 0, size: 4.5, cost: [60, 60], cooldown: [80, 65], v: { zeit: [4, 5], warm: [22, 36] }, craft: { warm: 0.1 }, say: (n) => `Wird ${n('zeit')} s zum Turm: Freunde im Kreis werden halb so nass und trocknen ${n('warm')} je Sekunde.` },
    ),
    order: ['q', 'e', 'w', 'r', 'q', 'e', 'r', 'q'],
    build: ['muetze', 'handschuhe', 'schal', 'pudelmuetze', 'schuhe', 'wurfarm', 'schlitten'],
  },
  herzeline: {
    id: 'herzeline',
    name: 'Dame Herzeline',
    short: 'Herzeline',
    role: 'Hilfe',
    line: 'Trocknet ihr Team mit Herzkarten und warmen Teppichen.',
    ease: 1,
    color: '#d6455d',
    passive: { name: 'Warmes Herz', text: 'Freunde in 6 m Nähe trocknen ständig ein wenig.' },
    base: { dry: 580, dryUp: 63, puste: 125, pusteUp: 11, pusteRegen: 4, arm: 49, armUp: 5.4, guard: 12, guardUp: 2, speed: 4.2, range: 6, every: 1.05, regen: 2 },
    abilities: kit(
      { name: 'Herzkarte', aim: 'freund', range: 7.5, size: 0, cost: [32, 36, 40], cooldown: [7, 6.3, 5.6], v: { trocken: [80, 125, 170] }, craft: { trocken: 1 }, say: (n) => `Trocknet einen Freund um ${n('trocken')}. Ohne Freund in der Nähe trocknet sie sich selbst.` },
      { name: 'Kartenfächer', aim: 'kegel', range: 7.5, size: 0.42, cost: [30, 34, 38], cooldown: [7, 6.5, 6], v: { nass: [50, 75, 100] }, craft: { nass: 0.55 }, say: (n) => `Wirft fünf Karten im Fächer. Die erste macht ${n('nass')} Nässe, jede weitere am selben Ziel ein Drittel davon.` },
      { name: 'Warmer Teppich', aim: 'punkt', range: 7, size: 2.8, cost: [35, 38, 41], cooldown: [14, 13, 12], v: { trocken: [15, 24, 33] }, craft: { trocken: 0.12 }, say: (n) => `Rollt 4 s lang einen Teppich aus: Freunde trocknen ${n('trocken')} je Sekunde und laufen 25 % schneller.` },
      { name: 'Herzregen', aim: 'punkt', range: 10, size: 6, cost: [70, 70], cooldown: [80, 65], v: { trocken: [70, 110] }, craft: { trocken: 0.35 }, say: (n) => `Lässt im großen Kreis Herzen regnen: Alle Freunde trocknen 3 s lang ${n('trocken')} je Sekunde.` },
    ),
    order: ['q', 'w', 'e', 'r', 'q', 'w', 'r', 'q'],
    build: ['thermos', 'muetze', 'kessel', 'laterne', 'schuhe', 'pudelmuetze', 'schal'],
  },
  joker: {
    id: 'joker',
    name: 'Till Joker',
    short: 'Till',
    role: 'Schabernack',
    line: 'Taucht unter, legt Doppelgänger aus und wirft Konfetti.',
    ease: 3,
    color: '#7a52b8',
    passive: { name: 'Überraschung', text: 'Der erste Wurf aus einem Versteck macht 60 % nasser.' },
    base: { dry: 570, dryUp: 62, puste: 105, pusteUp: 9, pusteRegen: 3.4, arm: 54, armUp: 6.2, guard: 12, guardUp: 2.2, speed: 4.4, range: 5, every: 0.95, regen: 1.8 },
    abilities: kit(
      { name: 'Konfettiknaller', aim: 'punkt', range: 7, size: 2.3, cost: [32, 36, 40], cooldown: [8.5, 7.8, 7], v: { nass: [75, 115, 155], wirr: [0.8, 1, 1.2] }, craft: { nass: 0.75 }, say: (n) => `Knallt nach kurzer Zeit: ${n('nass')} Nässe und ${n('wirr')} s Durcheinander (langsam, keine Fähigkeiten).` },
      { name: 'Kartentrick', aim: 'punkt', range: 5, size: 2.2, cost: [35, 35, 35], cooldown: [15, 13.5, 12], v: { nass: [60, 95, 130] }, craft: { nass: 0.5 }, say: (n) => `Huscht weg und lässt für 4 s einen Doppelgänger stehen, der am Ende mit ${n('nass')} Nässe platzt.` },
      { name: 'Tarnkarte', aim: 'selbst', range: 0, size: 0, cost: [30, 30, 30], cooldown: [18, 16, 14], v: { zeit: [2.5, 3.2, 4], flott: [20, 25, 30] }, say: (n) => `${n('zeit')} s lang unsichtbar und ${n('flott')} % schneller. Werfen macht wieder sichtbar.` },
      { name: 'Neu gemischt', aim: 'selbst', range: 0, size: 6.5, cost: [60, 60], cooldown: [75, 60], v: { nass: [120, 190], wirr: [1, 1.3] }, craft: { nass: 0.8 }, say: (n) => `Mischt alle Gegner im Kreis durcheinander: Sie tauschen die Plätze, ${n('nass')} Nässe und ${n('wirr')} s Durcheinander.` },
    ),
    order: ['q', 'e', 'w', 'r', 'q', 'w', 'r', 'q'],
    build: ['handschuhe', 'schuhe', 'thermos', 'wurfarm', 'muetze', 'kessel', 'schlitten'],
  },
  wuerfel: {
    id: 'wuerfel',
    name: 'Wanda Würfel',
    short: 'Wanda',
    role: 'Glück',
    line: 'Würfelt aus, wie stark ihre Würfe werden – mal eins, mal sechs.',
    ease: 2,
    color: '#3aa277',
    passive: { name: 'Noch mal!', text: 'Eine Eins oder Zwei würfelt sie einmal neu.' },
    base: { dry: 580, dryUp: 62, puste: 110, pusteUp: 9, pusteRegen: 3.5, arm: 50, armUp: 5.6, guard: 13, guardUp: 2.2, speed: 4.2, range: 5.8, every: 1, regen: 1.9 },
    abilities: kit(
      { name: 'Würfelwurf', aim: 'linie', range: 8.5, size: 0.9, cost: [28, 31, 34], cooldown: [6, 5.5, 5], v: { nass: [35, 55, 75], auge: [13, 19, 25] }, craft: { nass: 0.6 }, say: (n) => `Rollt einen Würfel geradeaus: ${n('nass')} Nässe und ${n('auge')} mehr je Auge.` },
      { name: 'Glücksbecher', aim: 'selbst', range: 0, size: 4.5, cost: [35, 38, 41], cooldown: [14, 13, 12], v: { schild: [30, 50, 70], auge: [11, 16, 21] }, craft: { schild: 0.4 }, say: (n) => `Schirmt sich und Freunde in der Nähe 4 s ab: ${n('schild')} und ${n('auge')} mehr je Auge.` },
      { name: 'Doppelwurf', aim: 'punkt', range: 7.5, size: 2.1, cost: [34, 38, 42], cooldown: [9, 8.3, 7.6], v: { nass: [40, 65, 90], auge: [8, 11, 14] }, craft: { nass: 0.6 }, say: (n) => `Zwei Würfel fallen vom Himmel: ${n('nass')} Nässe und ${n('auge')} je Auge. Ein Pasch bringt 1,2 s Durcheinander.` },
      { name: 'Riesenwürfel', aim: 'linie', range: 17, size: 3, cost: [65, 65], cooldown: [75, 60], v: { nass: [110, 175], auge: [22, 32] }, craft: { nass: 0.8 }, say: (n) => `Ein riesiger Würfel rollt los und schiebt alle beiseite: ${n('nass')} Nässe und ${n('auge')} mehr je Auge.` },
    ),
    order: ['q', 'e', 'w', 'r', 'q', 'e', 'r', 'q'],
    build: ['thermos', 'handschuhe', 'kessel', 'muetze', 'schuhe', 'wurfarm', 'laterne'],
  },
  ente: {
    id: 'ente',
    name: 'Erna Ente',
    short: 'Erna',
    role: 'Weite',
    line: 'Macht aus der Ferne nass: Wellen, Eisrutschen und Platscher.',
    ease: 2,
    color: '#e8b321',
    passive: { name: 'Spritzige Federn', text: 'Jeder dritte Wurf spritzt und macht auch Gegner daneben zur Hälfte nass.' },
    base: { dry: 530, dryUp: 56, puste: 115, pusteUp: 10, pusteRegen: 3.7, arm: 48, armUp: 5.4, guard: 10, guardUp: 1.9, speed: 4.1, range: 6.6, every: 1.05, regen: 1.7 },
    abilities: kit(
      { name: 'Wasserwelle', aim: 'linie', range: 9, size: 2, cost: [30, 34, 38], cooldown: [7.5, 7, 6.5], v: { nass: [70, 105, 140] }, craft: { nass: 0.7 }, say: (n) => `Eine Welle rollt durch alle Gegner hindurch: ${n('nass')} Nässe, sie werden ein Stück weggeschoben.` },
      { name: 'Eisrutsche', aim: 'linie', range: 8.5, size: 2.4, cost: [30, 30, 30], cooldown: [15, 13.5, 12], v: { flott: [35, 45, 55], langsam: [30, 36, 42] }, say: (n) => `Friert 4 s lang eine Bahn: Freunde flitzen ${n('flott')} % schneller, Gegner rutschen ${n('langsam')} % langsamer.` },
      { name: 'Teichplatscher', aim: 'punkt', range: 11, size: 2.3, cost: [36, 40, 44], cooldown: [9, 8.3, 7.6], v: { nass: [80, 122, 165] }, craft: { nass: 0.8 }, say: (n) => `Ein dicker Wasserball fällt weit entfernt herunter: nach kurzer Zeit ${n('nass')} Nässe im Kreis.` },
      { name: 'Große Welle', aim: 'linie', range: 26, size: 4.6, cost: [70, 70], cooldown: [80, 65], v: { nass: [170, 260] }, craft: { nass: 0.9 }, say: (n) => `Eine riesige Welle rollt weit den Weg entlang: ${n('nass')} Nässe, schiebt und bremst 1,5 s lang.` },
    ),
    order: ['q', 'e', 'w', 'r', 'e', 'q', 'r', 'e'],
    build: ['thermos', 'muetze', 'kessel', 'handschuhe', 'schuhe', 'wurfarm', 'laterne'],
  },
};

export const isHeroId = (v: unknown): v is HeroId => typeof v === 'string' && (HERO_IDS as readonly string[]).includes(v);

export const MAX_LEVEL = 8;
/** Erfahrung, ab der eine Stufe erreicht ist (Index = Stufe − 1). */
export const LEVEL_XP: readonly number[] = [0, 100, 240, 430, 680, 1000, 1390, 1850];

/** Höchster Rang einer Fähigkeit auf einer Stufe: Q, W, E bis 3, R ab Stufe 4 und 7. */
export function maxRank(slot: SlotId, level: number): number {
  if (slot === 'r') return level >= 7 ? 2 : level >= 4 ? 1 : 0;
  return Math.min(3, Math.ceil(level / 2));
}

/** Schritt des Rösselsprungs (Kante eines Schachfelds). */
const KNIGHT = 2;
/** Die acht Ziele des Rösselsprungs um einen Punkt, für Zielhilfe und Regeln. */
export function knightSpots(x: number, z: number): [number, number][] {
  return [
    [1, 2],
    [2, 1],
    [2, -1],
    [1, -2],
    [-1, -2],
    [-2, -1],
    [-2, 1],
    [-1, 2],
  ].map(([a, b]) => [x + a! * KNIGHT, z + b! * KNIGHT]);
}
