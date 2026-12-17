import { describe, expect, it } from 'vitest';
import {
  BLOCK_PATTERNS,
  DEFAULT_FIGURE,
  FACE_SIZE,
  FIGURE_BAUPLAENE,
  FIGURE_BROWS,
  FIGURE_BUILDS,
  FIGURE_CLIPS,
  FIGURE_EYES,
  FIGURE_FACES,
  FIGURE_HEADS,
  FIGURE_ITEMS,
  FIGURE_MOUTHS,
  FIGURE_PART_SLOTS,
  FIGURE_PATTERNS,
  FIGURE_PETS,
  figureBlocks,
  figureClip,
  figureFacePixels,
  petFacePixels,
  sampleFigureClip,
  mixFigurePoses,
  blendFigurePoses,
  FIGURE_LAYER_BONES,
  withFigureValue,
  type FigureBlockModel,
  type FigureSpec,
} from '../src';

const HEX = /^#[0-9a-f]{6}$/;

function checkModel(model: FigureBlockModel) {
  const bones = new Set(model.rig.map((bone) => bone.name));
  const ids = new Set<string>();
  for (const bone of model.rig) if (bone.parent) expect(bones.has(bone.parent), `${bone.name} hängt an ${bone.parent}`).toBe(true);
  for (const block of model.blocks) {
    expect(bones.has(block.bone), `${block.id} hängt an ${block.bone}`).toBe(true);
    expect(ids.has(block.id), `${block.id} doppelt`).toBe(false);
    ids.add(block.id);
    for (const n of [...block.size, ...block.at, ...(block.rot ?? [])]) expect(Number.isFinite(n), `${block.id}: ${n}`).toBe(true);
    for (const n of block.size) expect(n, `${block.id} hat eine leere Seite`).toBeGreaterThan(0);
    expect(block.paint.color, block.id).toMatch(HEX);
    if (block.paint.accent) expect(block.paint.accent, block.id).toMatch(HEX);
    if (block.paint.pattern) expect(BLOCK_PATTERNS).toContain(block.paint.pattern);
  }
  for (const anchor of Object.values(model.anchors)) expect(bones.has(anchor.bone)).toBe(true);
  expect(model.height).toBeGreaterThan(10);
  expect(model.unitsPerPixel).toBeGreaterThan(0.05);
  expect(model.unitsPerPixel).toBeLessThan(0.3);
  // Nichts steckt im Boden.
  for (const block of model.blocks) if (!block.shows) expect(block.at[1] + block.size[1] / 2, block.id).toBeGreaterThan(0);
}

const ids = (model: FigureBlockModel | null) => new Set(model?.blocks.map((block) => block.id) ?? []);

describe('Baupläne der Klötzchen-Figur (#1587)', () => {
  it('baut Vorgabe, Kind und Tier mit gültigen Klötzchen', () => {
    const person = figureBlocks(DEFAULT_FIGURE, 'person');
    checkModel(person);
    expect(person.plan).toBe('mensch');
    expect(person.blocks.filter((block) => block.paint.face === 'person')).toHaveLength(1);
    const pet = figureBlocks(DEFAULT_FIGURE, 'pet')!;
    checkModel(pet);
    expect(pet.blocks.filter((block) => block.paint.face === 'pet')).toHaveLength(1);
  });

  it('hat für jede Form jedes Platzes eigene Klötzchen', () => {
    const base = withFigureValue(DEFAULT_FIGURE, 'tier', 'baer', null);
    for (const slot of FIGURE_PART_SLOTS) {
      const who = slot.key.startsWith('t') ? 'pet' : 'person';
      const looks = new Set<string>();
      for (const form of slot.forms) {
        const model = figureBlocks(withFigureValue(base, slot.key, form, null), who as 'person');
        checkModel(model);
        looks.add(JSON.stringify(model.blocks));
      }
      expect(looks.size, `${slot.key}: zwei Formen sehen in 3D gleich aus`).toBe(slot.forms.length);
    }
  });

  it('unterscheidet Haare, Statur, Ohren und Tierarten', () => {
    const shapes = new Set<string>();
    for (const form of FIGURE_PART_SLOTS.find((slot) => slot.key === 'haare')!.forms) shapes.add(JSON.stringify(figureBlocks(withFigureValue(DEFAULT_FIGURE, 'haare', form, null), 'person').blocks.filter((block) => block.id.startsWith('haare'))));
    expect(shapes.size).toBe(FIGURE_PART_SLOTS.find((slot) => slot.key === 'haare')!.forms.length);
    const heights = FIGURE_BUILDS.map((build) => figureBlocks(withFigureValue(DEFAULT_FIGURE, 'statur', build, null), 'person').height);
    expect(new Set(heights).size).toBe(3);
    expect(ids(figureBlocks(withFigureValue(DEFAULT_FIGURE, 'ohren', 'spitz', null), 'person'))).toContain('ohrL');
    // Jedes Passtier ist ein eigenes Modell (Form oder Farbe unterscheiden sich).
    const pets = FIGURE_PETS.filter((kind) => kind !== 'keins').map((kind) => JSON.stringify(figureBlocks(withFigureValue(DEFAULT_FIGURE, 'tier', kind, null), 'pet')!.blocks.map((block) => [block.id, block.size, block.paint.color])));
    expect(new Set(pets).size).toBe(pets.length);
    expect(figureBlocks(withFigureValue(DEFAULT_FIGURE, 'tier', 'keins', null), 'pet')).toBeNull();
    for (const pattern of FIGURE_PATTERNS) checkModel(figureBlocks(withFigureValue(DEFAULT_FIGURE, 'muster', pattern, null), 'pet')!);
  });

  it('baut Fabelköpfe und den Aufziehschlüssel der Bots', () => {
    for (const head of FIGURE_HEADS) {
      const model = figureBlocks(DEFAULT_FIGURE, 'person', { head });
      checkModel(model);
      const hasHair = [...ids(model)].some((id) => id.startsWith('haare'));
      expect(hasHair, head).toBe(head === 'mensch');
    }
    const bot = figureBlocks(DEFAULT_FIGURE, 'person', { bot: true });
    expect(bot.blocks.some((block) => block.bone === 'schluessel')).toBe(true);
  });

  it('hält für jeden Gegenstand und Effekt ein verstecktes Klötzchen bereit', () => {
    const model = figureBlocks(DEFAULT_FIGURE, 'person');
    for (const item of Object.keys(FIGURE_ITEMS)) expect(model.blocks.some((block) => block.shows && 'hold' in block.shows && block.shows.hold === item), item).toBe(true);
    for (const clip of FIGURE_CLIPS) for (const fx of clip.fx ?? []) expect(model.blocks.some((block) => block.shows && 'fx' in block.shows && block.shows.fx === fx.fx), fx.fx).toBe(true);
  });

  it('nennt alle Grundformen mit eindeutigen Gelenken', () => {
    for (const [name, plan] of Object.entries(FIGURE_BAUPLAENE)) expect(new Set(plan.bones).size, name).toBe(plan.bones.length);
    expect(figureBlocks(DEFAULT_FIGURE, 'person').rig.map((bone) => bone.name).sort()).toEqual([...FIGURE_BAUPLAENE.mensch.bones].sort());
    expect(figureBlocks(DEFAULT_FIGURE, 'pet')!.rig.map((bone) => bone.name).sort()).toEqual([...FIGURE_BAUPLAENE.vierbeiner.bones].sort());
  });

  it('hält zufällige Figuren gültig', () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 60; i++) {
      const spec: FigureSpec = { ...DEFAULT_FIGURE, eyes: FIGURE_EYES[i % FIGURE_EYES.length]!, mouth: FIGURE_MOUTHS[i % FIGURE_MOUTHS.length]! };
      const shuffled = FIGURE_PART_SLOTS.reduce((acc, slot) => withFigureValue(acc, slot.key, slot.forms[Math.floor(random() * slot.forms.length)]!, Math.floor(random() * slot.colors)), spec);
      checkModel(figureBlocks(shuffled, 'person'));
      const pet = figureBlocks(shuffled, 'pet');
      if (pet) checkModel(pet);
    }
  });
});

describe('Gesicht als Pixelbild (#1587)', () => {
  it('malt jede Augen-, Brauen- und Mundform anders', () => {
    const pictures = (slot: string, forms: readonly string[]) => new Set(forms.map((form) => figureFacePixels(withFigureValue(DEFAULT_FIGURE, slot, form, null)).data.join(','))).size;
    expect(pictures('augen', FIGURE_EYES)).toBe(FIGURE_EYES.length);
    expect(pictures('mund', FIGURE_MOUTHS)).toBe(FIGURE_MOUTHS.length);
    expect(pictures('brauen', FIGURE_BROWS)).toBe(FIGURE_BROWS.length);
    const face = figureFacePixels(DEFAULT_FIGURE);
    expect(face.size).toBe(FACE_SIZE);
    expect(face.data.length).toBe(FACE_SIZE * FACE_SIZE * 4);
    for (let i = 3; i < face.data.length; i += 4) expect(face.data[i]).toBe(255);
  });

  it('zeigt die Clip-Gesichter und das Tiergesicht', () => {
    const normal = figureFacePixels(DEFAULT_FIGURE).data.join(',');
    for (const face of FIGURE_FACES) expect(figureFacePixels(DEFAULT_FIGURE, { face }).data.join(','), face).not.toBe(normal);
    expect(petFacePixels('#e8823a').data.join(',')).not.toBe(petFacePixels('#e8823a', { face: 'zu' }).data.join(','));
  });
});

describe('Clips abtasten (#1587)', () => {
  it('trifft die Schlüsselbilder und läuft weich dazwischen', () => {
    const clip = figureClip('winken')!;
    const start = sampleFigureClip(clip, 0);
    expect(start.phase).toBe(0);
    for (const [bone, keys] of Object.entries(clip.tracks)) {
      const key = keys![0]!;
      if (key.at === 0) expect(start.bones[bone as keyof typeof start.bones]!.rot).toBeCloseTo(key.rot ?? 0);
    }
    const end = sampleFigureClip(clip, clip.ms * clip.loops + 10);
    expect(end.done).toBe(true);
    expect(end.phase).toBe(1);
  });

  it('wiederholt Schleifen und meldet Gesicht, Effekt und Gegenstand im Fenster', () => {
    const stand = figureClip('stehen')!;
    expect(sampleFigureClip(stand, stand.ms * 5.5).done).toBe(false);
    expect(sampleFigureClip(stand, stand.ms * 5.5).phase).toBeCloseTo(0.5);
    for (const clip of FIGURE_CLIPS) {
      for (const face of clip.face ?? []) expect(sampleFigureClip(clip, ((face.from + face.to) / 2) * clip.ms).face, clip.id).toBe(face.face);
      for (const fx of clip.fx ?? []) expect(sampleFigureClip(clip, (fx.at + 0.01) * clip.ms).fx, clip.id).toContain(fx.fx);
      if (clip.hold) expect(sampleFigureClip(clip, ((clip.hold.from + clip.hold.to) / 2) * clip.ms).hold, clip.id).toBe(clip.hold.item);
    }
  });
});

describe('Bewegungsformat v2 und Mischer (#1587)', () => {
  it('schwingt beim Gehen in 3D nach vorn, in 2D wie bisher zur Seite', () => {
    const walk = figureClip('gehen')!;
    const flat = sampleFigureClip(walk, 0);
    const deep = sampleFigureClip(walk, 0, { depth: true });
    expect(flat.bones.legL!.rot).not.toBe(0);
    expect(flat.bones.legL!.rx).toBe(0);
    expect(deep.bones.legL!.rot).toBe(0);
    // Linkes Bein und linker Arm schwingen gegengleich, die Beine gegeneinander.
    expect(Math.sign(deep.bones.legL!.rx)).toBe(-Math.sign(deep.bones.armL!.rx));
    expect(Math.sign(deep.bones.legL!.rx)).toBe(-Math.sign(deep.bones.legR!.rx));
    // Knie beugen sich nur nach hinten.
    for (let t = 0; t <= walk.ms; t += walk.ms / 8) {
      const pose = sampleFigureClip(walk, t, { depth: true });
      expect(pose.bones.shinL!.rx).toBeLessThanOrEqual(0.001);
      expect(pose.bones.shinR!.rx).toBeLessThanOrEqual(0.001);
    }
    // Der Körper hüpft weiter wie in 2D.
    expect(sampleFigureClip(walk, walk.ms / 4, { depth: true }).bones.body!.y).toBeLessThan(0);
  });

  it('mischt oben winken über unten gehen und blendet über', () => {
    const walk = sampleFigureClip(figureClip('gehen')!, 250, { depth: true });
    const waveClip = figureClip('winken')!;
    const wave = sampleFigureClip(waveClip, waveClip.ms * 0.4, { depth: true });
    const mixed = mixFigurePoses(walk, wave, 'oben');
    expect(mixed.bones.legL).toEqual(walk.bones.legL);
    expect(mixed.bones.armR!.rot).toBeCloseTo(wave.bones.armR?.rot ?? 0);
    expect(FIGURE_LAYER_BONES.oben).not.toContain('legL');
    const half = mixFigurePoses(walk, wave, 'oben', 0.5);
    expect(half.bones.armR!.rot).toBeCloseTo(((walk.bones.armR?.rot ?? 0) + (wave.bones.armR?.rot ?? 0)) / 2);
    const start = blendFigurePoses(walk, wave, 0);
    const end = blendFigurePoses(walk, wave, 1);
    expect(start.bones.legL!.rx).toBeCloseTo(walk.bones.legL!.rx);
    expect(end.bones.legL?.rx ?? 0).toBeCloseTo(wave.bones.legL?.rx ?? 0);
  });
});
