import { describe, expect, it } from 'vitest';
import {
  MAX_FIGURE_TEXT,
  type FigureSpec,
  FIGURE_PATTERNS,
  FIGURE_PETS,
  FIGURE_BUILDS,
  FIGURE_BROWS,
  FIGURE_MOUTHS,
  FIGURE_EYES,
  DEFAULT_FIGURE,
  FIGURE_BONES,
  FIGURE_CATALOG,
  FIGURE_CLIPS,
  FIGURE_FACES,
  FIGURE_FX,
  FIGURE_ITEMS,
  figureClipFor,
  FIGURE_PART_SLOTS,
  clampFigure,
  cleanPlayerFigure,
  figureFromSeed,
  figureUnlock,
  parsePlayerFigure,
  partnerLook,
  petFigureText,
  randomFigure,
  serializePlayerFigure,
  withFigureValue,
  type CrestProgress,
} from '../src';

type FigureKeyLike = { rot?: number; x?: number; y?: number; sx?: number; sy?: number };

const none: CrestProgress = { stamps: 0, trophies: 0, wins: 0, played: 0, tournamentWins: 0, categoriesComplete: 0 };
const all: CrestProgress = { stamps: 99, trophies: 99, wins: 99, played: 99, tournamentWins: 99, categoriesComplete: 9 };

describe('Spielfigur (#1579)', () => {
  it('schreibt die Vorgabe in fester Reihenfolge', () => {
    expect(serializePlayerFigure(DEFAULT_FIGURE)).toBe(
      'haut:1;haare:kurz.2;augen:gross;mund:laecheln;brille:keine.5;hut:keine.5;oben:tshirt.5;unten:hose.11;schuhe:turnschuh.0;extra:keine.0;tier:fuchs;fell:-1;muster:keins;thut:keine.6;tbrille:keine.5;thals:keine.0;raum:0;brauen:keine;statur:kind;ohren:rund',
    );
  });

  it('schreibt „Figur als Profilbild“ nur, wenn gesetzt, und bleibt unter der Längengrenze', () => {
    expect(serializePlayerFigure({ ...DEFAULT_FIGURE, asPicture: false })).toBe(serializePlayerFigure(DEFAULT_FIGURE));
    const text = serializePlayerFigure({ ...DEFAULT_FIGURE, asPicture: true });
    expect(text).toBe(`${serializePlayerFigure(DEFAULT_FIGURE)};bild:figur`);
    expect(parsePlayerFigure(text)!.asPicture).toBe(true);
    expect(parsePlayerFigure('haut:2;bild:foto')!.asPicture).toBeUndefined();
    // Längste Form je Platz: auch mit dem Zusatz darf Raum und Protokoll nichts abschneiden (MAX_FIGURE_TEXT).
    const longest = (list: readonly string[]) => [...list].sort((a, b) => b.length - a.length)[0]!;
    let spec: FigureSpec = { ...DEFAULT_FIGURE, asPicture: true, eyes: longest(FIGURE_EYES) as FigureSpec['eyes'], mouth: longest(FIGURE_MOUTHS) as FigureSpec['mouth'], brows: longest(FIGURE_BROWS) as FigureSpec['brows'], build: longest(FIGURE_BUILDS) as FigureSpec['build'] };
    for (const slot of FIGURE_PART_SLOTS) spec = withFigureValue(spec, slot.key, longest(slot.forms), slot.colors - 1);
    spec.pet.kind = longest(FIGURE_PETS);
    spec.pet.pattern = longest(FIGURE_PATTERNS) as FigureSpec['pet']['pattern'];
    const full = serializePlayerFigure(spec);
    expect(full.length).toBeLessThanOrEqual(MAX_FIGURE_TEXT);
    expect(parsePlayerFigure(full)!.asPicture).toBe(true);
  });

  it('liest in beliebiger Reihenfolge und schreibt Normalform', () => {
    const text = 'raum:1;tier:hase;fell:4;hut:krone.2;haut:6;augen:sterne;haare:zoepfe.8;thals:fliege.3';
    const spec = parsePlayerFigure(text)!;
    expect(spec).toMatchObject({ skin: 6, eyes: 'sterne', inRoom: true, hat: { form: 'krone', color: 2 }, hair: { form: 'zoepfe', color: 8 } });
    expect(spec.pet).toMatchObject({ kind: 'hase', fur: 4, neck: { form: 'fliege', color: 3 } });
    const clean = cleanPlayerFigure(text)!;
    expect(parsePlayerFigure(clean)).toEqual(spec);
    expect(cleanPlayerFigure(clean)).toBe(clean);
  });

  it('liest Brauen und Statur und bleibt mit alten Beschreibungen verträglich', () => {
    const spec = parsePlayerFigure('haut:2;brauen:skeptisch;statur:gross;augen:laessig;mund:zahnluecke;oben:narrenwams.6;ohren:spitz;tier:drache')!;
    expect(spec).toMatchObject({ brows: 'skeptisch', build: 'gross', eyes: 'laessig', mouth: 'zahnluecke', ears: 'spitz', top: { form: 'narrenwams', color: 6 } });
    expect(spec.pet.kind).toBe('drache');
    expect(parsePlayerFigure('haut:2;brauen:boese;statur:riese')).toMatchObject({ brows: 'keine', build: 'kind' });
    expect(withFigureValue(DEFAULT_FIGURE, 'statur', 'gross', null).build).toBe('gross');
    expect(withFigureValue(DEFAULT_FIGURE, 'brauen', 'wild', null).brows).toBe('wild');
  });

  it('jede Form an jedem Platz ist stabil (Schreiben, Lesen, Schreiben)', () => {
    for (const slot of FIGURE_PART_SLOTS) {
      for (const form of slot.forms) {
        const spec = withFigureValue(DEFAULT_FIGURE, slot.key, form, slot.colors - 1);
        const text = serializePlayerFigure(spec);
        expect(text).toContain(`${slot.key}:${form}.${slot.colors - 1}`);
        expect(serializePlayerFigure(parsePlayerFigure(text)!)).toBe(text);
      }
    }
  });

  it('verwirft alles, was nicht erlaubt ist', () => {
    expect(parsePlayerFigure(null)).toBeNull();
    expect(parsePlayerFigure('')).toBeNull();
    expect(parsePlayerFigure('x'.repeat(400))).toBeNull();
    expect(parsePlayerFigure('keine figur')).toBeNull();
    const odd = parsePlayerFigure('haut:99;haare:<b>.3;augen:laser;hut:krone.77;tier:greif;fell:-5;muster:karo;raum:ja')!;
    expect(odd).toEqual({ ...DEFAULT_FIGURE, hair: { form: 'kurz', color: 3 }, hat: { form: 'krone', color: 5 } });
    expect(cleanPlayerFigure('haut:2')).toContain('haut:2;');
  });

  it('Freischalten: Aussehen immer frei, Zubehör mit dem Spielen', () => {
    for (const slot of ['haare', 'oben', 'unten', 'schuhe']) for (const form of FIGURE_PART_SLOTS.find((s) => s.key === slot)!.forms) {
      if (form === 'ruestung' || form === 'magierrobe') continue;
      expect(figureUnlock(slot, form, none).ok).toBe(true);
    }
    expect(figureUnlock('hut', 'krone', { ...none, trophies: 4 })).toEqual({ ok: false, hint: '5 Pokale (du hast 4)' });
    expect(figureUnlock('hut', 'krone', { ...none, trophies: 5 }).ok).toBe(true);
    // Das Tier hat dieselben Regeln für Hut und Brille.
    expect(figureUnlock('thut', 'krone', none).ok).toBe(false);
    expect(figureUnlock('tbrille', 'stern', { ...none, wins: 3 }).ok).toBe(true);
    const clamped = clampFigure(parsePlayerFigure('hut:krone.2;extra:umhang.3;thut:helm.1;brille:rund.4')!, none);
    expect(clamped).toMatchObject({ hat: { form: 'keine', color: 2 }, extra: { form: 'keine', color: 3 }, glasses: { form: 'rund', color: 4 } });
    expect(clamped.pet.hat.form).toBe('keine');
  });

  it('Partnerlook gibt dem Tier Hut, Brille und Schal des Kindes', () => {
    const spec = partnerLook(parsePlayerFigure('hut:zauberhut.6;brille:rund.5;extra:schal.1')!);
    expect(spec.pet).toMatchObject({ hat: { form: 'zauberhut', color: 6 }, glasses: { form: 'rund', color: 5 }, neck: { form: 'schal', color: 1 } });
  });

  it('Tierwechsel setzt das Fell auf die Farbe der Art', () => {
    const spec = withFigureValue(withFigureValue(DEFAULT_FIGURE, 'tier', null, 3), 'tier', 'baer', null);
    expect(spec.pet).toMatchObject({ kind: 'baer', fur: -1 });
  });

  it('Zufall: nur freie Teile, und gleicher Name gibt gleiche Figur', () => {
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 200; i++) {
      const spec = randomFigure(rng, none);
      expect(clampFigure(spec, none)).toEqual(spec);
      expect(parsePlayerFigure(serializePlayerFigure(spec))).toEqual(spec);
    }
    expect(randomFigure(rng, all)).toBeTruthy();
    expect(figureFromSeed('Bot Bruno')).toEqual(figureFromSeed('Bot Bruno'));
    expect(serializePlayerFigure(figureFromSeed('Bot Bruno'))).not.toBe(serializePlayerFigure(figureFromSeed('Bot Berta')));
  });

  it('Clips nutzen nur bekannte Gelenke und Zeitpunkte von 0 bis 1', () => {
    const ids = new Set<string>();
    for (const clip of FIGURE_CLIPS) {
      expect(ids.has(clip.id)).toBe(false);
      ids.add(clip.id);
      expect(clip.ms).toBeGreaterThan(0);
      for (const [bone, keys] of Object.entries(clip.tracks)) {
        expect(FIGURE_BONES).toContain(bone);
        expect(keys![0]!.at).toBe(0);
        expect(keys![keys!.length - 1]!.at).toBe(1);
        for (let i = 1; i < keys!.length; i++) expect(keys![i]!.at).toBeGreaterThanOrEqual(keys![i - 1]!.at);
      }
    }
    expect([...ids]).toEqual(expect.arrayContaining(['stehen', 'winken', 'huepfen', 'jubeln', 'laufen', 'staunen', 'heimlaufen']));
  });

  it('Clips kehren in die Grundhaltung zurück, Schleifen enden, wie sie beginnen (#1583)', () => {
    const neutral = (key: FigureKeyLike) => !key.rot && !key.x && !key.y && (key.sx ?? 1) === 1 && (key.sy ?? 1) === 1;
    for (const clip of FIGURE_CLIPS) {
      for (const [bone, keys] of Object.entries(clip.tracks)) {
        const first = keys![0]!;
        const last = keys![keys!.length - 1]!;
        // Einmalige Bewegungen enden in der Grundhaltung, Schritt-Zyklen (laufen, gehen) dort, wo sie begonnen haben.
        const cycle = JSON.stringify({ ...last, at: 0 }) === JSON.stringify({ ...first, at: 0 });
        if (Number.isFinite(clip.loops) && clip.loops === 1) expect(neutral(last), `${clip.id}/${bone}`).toBe(true);
        else expect(cycle || neutral(last), `${clip.id}/${bone}`).toBe(true);
      }
    }
  });

  it('Ereignisse, Gesichter, Effekte und Gegenstände liegen im Durchlauf und kommen aus festen Listen', () => {
    for (const clip of FIGURE_CLIPS) {
      for (const event of clip.events ?? []) expect(event.at >= 0 && event.at <= 1, clip.id).toBe(true);
      for (const face of clip.face ?? []) {
        expect(FIGURE_FACES).toContain(face.face);
        expect(0 <= face.from && face.from < face.to && face.to <= 1, clip.id).toBe(true);
      }
      for (const fx of clip.fx ?? []) {
        expect(Object.keys(FIGURE_FX)).toContain(fx.fx);
        expect(fx.at + (fx.len ?? 0.3), clip.id).toBeLessThanOrEqual(1.0001);
      }
      if (clip.hold) expect(Object.keys(FIGURE_ITEMS)).toContain(clip.hold.item);
      if (clip.pet) expect(FIGURE_CLIPS.map((c) => c.id), clip.id).toContain(clip.pet);
    }
  });

  it('Katalog: rund 100 Bewegungen, jede abrufbar, Stufe 1 vollständig gebaut', () => {
    const ids = FIGURE_CATALOG.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(95);
    for (const entry of FIGURE_CATALOG) {
      expect(figureClipFor(entry.id), entry.id).toBeTruthy();
      expect(figureClipFor(entry.id, 'pet'), entry.id).toBeTruthy();
      if (entry.tier === 1) expect(FIGURE_CLIPS.map((clip) => clip.id), entry.id).toContain(entry.id);
    }
    expect(FIGURE_CATALOG.filter((entry) => entry.tier === 1)).toHaveLength(25);
    for (const clip of FIGURE_CLIPS) expect(ids, clip.id).toContain(clip.id);
    expect(figureClipFor('zauber_wirken')!.id).toBe('zeigen');
    expect(figureClipFor('karte_spielen', 'pet')!.id).toBe('nicken');
    expect(figureClipFor('gibtsnicht')).toBeUndefined();
  });

  it('Katalog: Takt nur bei Tanz oder Musik, Partner nur bei bekannten Ids', () => {
    const ids = FIGURE_CATALOG.map((entry) => entry.id);
    for (const entry of FIGURE_CATALOG) {
      if (entry.takt !== undefined) {
        expect(['tanz', 'musik'], entry.id).toContain(entry.art);
        expect(Number.isInteger(entry.takt) && entry.takt > 0, entry.id).toBe(true);
      }
    }
    expect(FIGURE_CATALOG.filter((entry) => entry.partner).map((entry) => entry.id).sort()).toEqual(['high_five', 'verbeugen']);
    for (const id of ['tanzen_1', 'tanzen_2', 'tanzen_3', 'tanzen_4', 'trommeln', 'laute_spielen', 'klatschen']) {
      expect(ids).toContain(id);
      expect(FIGURE_CATALOG.find((entry) => entry.id === id)!.takt, id).toBeGreaterThan(0);
    }
  });
});

describe('Tierbegleiter als Text für den Briefkasten', () => {
  const pet = (over: Partial<typeof DEFAULT_FIGURE.pet>) => ({ ...DEFAULT_FIGURE, pet: { ...DEFAULT_FIGURE.pet, ...over } });

  it('schreibt nur Art und Besonderheiten des Tieres, nichts vom Kind', () => {
    expect(petFigureText(DEFAULT_FIGURE)).toBe('tier:fuchs');
    const text = petFigureText(pet({ fur: 3, pattern: 'punkte', hat: { form: 'krone', color: 2 }, glasses: { form: 'rund', color: 5 }, neck: { form: 'fliege', color: 1 } }));
    expect(text).toBe('tier:fuchs;fell:3;muster:punkte;hut:krone-2;brille:rund-5;hals:fliege-1');
    expect(text).not.toMatch(/haut|haare|augen|mund|oben|unten|schuhe/);
  });

  it('bleibt in der erlaubten Form und kurz, ohne Begleiter gibt es nichts', () => {
    expect(petFigureText(pet({ kind: 'keins' }))).toBeNull();
    for (const kind of ['fuchs', 'drache']) {
      const text = petFigureText(pet({ kind, fur: 9, pattern: 'bauch', hat: { form: 'narrenkappe', color: 16 }, glasses: { form: 'augenklappe', color: 16 }, neck: { form: 'halskrause', color: 16 } }))!;
      expect(text.length).toBeLessThanOrEqual(160);
      expect(text).toMatch(/^[a-z0-9;:-]+$/);
    }
  });
});

describe('Passtier als Text (#1771)', () => {
  it('rundet ein Tier ohne Verlust ab und lehnt Fremdes ab', async () => {
    const { petCodeOf, parsePetCode, figureForPetCode, DEFAULT_FIGURE } = await import('../src');
    const fox = { ...DEFAULT_FIGURE, pet: { ...DEFAULT_FIGURE.pet, kind: 'fuchs', fur: 3, pattern: 'punkte' as const } };
    expect(petCodeOf(fox)).toBe('fuchs.3.punkte');
    expect(figureForPetCode('fuchs.3.punkte')!.pet).toMatchObject({ kind: 'fuchs', fur: 3, pattern: 'punkte' });
    expect(petCodeOf({ ...fox, pet: { ...fox.pet, kind: 'keins' } })).toBeNull();
    for (const bad of ['keins.1.keins', 'drache9.1.keins', 'fuchs.10.keins', 'fuchs.1.x', 'fuchs.1', 'a.b.c.d', 5, undefined, 'x'.repeat(60)]) expect(parsePetCode(bad)).toBeNull();
  });
});
