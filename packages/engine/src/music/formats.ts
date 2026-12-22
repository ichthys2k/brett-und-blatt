/*
 * Musik-Formate für Aufgabenvorlagen (#2006): Eine Vorlage rechnet mit Zahlen (Töne, Intervalle, Notenwerte, siehe `theory.ts`); das Format
 * `musik:<art>` schreibt das Ergebnis als Wort („fis“, „kleine Terz“, „D-Dur“). Dazu passende Falschantworten in derselben Schreibweise.
 */
import { CHORD_KINDS, chordName, chordSymbol, COMMON_INTERVALS, degreeName, functionName, intervalName, intervalNumberName, isTon, makeTon, noteValueName, splitTon, tonName, tonNameWithOctave, transpose, valueCodeOf, type ChordKind } from './theory';

export const MUSIC_FORMATS = ['musik:ton', 'musik:lage', 'musik:intervall', 'musik:intervallzahl', 'musik:akkord', 'musik:symbol', 'musik:notenwert', 'musik:pause', 'musik:takt', 'musik:vorzeichen', 'musik:funktion', 'musik:stufe'] as const;
export type MusicFormat = (typeof MUSIC_FORMATS)[number];

export const isMusicFormat = (format: string | undefined): format is MusicFormat => (MUSIC_FORMATS as readonly string[]).includes(format ?? '');

/** Akkord bzw. Tonart als eine Zahl: Ton + 100 · Art (1 Dur, 2 Moll, 3 vermindert …). */
export const chordCode = (root: number, kind: number): number => Math.round((root + 100 * kind) * 10) / 10;
function splitChord(code: number): { root: number; kind: ChordKind } | null {
  const n = Math.round(code / 100);
  const kind = CHORD_KINDS[n - 1];
  const root = Math.round((code - 100 * n) * 10) / 10;
  return kind && isTon(root) ? { root, kind } : null;
}

const TIMES: readonly [number, number][] = [[2, 4], [3, 4], [4, 4], [6, 8], [2, 2], [3, 8], [5, 4], [9, 8], [12, 8], [7, 8]];
/** Taktart als eine Zahl: Zähler + Nenner/100 (3/4 → 3,04; 12/8 → 12,08). */
export const timeCode = (beats: number, unit: number): number => Math.round((beats + unit / 100) * 100) / 100;

/** Schreibt einen Wert im Musik-Format; null, wenn es dafür keinen Namen gibt (die Vorlage würfelt dann neu). */
export function musicText(value: number, format: MusicFormat): string | null {
  switch (format) {
    case 'musik:ton': return isTon(value) ? tonName(value) : null;
    case 'musik:lage': return isTon(value) ? tonNameWithOctave(value) : null;
    case 'musik:intervall': return intervalName(value);
    case 'musik:intervallzahl': return intervalNumberName(value);
    case 'musik:akkord':
    case 'musik:symbol': {
      const c = splitChord(value);
      return c && (format === 'musik:akkord' ? chordName : chordSymbol)(c.root, c.kind);
    }
    case 'musik:notenwert':
    case 'musik:pause': {
      const code = valueCodeOf(value);
      return code === null ? null : noteValueName(format === 'musik:pause' ? -code : code);
    }
    case 'musik:takt': {
      const beats = Math.floor(value + 1e-9);
      const unit = Math.round((value - beats) * 100);
      return beats >= 1 && [2, 4, 8, 16].includes(unit) ? `${beats}/${unit}-Takt` : null;
    }
    case 'musik:vorzeichen':
      if (!Number.isInteger(value) || Math.abs(value) > 7) return null;
      return value === 0 ? 'keine Vorzeichen' : value > 0 ? `${value} ${value === 1 ? 'Kreuz' : 'Kreuze'}` : `${-value} ${value === -1 ? 'Be' : 'Bes'}`;
    case 'musik:funktion': return functionName(value);
    case 'musik:stufe': return degreeName(value);
  }
}

/** In welcher Form die Antwort erwartet wird (Hinweisstufe 1), nie der Wert. */
export function musicAnswerForm(format: string | undefined): string | undefined {
  if (!isMusicFormat(format)) return undefined;
  return {
    'musik:ton': 'als deutscher Tonname, z. B. fis oder es',
    'musik:lage': 'als Tonname mit Oktavstrichen',
    'musik:intervall': 'mit Art und Namen, z. B. kleine Terz',
    'musik:intervallzahl': 'als Name, z. B. Terz',
    'musik:akkord': 'mit Grundton und Art, z. B. C-Dur oder a-Moll',
    'musik:symbol': 'als Akkordsymbol, z. B. C oder Am',
    'musik:notenwert': 'als Notenwert, z. B. Viertelnote',
    'musik:pause': 'als Pause, z. B. Viertelpause',
    'musik:takt': 'als Taktart, z. B. 3/4',
    'musik:vorzeichen': 'als Anzahl mit Art, z. B. 2 Kreuze oder 1 Be',
    'musik:funktion': 'als Hauptfunktion',
    'musik:stufe': 'als römische Zahl',
  }[format];
}

/** Glaubwürdige falsche Werte zu einer Lösung, die nächsten zuerst (mindestens fünf, wo es so viele gibt). */
export function musicNearby(value: number, format: MusicFormat): number[] {
  const byDistance = (list: readonly number[]) => [...list].sort((a, b) => Math.abs(a - value) - Math.abs(b - value));
  switch (format) {
    case 'musik:ton':
    case 'musik:lage': {
      const p = splitTon(value);
      if (!p) return [];
      const near = [1, -1, 2, -2, 3, -3].map((d) => {
        // h, dis, eis … neben Stammtönen: Nachbarn behalten nur gebräuchliche Vorzeichen
        const t = makeTon(p.step + d, Math.sign(p.acc));
        return ['eis', 'his', 'ces', 'fes'].includes(tonName(t)) ? makeTon(p.step + d) : t;
      });
      const others = p.acc ? [makeTon(p.step), makeTon(p.step, -p.acc)] : [];
      return [...others, ...near];
    }
    case 'musik:intervall': return byDistance(COMMON_INTERVALS.filter((i) => i !== value)).slice(0, 6);
    case 'musik:intervallzahl': return byDistance([0, 1, 2, 3, 4, 5, 6, 7].filter((i) => i !== Math.round(value))).slice(0, 6);
    case 'musik:akkord':
    case 'musik:symbol': {
      const c = splitChord(value);
      if (!c) return [];
      const kind = CHORD_KINDS.indexOf(c.kind) + 1;
      const move = (interval: number, k: number, dir: 1 | -1 = 1) => {
        const t = transpose(c.root, interval, dir);
        return t === null || Math.abs(splitTon(t)!.acc) > 1 ? [] : [chordCode(t, k)];
      };
      if (kind > 4) return [...[5, 6, 7].filter((k) => k !== kind).map((k) => chordCode(c.root, k)), ...move(4, kind), ...move(3, kind), ...move(1, kind)];
      if (kind > 2) return [1, 2, 3, 4].filter((k) => k !== kind).map((k) => chordCode(c.root, k)).concat(move(3, kind), move(4, kind), move(1, kind));
      return [chordCode(c.root, 3 - kind), ...move(4, kind), ...move(3, kind), ...move(1, kind), ...(kind === 1 ? move(1.9, 2, -1) : move(1.9, 1)), ...move(1, kind, -1)];
    }
    case 'musik:notenwert':
    case 'musik:pause': return byDistance([1, 1 / 2, 1 / 4, 1 / 8, 1 / 16, 3 / 4, 3 / 8, 3 / 16].filter((v) => Math.abs(v - value) > 1e-9));
    case 'musik:takt': return TIMES.map(([a, b]) => timeCode(a, b)).filter((t) => t !== value).slice(0, 6);
    case 'musik:vorzeichen': return [-value, value + 1, value - 1, value + 2, value - 2, -value - 1, -value + 1].filter((v) => v !== value && Math.abs(v) <= 7);
    case 'musik:funktion': return [1, 4, 5].filter((v) => v !== value);
    case 'musik:stufe': return byDistance([1, 2, 3, 4, 5, 6, 7].filter((v) => v !== value));
  }
}

/** Weitere gültige Schreibweisen beim Tippen: „3/4“ für „3/4-Takt“, „Viertel“ für „Viertelnote“. */
export function musicAliases(correct: string): string[] {
  const time = /^(\d+\/\d+)-Takt$/.exec(correct.trim());
  if (time) return [time[1]!];
  const note = /^((?:punktierte )?(?:Viertel|Achtel|Sechzehntel))note$/.exec(correct.trim());
  return note ? [note[1]!] : [];
}

/** Ist das der Name einer Tonart („fis-Moll“)? Dann zählt kein Tippfehler: „cis-Moll“ ist eine andere Tonart. */
export const isKeyName = (text: string): boolean => /^(?:[a-h](?:is|es)?|es|as)-(?:dur|moll)$/i.test(text.trim());
