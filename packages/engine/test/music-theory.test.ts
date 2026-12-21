import { describe, expect, it } from 'vitest';
import { musicTheory } from '../src';
import { musicNearby, MUSIC_FORMATS, musicText, chordCode, timeCode } from '../src/music/formats';

const {
  cadence, CHORD_KINDS, chordName, chordSymbol, chordTones, COMMON_INTERVALS, frequencyOf, intervalBetween, intervalName, midiOf, noteValue, noteValueName, parseTonId, SCALE_KINDS, scaleTones, semitonesOf, signatureOf, signatureTones,
  splitTon, tonicOf, tonName, tonNameWithOctave, transpose, valueCodeOf,
} = musicTheory;

const t = (id: string): number => {
  const v = parseTonId(id);
  if (v === null) throw new Error(id);
  return v;
};
const names = (tones: readonly number[] | null) => tones?.map(tonName).join(' ');

describe('Musiklehre: Töne (#2006)', () => {
  it('liest Kennungen und schreibt deutsche Namen', () => {
    expect([t('c1'), t('fis1'), t('b1'), t('h0'), t('es2'), t('gm1'), t('g-1'), t('c')]).toEqual([0, 3.1, 5.9, -1, 8.9, -10, -10, 0]);
    for (const [id, name] of [['as1', 'as'], ['ases1', 'ases'], ['es1', 'es'], ['eis1', 'eis'], ['ces1', 'ces'], ['des1', 'des'], ['b1', 'b'], ['h1', 'h'], ['heses1', 'heses'], ['fisis1', 'fisis'], ['ais1', 'ais']] as const) expect(tonName(t(id)), id).toBe(name);
    for (const bad of ['i1', 'hes1', 'bis1', 'aes1', 'ees1', 'cs1', 'c9', '', 'viertel', 'c1x']) expect(parseTonId(bad), bad).toBeNull();
  });
  it('Oktavlagen', () => {
    expect(['cm1', 'c0', 'c1', 'c2', 'c3', 'bm1', 'h0'].map((x) => tonNameWithOctave(t(x)))).toEqual(['C', 'c', "c'", "c''", "c'''", 'B', 'h']);
    expect(tonNameWithOctave(t('cm2'))).toBe('Kontra-C');
  });
  it('MIDI und Frequenz', () => {
    expect([t('c1'), t('a1'), t('c0'), t('h0'), t('ces1'), t('his0'), t('b1'), t('c3')].map(midiOf)).toEqual([60, 69, 48, 59, 59, 60, 70, 84]);
    expect(frequencyOf(t('a1'))).toBe(440);
    expect(frequencyOf(t('c1'))).toBeCloseTo(261.626, 2);
    expect(frequencyOf(t('fis1'))).toBeCloseTo(frequencyOf(t('ges1')), 9);
  });
  it('weist krumme Zahlen ab', () => {
    for (const x of [0.3, 0.5, 1.25, NaN, Infinity, 100]) expect(splitTon(x), String(x)).toBeNull();
    expect(splitTon(-1.1)).toEqual({ step: -1, acc: -1 });
  });
});

describe('Musiklehre: Intervalle', () => {
  const TABLE: [string, string, string, number][] = [
    ['c1', 'c1', 'reine Prime', 0], ['c1', 'des1', 'kleine Sekunde', 1], ['c1', 'cis1', 'übermäßige Prime', 1], ['c1', 'd1', 'große Sekunde', 2], ['e1', 'f1', 'kleine Sekunde', 1], ['h0', 'c1', 'kleine Sekunde', 1],
    ['c1', 'dis1', 'übermäßige Sekunde', 3], ['c1', 'es1', 'kleine Terz', 3], ['d1', 'f1', 'kleine Terz', 3], ['c1', 'e1', 'große Terz', 4], ['cis1', 'es1', 'verminderte Terz', 2], ['c1', 'f1', 'reine Quarte', 5], ['f1', 'h1', 'übermäßige Quarte', 6],
    ['h0', 'f1', 'verminderte Quinte', 6], ['c1', 'g1', 'reine Quinte', 7], ['h0', 'fis1', 'reine Quinte', 7], ['c1', 'gis1', 'übermäßige Quinte', 8], ['c1', 'as1', 'kleine Sexte', 8], ['e1', 'c2', 'kleine Sexte', 8], ['c1', 'a1', 'große Sexte', 9],
    ['gis1', 'f2', 'verminderte Septime', 9], ['c1', 'b1', 'kleine Septime', 10], ['g1', 'f2', 'kleine Septime', 10], ['c1', 'h1', 'große Septime', 11], ['f1', 'f2', 'reine Oktave', 12], ['c1', 'd2', 'große None', 14], ['c1', 'e2', 'große Dezime', 16],
  ];
  for (const [a, b, name, semis] of TABLE)
    it(`${a}–${b} ist: ${name}`, () => {
      const i = intervalBetween(t(a), t(b))!;
      expect(intervalName(i)).toBe(name);
      expect(semitonesOf(i)).toBe(semis);
      expect(intervalBetween(t(b), t(a))).toBe(i);
      expect(transpose(t(a), i)).toBe(t(b));
      expect(transpose(t(b), i, -1)).toBe(t(a));
    });
  it('alle gebräuchlichen Intervalle haben einen Namen und sind der Größe nach geordnet', () => {
    expect(COMMON_INTERVALS.map(intervalName)).not.toContain(null);
    const semis = COMMON_INTERVALS.map(semitonesOf);
    expect(semis).toEqual([...semis].sort((a, b) => a - b));
  });
});

describe('Musiklehre: alle 24 Tonarten', () => {
  const MAJOR: Record<string, number> = { c: 0, g: 1, d: 2, a: 3, e: 4, h: 5, fis: 6, f: -1, b: -2, es: -3, as: -4, des: -5 };
  const MINOR: Record<string, number> = { a: 0, e: 1, h: 2, fis: 3, cis: 4, gis: 5, dis: 6, d: -1, g: -2, c: -3, f: -4, b: -5 };
  for (const [minor, table] of [[false, MAJOR], [true, MINOR]] as const)
    for (const [id, n] of Object.entries(table))
      it(`${id}-${minor ? 'Moll' : 'Dur'}: ${n} Vorzeichen, Tonleiter passt dazu`, () => {
        const tonic = t(`${id}1`);
        expect(signatureOf(tonic, minor)).toBe(n);
        expect(tonName(tonicOf(n, minor)!)).toBe(id);
        const scale = scaleTones(tonic, minor ? 'moll' : 'dur')!;
        // sieben verschiedene Stammtöne; die Versetzungen sind genau die Vorzeichen der Tonart
        expect(scale.map((x) => splitTon(x)!.step - splitTon(tonic)!.step)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
        expect(new Set(scale.filter((x) => splitTon(x)!.acc !== 0).map(tonName))).toEqual(new Set(signatureTones(n).map(tonName)));
      });
  it('Reihenfolge der Vorzeichen', () => {
    expect(names(signatureTones(7))).toBe('fis cis gis dis ais eis his');
    expect(names(signatureTones(-7))).toBe('b es as des ges ces fes');
    expect(tonicOf(8)).toBeNull();
  });
});

describe('Musiklehre: Tonleitern und Akkorde', () => {
  it('Tonleitern', () => {
    expect(names(scaleTones(t('a0'), 'harmonisch'))).toBe('a h c d e f gis a');
    expect(names(scaleTones(t('a0'), 'melodisch', true))).toBe('a h c d e fis gis a g f e d c h a');
    expect(names(scaleTones(t('c1'), 'durpentatonik'))).toBe('c d e g a c');
    expect(names(scaleTones(t('a0'), 'mollpentatonik'))).toBe('a c d e g a');
    expect(names(scaleTones(t('c1'), 'blues'))).toBe('c es f ges g b c');
    expect(scaleTones(t('c1'), 'chromatisch')!.map(midiOf)).toEqual([60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72]);
    expect(scaleTones(t('c1'), 'ganzton')!.map(midiOf)).toEqual([60, 62, 64, 66, 68, 70, 72]);
    for (const k of SCALE_KINDS) expect(midiOf(scaleTones(t('d1'), k)!.at(-1)!) - midiOf(t('d1')), k).toBe(12);
  });
  it('Dreiklänge, Septakkorde, Umkehrungen', () => {
    const semis = (k: (typeof CHORD_KINDS)[number]) => chordTones(0, k)!.map(midiOf).map((m) => m - 60);
    expect(CHORD_KINDS.map(semis)).toEqual([[0, 4, 7], [0, 3, 7], [0, 3, 6], [0, 4, 8], [0, 4, 7, 10], [0, 4, 7, 11], [0, 3, 7, 10]]);
    expect(chordTones(t('c1'), 'dur', 1)!.map(tonNameWithOctave)).toEqual(["e'", "g'", "c''"]);
    expect(chordTones(t('c1'), 'dur', 2)!.map(tonNameWithOctave)).toEqual(["g'", "c''", "e''"]);
    expect(names(chordTones(t('g1'), 'septakkord', 3))).toBe('f g h d');
    expect(names(chordTones(t('fis1'), 'dur'))).toBe('fis ais cis');
    expect([chordName(t('b1'), 'dur'), chordName(t('fis1'), 'moll'), chordName(t('h1'), 'vermindert'), chordName(t('g1'), 'septakkord'), chordSymbol(t('a1'), 'moll')]).toEqual(['B-Dur', 'fis-Moll', 'h vermindert', 'G7', 'Am']);
  });
  it('Kadenz in allen Dur- und Molltonarten: Stufen, Leitton, enge Lage', () => {
    expect(cadence(0)!.map((c) => names(c.tones))).toEqual(['c e g', 'c f a', 'h d g', 'c e g']);
    expect(cadence(t('a1'), true)!.map((c) => chordName(c.root, c.kind))).toEqual(['a-Moll', 'd-Moll', 'E-Dur', 'a-Moll']);
    for (const minor of [false, true])
      for (let n = -6; n <= 6; n++) {
        const chords = cadence(tonicOf(n, minor)!, minor)!;
        for (let i = 1; i < 4; i++) for (let k = 0; k < 3; k++) expect(Math.abs(midiOf(chords[i]!.tones[k]!) - midiOf(chords[i - 1]!.tones[k]!))).toBeLessThanOrEqual(3);
      }
  });
});

describe('Musiklehre: Notenwerte und Formate', () => {
  it('Dauern und Namen', () => {
    expect([1, 2, 4, 8, 16, 4.5, 2.5, 12, -4].map((c) => noteValue(c)!.ticks)).toEqual([192, 96, 48, 24, 12, 72, 144, 16, 48]);
    expect([1, 2.5, 4, -2, -8, 12].map(noteValueName)).toEqual(['ganze Note', 'punktierte halbe Note', 'Viertelnote', 'halbe Pause', 'Achtelpause', 'Triolenachtel']);
    for (const bad of [0, 3, 32, 4.25]) expect(noteValue(bad)).toBeNull();
    expect([valueCodeOf(3 / 8), valueCodeOf(1 / 4), valueCodeOf(5 / 8)]).toEqual([4.5, 4, null]);
  });
  it('jedes Format schreibt und liefert Falschantworten, die anders heißen', () => {
    const samples: Record<(typeof MUSIC_FORMATS)[number], [number, string]> = {
      'musik:ton': [3.1, 'fis'], 'musik:lage': [10.1, "fis''"], 'musik:intervall': [1.9, 'kleine Terz'], 'musik:intervallzahl': [1.9, 'Terz'], 'musik:akkord': [chordCode(-1.1, 2), 'b-Moll'], 'musik:symbol': [chordCode(5, 2), 'Am'],
      'musik:notenwert': [1 / 4, 'Viertelnote'], 'musik:pause': [1 / 8, 'Achtelpause'], 'musik:takt': [timeCode(6, 8), '6/8-Takt'], 'musik:vorzeichen': [-1, '1 Be'], 'musik:funktion': [5, 'Dominante'], 'musik:stufe': [4, 'IV'],
    };
    for (const f of MUSIC_FORMATS) {
      const [value, text] = samples[f];
      expect(musicText(value, f), f).toBe(text);
      const near = new Set(musicNearby(value, f).map((v) => musicText(v, f)));
      expect(near.has(null), f).toBe(false);
      near.delete(text);
      expect(near.size, f).toBeGreaterThanOrEqual(f === 'musik:funktion' ? 2 : 3);
    }
    expect(musicText(chordCode(0, 9), 'musik:akkord')).toBeNull();
    expect(musicText(5 / 8, 'musik:notenwert')).toBeNull();
  });
});
