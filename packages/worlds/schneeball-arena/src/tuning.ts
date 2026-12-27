import type { BotLevel } from '@brett-und-blatt/strategie/light';

/* Alle Stellschrauben der Regeln an einem Ort (Zahlen je Figur stehen in `heroes.ts`). */

export const TUNE = {
  /** Kürzere Runden: weniger Schnee, schnellere Stufen; längere umgekehrt. */
  pace: { 5: { snow: 0.68, xp: 1.4 }, 8: { snow: 1, xp: 1 }, 12: { snow: 1.5, xp: 0.8 } },
  waveEvery: 25,
  firstWave: 6,
  helper: { dry: 200, dryUp: 11, arm: 13, armUp: 0.9, every: 1.3, range: 4.8, speed: 2.8, xp: 19, cookies: 21, near: 9 },
  sledge: { dry: 430, dryUp: 26, arm: 34, armUp: 2, every: 1.9, range: 6.2, speed: 2.5, xp: 45, cookies: 48, near: 20 },
  /** Schlitten machen Schneemänner so viel nasser. */
  sledgeVsSnow: 2,
  maxHelpers: 40,
  snowman: { dry: [1900, 2500], arm: 78, armUp: 0.09, every: 1.25, range: 7, guard: 20, streak: 0.3, streakMax: 2.2 },
  /** Ohne Helfer in der Nähe wirken Würfe auf Schneemänner nur zu diesem Anteil. */
  aloneVsSnow: 0.3,
  banner: { dry: 3600, guard: 15, regen: 10 },
  /** Anteil der Spielzeit, ab dem Tauwetter herrscht, und wie viel schneller dann alles Feste taut. */
  thawFrom: 0.6,
  thaw: 1.35,
  thawUp: 1.3,
  camp: { dry: 420, dryUp: 26, arm: 17, every: 1.5, range: 5.4, first: 30, back: 75, xp: 70, cookies: 62, laune: 40 },
  boon: { first: 45, back: 75, punsch: 12, kakao: 6 },
  hero: { cookies: 150, assist: 75, xp: 110, xpUp: 24, start: 350, income: 1.6, xpIncome: 0.9 },
  snowmanReward: { cookies: 130, xp: 110 },
  /** Aufholhilfe: mehr Erfahrung je Stufe Rückstand zum Schnitt aller. */
  catchUp: 0.18,
  wet: { base: 6, perLevel: 1, perMinute: 0.6, max: 20 },
  recall: 5,
  homeDry: 0.16,
  autoLevelAfter: 6,
  /** Radius, in dem Erfahrung ankommt. */
  xpNear: 12,
  /** Die große Schneekugel (Karte „Die große Kugel“). */
  ball: {
    /** Halbmesser am Anfang und höchstens (m), Zuwachs je gerolltem Meter. */
    rMin: 1.2,
    rMax: 2.3,
    grow: 0.06,
    /** So weit vom Rand entfernt (m) hilft man noch mit. */
    reach: 2.8,
    /** m/s mit einer Figur, dazu der Faktor mit 1, 2 und 3 Figuren. */
    speed: 1.4,
    helpers: [1, 1.5, 1.9],
    /** Leichter je Fahne Rückstand (höchstens zwei). */
    light: 0.1,
    /** Nässe je Sekunde für alle, die der rollenden Kugel im Weg stehen. */
    splash: 60,
    /** Anteil der Teamfahne, den eine Kugel nass macht. */
    banner: 0.45,
    /** Kekse für jede Figur des Teams, dessen Kugel ankommt. */
    cookies: 80,
  },
  /** Winterbäckerei (`bakery.ts`). */
  bakery: {
    /** Chance, dass ein nasser Helfer eine Zutat verliert; Schlitten immer. */
    drop: 0.12,
    /** So viele Zutaten verliert ein Waldlager. */
    camp: 2,
    /** Höchstens so viele liegen herum, und so lange (s). */
    max: 30,
    life: 45,
    /** Aufheben im Umkreis (m), höchstens so viele je Figur. */
    reach: 1.2,
    carry: 5,
    /** Zutaten für den ersten Riesen-Mutschelmann eines Teams, danach je so viele mehr. */
    need: 20,
    needUp: 12,
    giant: {
      /** Trockenheit (wie Schneemänner je Rundenlänge skaliert), Nässe je Wurf, Abstand, Weite, m/s. */
      dry: 2400,
      arm: 120,
      every: 1.5,
      range: 4.5,
      speed: 2,
      /** Nach so vielen Sekunden ist er von selbst zerbröselt. */
      life: 70,
      /** Erfahrung und Kekse für jede Figur in der Nähe, wenn er nass wird. */
      xp: 80,
      cookies: 70,
    },
  },
  /** Lawinenglocken (`bells.ts`). */
  bells: {
    /** Umkreis zum Läuten (m), Sekunden bis zur Übernahme mit einer Figur. */
    reach: 3.4,
    capture: 3,
    /** Balken in Prozent je Sekunde: beide Glocken, eine allein, je eine. */
    both: 5,
    one: 2,
    split: 1.2,
    /** Die Lawine: Vorwarnung (s), m/s, Halbmesser (m) klein bis groß, Weite (m). */
    warn: 2,
    speed: 7,
    rMin: 2,
    rMax: 4.6,
    way: 34,
    /** Bei vollem Anteil: Nässe für Figuren und Helfer, Schieben (m), Anteil des Schneemanns bzw. der Fahne. */
    splash: 420,
    push: 4,
    snowman: 0.4,
    banner: 0.15,
  },
  /** Schneeriese (`snowgiant.ts`). */
  snowGiant: {
    /** Feuerschalen: Umkreis (m), Sekunden bis eine Figur sie hat, Sekunden bis eine verlassene ganz erlischt (halb reicht zum Verlieren). */
    reach: 2.8,
    capture: 2.5,
    cool: 14,
    /** Mantel: Umkreis (m), Sekunden zum Nehmen, so viel Anteil schneller je Fahne Rückstand. */
    mantle: 2.4,
    take: 1.5,
    takeHelp: 0.25,
    /** So lange bleibt man Riese (s). */
    seconds: 40,
    /** Trockenheit je Rundenlänge (kurze Runden: weniger ausgebaute Figuren; lange: mehr), dazu je Fahne Rückstand dieser Anteil mehr. */
    dry: { 5: 4300, 8: 4900, 12: 5800 },
    help: 0.12,
    guard: 15,
    speed: 3.1,
    /** An Schneemännern und Fahne wirken seine Würfe nur zu diesem Anteil. */
    solid: 0.4,
    /** Schneeball aus der Hand: Nässe, Abstand (s), Weite (m); Körper (m). */
    arm: 220,
    every: 1.4,
    range: 4.2,
    body: 0.75,
    /** Trocknen durch andere wirkt nur zu diesem Anteil; Bremsen auch. */
    heal: 0.35,
    slowed: 0.5,
    /** So trocken ist die Figur mindestens, wenn der Mantel fällt. */
    after: 0.6,
    ball: { cooldown: 6, range: 11, r: 1.1, speed: 11, amt: 190, push: 1.5, slow: 0.35 },
    stomp: { cooldown: 9, r: 4, warn: 0.7, amt: 160, slow: 0.45 },
    /** Für jede Figur des anderen Teams, wenn sie den Riesen nass bekommen. */
    reward: { cookies: 80, xp: 70 },
  },
} as const;

/** Handicap und Verhalten der Bots je Stufe. */
export const BOT_TUNE: Readonly<Record<BotLevel, { think: number; arm: number; craft: number; cast: number; miss: number; retreat: number; dodge: number; brave: number }>> = {
  leicht: { think: 0.95, arm: 0.66, craft: 0.6, cast: 0.22, miss: 2.2, retreat: 0.2, dodge: 0, brave: 1.05 },
  mittel: { think: 0.45, arm: 0.92, craft: 0.92, cast: 0.6, miss: 0.8, retreat: 0.26, dodge: 0, brave: 1 },
  schwer: { think: 0.2, arm: 1, craft: 1, cast: 1, miss: 0.15, retreat: 0.27, dodge: 0.7, brave: 0.95 },
};
