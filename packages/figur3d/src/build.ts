import {
  PET_FUR,
  PET_OFFSET_X,
  figureBlocks,
  figureClipFor,
  figureFacePixels,
  figureFacePixelsFine,
  petFacePixels,
  petFacePixelsFine,
  sampleFigureClip,
  blendFigurePoses,
  mixFigurePoses,
  type FigurePose,
  type BlockPaint,
  type FacePixels,
  type FigureBlock,
  type FigureBlockModel,
  type FigureFace,
  type FigureHead,
  type FigureSpec,
} from '@brett-und-blatt/engine';
import { BackSide, Bone, Box3, BoxGeometry, BufferAttribute, Color, DataTexture, Euler, Group, Matrix4, Mesh, MeshBasicMaterial, MeshToonMaterial, NearestFilter, Object3D, Quaternion, RedFormat, RGBAFormat, Skeleton, SkinnedMesh, SRGBColorSpace, Vector3, type BufferGeometry, type Material, type Texture } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildDrawnFigure } from './stil/figur';
import { buildKenneyFigure } from './kenney';
import { figureStyle, isDrawnStyle, type Figure3dQuality, type FigureStyle } from './light';
import { PATTERN_SIZE, patternPixels } from './patterns';

/*
 * Zeichnet die Baupläne der Engine (`figureBlocks`) mit three.js (#1587, Phase 3): je Gelenk eine Gruppe am Drehpunkt,
 * je Klötzchen ein Würfel (hart) bzw. ein abgerundeter Würfel (rund) mit Toon-Licht und holzbraunem Umriss
 * (Stilbibel: nie Schwarz). Clips der 2D-Figur laufen unverändert: Drehung in der Bildebene um z, Versatz in
 * Bildpunkten mal `unitsPerPixel`. Effekte und Gegenstände sind versteckte Klötzchen, die der Clip einblendet.
 *
 * „Klötzchen 2.0“ (Stil `kloetzchen2`) nutzt denselben Bauplan mit `fine`: Tuschekontur als ein Haut-Netz, immer
 * zusammengefasst (#2111), hellere Lichtstufen, Gesicht mit 32 × 32 Bildpunkten und in der Stufe „schön“ nur leicht
 * gefaste Kanten statt runder.
 */

const OUTLINE = '#3f2a18';
/** Tuschekontur im Sticker-Stil, dieselbe Farbe wie auf den Block-Texturen. */
const TUSCHE = '#2b2233';
/** Erster Index der Vorderseite (+z) eines `BoxGeometry`: die fünfte der sechs Seiten zu je sechs Indizes. */
const FRONT_START = 24;
const DEG = Math.PI / 180;

/** Mischen beim Abspielen: eine obere Schicht (oben winken, unten laufen) und Überblenden vom vorigen Clip. */
export interface Figure3dMix {
  over?: { clip: string; ms: number; weight?: number };
  from?: { clip: string; ms: number; t: number };
}

export interface Figure3dOptions {
  who?: 'both' | 'person' | 'pet';
  quality?: Figure3dQuality;
  head?: FigureHead;
  bot?: boolean;
  /** Umriss zeichnen (Vorgabe ja). */
  outline?: boolean;
  /**
   * Sticker-Stil: Umriss in Tusche. Zusammen mit `merge` ist die ganze Kontur ein einziges Haut-Netz je Teil, kostet also nur
   * einen Zeichenaufruf mehr. Vorgabe aus.
   */
  tusche?: boolean;
  /**
   * Darstellung (#1851): `kenney` zeichnet statt des Kindes eine der 16 Kenney-Figuren (aus dem Figurtext bestimmt, ohne
   * Tier); Vorgabe ist der Stil des Geräts (`figureStyle()`, in der Web-App aus Adresse und Speicher, sonst Klötzchen).
   * Das Tier allein (`who: 'pet'`) bleibt immer die Klötzchen-Fassung.
   */
  style?: FigureStyle;
  /**
   * Feste Klötzchen zusammenfassen (#2111, weniger Zeichenaufrufe in VR-Welten). Wirkt nur ohne Umriss: alle einfarbigen,
   * festen Klötzchen eines Teils werden ein einziges Haut-Netz (Vertexfarben, jedes Klötzchen hängt zu 100 % an seinem Gelenk);
   * Gesicht, Muster, Glühendes, Durchsichtiges, Effekte und Gegenstände bleiben einzeln. Vorgabe aus.
   */
  merge?: boolean;
  /** Gezeichnete Stile: weniger Ecken je Teil, für Figuren am Rand auf schwachen Geräten. Vorgabe aus. */
  grob?: boolean;
}

interface Part3d {
  who: 'person' | 'pet';
  model: FigureBlockModel;
  group: Group;
  bones: Map<string, Object3D>;
  base: Map<string, Vector3>;
  shows: { mesh: Mesh; block: FigureBlock; home: Vector3 }[];
  face: { material: MeshToonMaterial; textures: Map<FigureFace | 'normal', Texture>; current: FigureFace | 'normal'; make: (face: FigureFace | null) => FacePixels } | null;
}

export interface Figure3d {
  /** Nur gezeichnete Menschen: Ausdruck und Mundöffnung; gilt bis zum nächsten `pose`. */
  face?: (mood: import('./stil/gesicht').Mood, speak?: import('./stil/gesicht').Speak) => void;
  root: Group;
  person: Part3d | null;
  pet: Part3d | null;
  /** Nur bei den gezeichneten Stilen (ohne `person`): Gelenke der Figur, Längen in Figur-Einheiten. */
  joints?: { nodes: ReadonlyMap<string, Object3D>; foreArm: number; hip: number };
  /** Maße der ganzen Figur in Grundhaltung (für Kamera und Bühne). */
  bounds: Box3;
  /** Nur bei Figuren, deren Netze erst nachgeladen werden (Kenney-Stil): erfüllt, sobald sie unter `root` hängen. */
  ready?: Promise<void>;
  /** Stellt alle Gelenke auf den Clip nach `ms` Millisekunden; meldet, ob ein einmaliger Clip fertig ist. */
  pose(clipId: string, ms: number, mix?: Figure3dMix): boolean;
  dispose(): void;
}

/** Pixelbild als Textur (umgedreht: Zeile 0 der Textur ist unten). */
function pixelTexture(data: Uint8ClampedArray, size: number): DataTexture {
  const flipped = new Uint8Array(data.length);
  const row = size * 4;
  for (let y = 0; y < size; y++) flipped.set(data.subarray((size - 1 - y) * row, (size - y) * row), y * row);
  const texture = new DataTexture(flipped, size, size, RGBAFormat);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Drei Lichtstufen für den Toon-Stil. */
function toonGradient(steps: readonly number[] = [110, 190, 255]): DataTexture {
  const texture = new DataTexture(new Uint8Array(steps), steps.length, 1, RedFormat);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

class Resources {
  readonly geometries: BufferGeometry[] = [];
  readonly materials = new Map<string, Material>();
  readonly textures: Texture[] = [];
  readonly gradient: DataTexture;
  readonly outline: MeshBasicMaterial;

  constructor(
    ink: string = OUTLINE,
    readonly fine = false,
  ) {
    this.gradient = toonGradient(fine ? [150, 215, 255] : undefined);
    this.outline = new MeshBasicMaterial({ color: ink, side: BackSide });
  }

  material(paint: BlockPaint): Material {
    const key = JSON.stringify(paint);
    let material = this.materials.get(key);
    if (!material) {
      const textured = !!paint.pattern;
      const map = textured ? this.texture(patternPixels(paint), PATTERN_SIZE) : null;
      const see = paint.alpha !== undefined || paint.pattern === 'maske' || paint.pattern === 'rahmenRund';
      material = new MeshToonMaterial({
        color: textured ? '#ffffff' : paint.color,
        map,
        gradientMap: this.gradient,
        transparent: see,
        opacity: !textured && paint.alpha !== undefined ? paint.alpha : 1,
        alphaTest: paint.pattern === 'maske' || paint.pattern === 'rahmenRund' ? 0.02 : 0,
        depthWrite: !see,
        emissive: paint.glow ? new Color(paint.color).multiplyScalar(0.45) : new Color(0),
      });
      this.materials.set(key, material);
    }
    return material;
  }

  /** Ein gemeinsames Toon-Material für das Haut-Netz; die Farbe steckt in den Vertexfarben. */
  skinMaterial(): Material {
    let material = this.materials.get('haut');
    if (!material) {
      material = new MeshToonMaterial({ color: '#ffffff', vertexColors: true, gradientMap: this.gradient });
      this.materials.set('haut', material);
    }
    return material;
  }

  texture(data: Uint8ClampedArray, size: number): DataTexture {
    const texture = pixelTexture(data, size);
    this.textures.push(texture);
    return texture;
  }

  /** `sharp`: immer der harte Würfel (Gesichtsklotz von Klötzchen 2.0, damit nur die Vorderseite ein eigenes Netz ist). */
  geometry(size: readonly [number, number, number], quality: Figure3dQuality, sharp = false): BufferGeometry {
    const [w, h, d] = size;
    const round = !sharp && quality === 'schoen' && Math.min(w, h, d) >= 0.6;
    const geometry = round ? new RoundedBoxGeometry(w, h, d, this.fine ? 1 : 2, Math.min(w, h, d) * (this.fine ? 0.1 : 0.22)) : new BoxGeometry(w, h, d);
    this.geometries.push(geometry);
    return geometry;
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials.values()) material.dispose();
    for (const texture of this.textures) texture.dispose();
    this.gradient.dispose();
    this.outline.dispose();
  }
}

/**
 * Fasst Klötzchen zu einem Netz zusammen. Der abgerundete Würfel (Stufe „schön“) hat keinen Index, der harte Würfel (kleine
 * Klötzchen wie Brille, Muster, Zubehör) schon; `mergeGeometries` gibt bei dieser Mischung `null` zurück, und die Figur stünde
 * ohne die betroffenen Teile da. Deshalb wird bei einer Mischung alles ohne Index zusammengefasst.
 */
function mergeBlocks(geos: BufferGeometry[]): BufferGeometry | null {
  if (geos.length === 1) return geos[0]!;
  const mixed = geos.some((geo) => geo.index) && geos.some((geo) => !geo.index);
  return mergeGeometries(mixed ? geos.map((geo) => (geo.index ? geo.toNonIndexed() : geo)) : geos, false);
}

/** Hängt jeden Eckpunkt zu 100 % an ein Gelenk (Haut-Netz). */
function bindToBone(geometry: BufferGeometry, bone: number): void {
  const count = geometry.attributes.position!.count;
  const indices = new Uint16Array(count * 4);
  const weights = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    indices[i * 4] = bone;
    weights[i * 4] = 1;
  }
  geometry.setAttribute('skinIndex', new BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(weights, 4));
}

function buildPart(model: FigureBlockModel, who: 'person' | 'pet', spec: FigureSpec, res: Resources, quality: Figure3dQuality, outline: boolean, head?: FigureHead, merge = false, netz = false): Part3d {
  const group = new Group();
  group.name = who;
  const bones = new Map<string, Object3D>();
  // Umriss je Klötzchen (eigene Netze) oder, bei `netz`, als ein gemeinsames Haut-Netz.
  const perBlock = outline && !(merge && netz);
  const skinned = merge && !perBlock;
  const hullGeos: BufferGeometry[] = [];
  const base = new Map<string, Vector3>();
  const pivots = new Map(model.rig.map((bone) => [bone.name, bone.pivot]));
  for (const bone of model.rig) {
    const node: Object3D = skinned ? new Bone() : new Group();
    node.name = bone.name;
    const parent = bone.parent ? pivots.get(bone.parent)! : [0, 0, 0];
    node.position.set(bone.pivot[0] - parent[0], bone.pivot[1] - parent[1], bone.pivot[2] - parent[2]);
    base.set(bone.name, node.position.clone());
    bones.set(bone.name, node);
  }
  for (const bone of model.rig) (bone.parent ? bones.get(bone.parent)! : group).add(bones.get(bone.name)!);

  const shows: Part3d['shows'] = [];
  let face: Part3d['face'] = null;
  const thickness = res.fine ? 0.28 : quality === 'schoen' ? 0.32 : 0.38;
  // Zusammenfassen (#2111): feste, einfarbige Klötzchen je Gelenk und Farbe in einem Netz sammeln.
  const lumps = new Map<string, { bone: string; material: Material; geos: BufferGeometry[]; id: string }>();
  const toMatrix = new Matrix4();
  const toQuat = new Quaternion();
  const toEuler = new Euler();
  // Haut-Netz: einfarbige feste Klötzchen, Vertexfarbe statt Material, absolute Lage (Drehpunkte sind die Bindepose).
  const rigNames = model.rig.map((bone) => bone.name);
  const skinGeos: BufferGeometry[] = [];
  const paintColor = new Color();
  for (const block of model.blocks) {
    const geometry = res.geometry(block.size, quality, res.fine && !!block.paint.face);
    if (netz && skinned && !block.shows && block.paint.alpha === undefined) {
      toEuler.set((block.rot?.[0] ?? 0) * DEG, (block.rot?.[1] ?? 0) * DEG, (block.rot?.[2] ?? 0) * DEG);
      const grow = new Vector3(...(block.size.map((s) => (s + thickness * 2) / s) as [number, number, number]));
      const hull = geometry.clone().applyMatrix4(toMatrix.compose(new Vector3(block.at[0], block.at[1], block.at[2]), toQuat.setFromEuler(toEuler), grow));
      res.geometries.push(hull);
      bindToBone(hull, rigNames.indexOf(block.bone));
      hullGeos.push(hull);
    }
    // Gesicht im Haut-Netz: Die fünf schlichten Seiten des Würfels wandern mit ins Haut-Netz, nur die Vorderseite bleibt ein
    // eigenes Netz. So kostet ein Kopf einen Zeichenaufruf statt sechs.
    const splitFace = skinned && !block.shows && !!block.paint.face && geometry.type === 'BoxGeometry';
    if (skinned && !block.shows && (splitFace || (!block.paint.face && !block.paint.pattern && block.paint.alpha === undefined && !block.paint.glow))) {
      toEuler.set((block.rot?.[0] ?? 0) * DEG, (block.rot?.[1] ?? 0) * DEG, (block.rot?.[2] ?? 0) * DEG);
      toMatrix.compose(new Vector3(block.at[0], block.at[1], block.at[2]), toQuat.setFromEuler(toEuler), new Vector3(1, 1, 1));
      const baked = geometry.clone().applyMatrix4(toMatrix);
      res.geometries.push(baked);
      const count = baked.attributes.position!.count;
      paintColor.set(block.paint.color);
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) colors.set([paintColor.r, paintColor.g, paintColor.b], i * 3);
      baked.setAttribute('color', new BufferAttribute(colors, 3));
      bindToBone(baked, rigNames.indexOf(block.bone));
      skinGeos.push(baked);
      if (!splitFace) continue;
      const sides = Array.from(baked.index!.array);
      baked.setIndex(sides.filter((_, i) => i < FRONT_START || i >= FRONT_START + 6));
      baked.clearGroups();
    }
    if (merge && !perBlock && !block.shows && !block.paint.face) {
      const pivot = pivots.get(block.bone)!;
      toEuler.set((block.rot?.[0] ?? 0) * DEG, (block.rot?.[1] ?? 0) * DEG, (block.rot?.[2] ?? 0) * DEG);
      toMatrix.compose(new Vector3(block.at[0] - pivot[0], block.at[1] - pivot[1], block.at[2] - pivot[2]), toQuat.setFromEuler(toEuler), new Vector3(1, 1, 1));
      const baked = geometry.clone().applyMatrix4(toMatrix);
      res.geometries.push(baked);
      const key = `${block.bone}|${JSON.stringify(block.paint)}`;
      const lump = lumps.get(key) ?? { bone: block.bone, material: res.material(block.paint), geos: [], id: block.id };
      lump.geos.push(baked);
      lumps.set(key, lump);
      continue;
    }
    let material: Material | Material[] = res.material(block.paint);
    if (block.paint.face) {
      const make =
        block.paint.face === 'person'
          ? (clipFace: FigureFace | null) => (res.fine ? figureFacePixelsFine : figureFacePixels)(spec, { face: clipFace, ...(head && head !== 'mensch' ? { background: PET_FUR[head] } : {}) })
          : (clipFace: FigureFace | null) => (res.fine ? petFacePixelsFine : petFacePixels)(block.paint.color, { face: clipFace, ...(block.paint.mask ? { mask: block.paint.mask, patch: block.paint.accent ?? '#2b2622' } : {}) });
      const normal = make(null);
      const faceMaterial = new MeshToonMaterial({ map: res.texture(normal.data, normal.size), gradientMap: res.gradient });
      res.materials.set(`gesicht.${who}`, faceMaterial);
      face = { material: faceMaterial, textures: new Map([['normal', faceMaterial.map!]]), current: 'normal', make };
      const plain = res.material({ color: block.paint.color });
      // Reihenfolge der Würfelseiten: +x, −x, +y, −y, +z (vorn), −z.
      material = splitFace ? faceMaterial : [plain, plain, plain, plain, faceMaterial, plain];
    }
    let shown = geometry;
    if (splitFace) {
      shown = geometry.clone();
      shown.setIndex(Array.from(geometry.index!.array).slice(FRONT_START, FRONT_START + 6));
      shown.clearGroups();
      res.geometries.push(shown);
    }
    const mesh = new Mesh(shown, material);
    mesh.name = block.id;
    const pivot = pivots.get(block.bone)!;
    mesh.position.set(block.at[0] - pivot[0], block.at[1] - pivot[1], block.at[2] - pivot[2]);
    if (block.rot) mesh.rotation.set(block.rot[0] * DEG, block.rot[1] * DEG, block.rot[2] * DEG);
    if (outline && !(netz && skinned) && block.paint.alpha === undefined && !block.shows) {
      const hull = new Mesh(geometry, res.outline);
      hull.scale.set((block.size[0] + thickness * 2) / block.size[0], (block.size[1] + thickness * 2) / block.size[1], (block.size[2] + thickness * 2) / block.size[2]);
      hull.name = `${block.id}.umriss`;
      mesh.add(hull);
    }
    if (block.shows) {
      mesh.visible = false;
      shows.push({ mesh, block, home: mesh.position.clone() });
    }
    bones.get(block.bone)!.add(mesh);
  }
  if (skinGeos.length > 0 || hullGeos.length > 0) {
    const boneList = model.rig.map((bone) => bones.get(bone.name) as Bone);
    const inverses = model.rig.map((bone) => new Matrix4().makeTranslation(-bone.pivot[0], -bone.pivot[1], -bone.pivot[2]));
    const skeleton = new Skeleton(boneList, inverses);
    const addSkin = (geos: BufferGeometry[], material: Material, name: string) => {
      const geo = geos.length > 0 ? mergeBlocks(geos) : null;
      if (!geo) return;
      if (geos.length > 1) res.geometries.push(geo);
      const mesh = new SkinnedMesh(geo, material);
      mesh.name = name;
      mesh.frustumCulled = false;
      group.add(mesh);
      mesh.bind(skeleton, new Matrix4());
    };
    if (skinGeos.length > 0) addSkin(skinGeos, res.skinMaterial(), `${who}.haut`);
    addSkin(hullGeos, res.outline, `${who}.umriss`);
  }
  for (const lump of lumps.values()) {
    const geo = mergeBlocks(lump.geos);
    if (!geo) continue;
    if (lump.geos.length > 1) res.geometries.push(geo);
    const mesh = new Mesh(geo, lump.material);
    mesh.name = lump.id;
    bones.get(lump.bone)!.add(mesh);
  }
  return { who, model, group, bones, base, shows, face };
}

/** Pose eines Teils aus Clip, Überblenden und oberer Schicht (Mischer). */
function partPose(who: 'person' | 'pet', clipId: string, ms: number, mix: Figure3dMix): FigurePose {
  const sample = (id: string, t: number) => sampleFigureClip(figureClipFor(id, who) ?? figureClipFor('stehen', who)!, t, { depth: true });
  let pose = sample(clipId, ms);
  if (mix.from && mix.from.t < 1) pose = blendFigurePoses(sample(mix.from.clip, mix.from.ms), pose, mix.from.t);
  if (mix.over) {
    const over = figureClipFor(mix.over.clip, who);
    const overPose = over ? sampleFigureClip(over, mix.over.ms, { depth: true }) : null;
    if (over && overPose && !overPose.done) pose = mixFigurePoses(pose, overPose, over.layer, mix.over.weight ?? 1);
  }
  return pose;
}

function posePart(part: Part3d, pose: FigurePose, ms: number): boolean {
  const k = part.model.unitsPerPixel;
  for (const [name, node] of part.bones) {
    node.position.copy(part.base.get(name)!);
    node.rotation.set(0, 0, 0);
    node.scale.set(1, 1, 1);
  }
  for (const [name, value] of Object.entries(pose.bones)) {
    const node = part.bones.get(name);
    if (!node || !value) continue;
    // rx positiv = zum Betrachter hin: Ein hängendes Glied kippt mit negativer Drehung um x nach vorn.
    node.rotation.set(-value.rx * DEG, value.ry * DEG, -value.rot * DEG);
    node.position.x += value.x * k;
    node.position.y -= value.y * k;
    node.scale.set(value.sx, value.sy, 1);
  }
  const spin = ms * 0.004;
  for (const { mesh, block, home } of part.shows) {
    const shows = block.shows!;
    mesh.visible = 'hold' in shows ? pose.hold === shows.hold : pose.fx.includes(shows.fx);
    if (!mesh.visible || !('fx' in shows)) continue;
    if (['sterne', 'herzen', 'noten', 'zzz'].includes(shows.fx)) {
      const angle = Math.atan2(home.z, home.x) + spin;
      const radius = Math.hypot(home.x, home.z);
      mesh.position.set(Math.cos(angle) * radius, home.y + Math.sin(spin * 2) * 0.4, Math.sin(angle) * radius);
    } else mesh.position.set(home.x, home.y + ((ms * 0.006) % 2), home.z);
  }
  if (part.face) {
    const wanted = pose.face ?? 'normal';
    if (wanted !== part.face.current) {
      let texture = part.face.textures.get(wanted);
      if (!texture) {
        const pixels = part.face.make(wanted === 'normal' ? null : wanted);
        texture = pixelTexture(pixels.data, pixels.size);
        part.face.textures.set(wanted, texture);
      }
      part.face.material.map = texture;
      part.face.material.needsUpdate = true;
      part.face.current = wanted;
    }
  }
  return pose.done;
}

/** Baut Kind und Tier als three.js-Gruppe; das Tier steht wie im 2D-Bild rechts neben dem Kind. */
export function buildFigure3d(spec: FigureSpec, options: Figure3dOptions = {}): Figure3d {
  const who = options.who ?? 'both';
  const style = options.style ?? figureStyle();
  if (who !== 'pet' && style === 'kenney') return buildKenneyFigure(spec, options);
  // Die gezeichneten Stile bauen Figur und Begleiter selbst.
  if (isDrawnStyle(style)) return buildDrawnFigure(spec, style, options);
  const fine = style === 'kloetzchen2';
  const quality = options.quality ?? 'einfach';
  const netz = options.tusche ?? (fine && (options.outline ?? true));
  const outline = netz || (options.outline ?? true);
  const merge = fine || (options.merge ?? false);
  const res = new Resources(netz ? TUSCHE : OUTLINE, fine);
  const root = new Group();
  root.name = 'spielfigur';
  const blockOptions = { ...(options.head ? { head: options.head } : {}), ...(options.bot ? { bot: true } : {}), ...(fine ? { fine: true } : {}) };
  const person = who === 'pet' ? null : buildPart(figureBlocks(spec, 'person', blockOptions), 'person', spec, res, quality, outline, options.head, merge, netz);
  const petModel = who === 'person' ? null : figureBlocks(spec, 'pet');
  const pet = petModel ? buildPart(petModel, 'pet', spec, res, quality, outline, undefined, merge, netz) : null;
  if (person) root.add(person.group);
  if (pet) {
    pet.group.position.x = person ? PET_OFFSET_X : 0;
    root.add(pet.group);
  }
  const part = person ?? pet;
  if (part) posePart(part, partPose(part.who, 'stehen', 0, {}), 0);
  const bounds = new Box3();
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (object instanceof Mesh && object.visible && !object.name.endsWith('.umriss')) bounds.expandByObject(object, true);
  });
  return {
    root,
    person,
    pet,
    bounds,
    pose(clipId, ms, mix = {}) {
      const a = person ? posePart(person, partPose('person', clipId, ms, mix), ms) : true;
      const b = pet ? posePart(pet, partPose('pet', clipId, ms, mix), ms) : true;
      return a && b;
    },
    dispose() {
      for (const p of [person, pet]) if (p?.face) for (const [name, texture] of p.face.textures) if (name !== 'normal') texture.dispose();
      res.dispose();
      root.clear();
    },
  };
}

