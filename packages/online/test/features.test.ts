import { describe, expect, it } from 'vitest';
import { ALL_FEATURES, ownTestCodesFromEnv, FEATURE_NAMES, FEATURES, classFeatureBlocked, featureOnFor, featureOnForAll, featuresAnswer, featuresFromEnv, featuresMessage, normalizeFeatureCode, parseFeatureTestCodes, parseFeatures, testCodesFromEnv, type Feature } from '../src/features';

describe('Freigabepflichtige Schulfunktionen (#1359)', () => {
  it('sind ohne Variable, leer oder mit Unbekanntem aus', () => {
    expect(featuresFromEnv(undefined).size).toBe(0);
    expect(featuresFromEnv('').size).toBe(0);
    expect(featuresFromEnv('  ,; ').size).toBe(0);
    expect([...featuresFromEnv('irgendwas, ki')]).toEqual([]);
  });

  it('lassen sich einzeln oder mit „alle“ einschalten', () => {
    expect([...featuresFromEnv('fotos, Auswertung;ki-schueler')].sort()).toEqual(['auswertung', 'fotos', 'ki-schueler']);
    expect(featuresFromEnv('alle')).toBe(ALL_FEATURES);
    expect(featuresFromEnv('fotos ALLE').size).toBe(FEATURE_NAMES.length);
  });

  it('jeder Schalter hat Text und Issue', () => {
    for (const name of FEATURE_NAMES) {
      expect(name).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(FEATURES[name].label.length).toBeGreaterThan(5);
      expect(FEATURES[name].issues.length).toBeGreaterThan(0);
    }
  });

  it('kommen über GET /freigaben unverändert beim Browser an, Fremdes fällt weg', () => {
    const on = featuresFromEnv('mitleitung,bibliothek');
    const back = parseFeatures(JSON.parse(JSON.stringify(featuresMessage(on))));
    expect([...back].sort()).toEqual(['bibliothek', 'mitleitung']);
    expect(parseFeatures({ on: ['fotos', 'hack', 3] }).has('fotos')).toBe(true);
    expect(parseFeatures(null).size).toBe(0);
    expect(parseFeatures({ on: 'alle' }).size).toBe(0);
  });

  describe('Aktionen einer Klasse', () => {
    const none = () => false;
    const all = () => true;
    const only = (feature: Feature) => (f: Feature) => f === feature;
    const school = { school: { code: 'X', name: 'Schule' } };

    it('sperren Lernstand und Auswertung, Widerrufen bleibt', () => {
      expect(classFeatureBlocked({ action: 'progress', blob: 'abc' }, {}, none)).toBe('auswertung');
      expect(classFeatureBlocked({ action: 'progress', blob: '' }, {}, none)).toBeNull();
      expect(classFeatureBlocked({ action: 'due', cards: ['a'] }, {}, none)).toBe('auswertung');
      expect(classFeatureBlocked({ action: 'due', cards: [] }, {}, none)).toBeNull();
      expect(classFeatureBlocked({ action: 'due' }, {}, none)).toBeNull();
      expect(classFeatureBlocked({ action: 'getProgress' }, {}, none)).toBe('auswertung');
      expect(classFeatureBlocked({ action: 'dueCards' }, {}, none)).toBe('auswertung');
      expect(classFeatureBlocked({ action: 'configure', learning: true }, {}, none)).toBe('auswertung');
      expect(classFeatureBlocked({ action: 'configure', dueCards: true }, {}, none)).toBe('auswertung');
      expect(classFeatureBlocked({ action: 'configure', learning: false }, {}, none)).toBeNull();
      expect(classFeatureBlocked({ action: 'getProgress' }, {}, only('auswertung'))).toBeNull();
    });

    it('sperren KI für Schüler, Abschalten bleibt', () => {
      expect(classFeatureBlocked({ action: 'configure', aiPerWeek: 2 }, {}, none)).toBe('ki-schueler');
      expect(classFeatureBlocked({ action: 'configure', aiPerWeek: 0 }, {}, none)).toBeNull();
      expect(classFeatureBlocked({ action: 'configure', aiPerWeek: 2 }, {}, only('ki-schueler'))).toBeNull();
    });

    it('sperren geteilte Ausweise und Mitleitung in Schulklassen', () => {
      expect(classFeatureBlocked({ action: 'passes' }, {}, none)).toBe('mitleitung');
      expect(classFeatureBlocked({ action: 'setPasses' }, {}, none)).toBe('mitleitung');
      expect(classFeatureBlocked({ action: 'lead', lead: true }, school, none)).toBe('mitleitung');
      expect(classFeatureBlocked({ action: 'lead', lead: true }, {}, none)).toBeNull();
      expect(classFeatureBlocked({ action: 'lead', lead: false }, school, none)).toBeNull();
      expect(classFeatureBlocked({ action: 'lead', lead: true }, school, all)).toBeNull();
    });

    it('lassen alles Übrige durch', () => {
      for (const action of ['view', 'join', 'card', 'configure', 'addPack', 'addTask', 'leave', 'dissolve']) expect(classFeatureBlocked({ action }, school, none)).toBeNull();
    });
  });
});

describe('Testliste FREIGABEN_TEST (#1359)', () => {
  const test = testCodesFromEnv('🦊🍀☀️🎲🐢🌙, 🐸 🍎 🐸 🍓 🍕 ⭐');
  it('schaltet alles nur für die genannten Codes ein', () => {
    expect(featureOnFor(new Set(), test, 'auswertung', ['🦊🍀☀🎲🐢🌙'])).toBe(true);
    expect(featureOnFor(new Set(), test, 'ki-schueler', ['🐸🍎🐸🍓🍕⭐'])).toBe(true);
    expect(featureOnFor(new Set(), test, 'auswertung', ['🐶🐱🦊🐻🐸🐧'])).toBe(false);
    expect(featureOnFor(new Set(), test, 'auswertung')).toBe(false);
    expect(featureOnFor(new Set(), testCodesFromEnv(undefined), 'auswertung', ['🦊🍀☀️🎲🐢🌙'])).toBe(false);
    expect(featureOnFor(new Set<Feature>(['fotos']), new Set(), 'fotos', [])).toBe(true);
  });
  it('schaltet über einen bekannten Testcode keine fremde Schule oder Klasse frei (SRV-A-6)', () => {
    const family = '🦊🍀☀️🎲🐢🌙';
    const foreign = '🐶🐱🦊🐻🐸🐧';
    expect(featureOnForAll(new Set(), test, 'schulzuordnung', [foreign, family])).toBe(false);
    expect(featureOnForAll(new Set(), test, 'schulzuordnung', [family, null])).toBe(false);
    expect(featureOnForAll(new Set(), test, 'schulzuordnung', [family, '🐸🍎🐸🍓🍕⭐'])).toBe(true);
    expect(featureOnForAll(new Set(), test, 'schulzuordnung', [])).toBe(false);
    expect(featureOnForAll(new Set<Feature>(['schulzuordnung']), test, 'schulzuordnung', [foreign, null])).toBe(true);
  });
  it('verrät über POST /freigaben nur gefragte Codes', () => {
    const answer = featuresAnswer(new Set(), test, ['🐶🐱🦊🐻🐸🐧', '🦊🍀☀️🎲🐢🌙', 3]);
    expect(answer).toEqual({ on: [], test: ['🦊🍀☀️🎲🐢🌙'] });
    expect(parseFeatureTestCodes(answer).has(normalizeFeatureCode('🦊🍀☀🎲🐢🌙'))).toBe(true);
    expect(featuresAnswer(new Set(), test, undefined).test).toEqual([]);
  });
});

describe('Passtiere der Klasse (#1771)', () => {
  it('„seen“ geht nur mit dem Schalter stillarbeit-klassentiere', () => {
    expect(classFeatureBlocked({ action: 'seen', pet: 'fuchs.-1.punkte' }, {}, () => false)).toBe('stillarbeit-klassentiere');
    expect(classFeatureBlocked({ action: 'seen', pet: 'fuchs.-1.punkte' }, {}, (f) => f === 'stillarbeit-klassentiere')).toBeNull();
  });

  it('ist ohne FREIGABEN aus und über die Testliste einer Klasse an', () => {
    expect(featureOnFor(featuresFromEnv(''), testCodesFromEnv('🐶🐱🦊🐻🐸🐧'), 'stillarbeit-klassentiere', ['🐶🐱🦊🐻🐸🐧'])).toBe(true);
    expect(featureOnFor(featuresFromEnv('briefkasten-pass,stillarbeit-mikrofon'), testCodesFromEnv('🐶🐱🦊🐻🐸🐧'), 'stillarbeit-klassentiere', ['🐱🐱🐱🐱🐱🐱'])).toBe(false);
  });
});

describe('Schalter, die nur global gelten (stadt-gleisplan)', () => {
  it('schaltet keine Testliste ein, nur der Name in FREIGABEN', () => {
    const code = '🦊🍀☀️🎲🐢🌙';
    const list = testCodesFromEnv(code);
    expect(featureOnFor(new Set(), list, 'stadt-gleisplan', [code])).toBe(false);
    expect(featureOnForAll(new Set(), list, 'stadt-gleisplan', [code])).toBe(false);
    expect(featureOnFor(new Set(), list, 'blatt-abgabe', [code])).toBe(true);
    expect(featureOnFor(featuresFromEnv('stadt-gleisplan'), new Set(), 'stadt-gleisplan')).toBe(true);
  });
});

describe('eigene Testliste je Schalter (freunde-mitteilung)', () => {
  const code = '🦊🍀☀️🎲🐢🌙';
  it('die allgemeine Liste schaltet die Mitteilung nicht ein', () => {
    const general = testCodesFromEnv(code);
    expect(featureOnFor(new Set(), general, 'blatt-abgabe', [code])).toBe(true);
    expect(featureOnFor(new Set(), general, 'freunde-mitteilung', [code])).toBe(false);
    expect(featuresAnswer(new Set(), general, [code]).own).toBeUndefined();
  });
  it('der eigene Eintrag schaltet nur die Mitteilung ein, auch in der Antwort an das Gerät', () => {
    const own = new Set(ownTestCodesFromEnv('freunde-mitteilung', code));
    expect(featureOnFor(new Set(), own, 'freunde-mitteilung', [code])).toBe(true);
    expect(featureOnFor(new Set(), own, 'blatt-abgabe', [code])).toBe(false);
    const parsed = parseFeatureTestCodes(featuresAnswer(new Set(), own, [code]));
    expect(featureOnFor(new Set(), parsed, 'freunde-mitteilung', [code])).toBe(true);
    expect(featureOnFor(new Set(), parsed, 'blatt-abgabe', [code])).toBe(false);
  });
});
