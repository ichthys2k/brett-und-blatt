import { figureClipFor, serializePlayerFigure, type FigureSpec } from '@brett-und-blatt/engine';
import { kenneyModelBox } from '@brett-und-blatt/kenney3d/light';
import { kenneyKitUrls } from '@brett-und-blatt/kenney3d/urls';
import { AnimationMixer, Box3, Group, SkinnedMesh, Vector3, type AnimationAction, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Figure3d, Figure3dMix, Figure3dOptions } from './build';
import { ruesteSaum } from './effekte';
import { kenneyFigureFor, type KenneyFigureId } from './light';

/*
 * Kenney „Mini Characters“ (CC0) als zweite Figur-Darstellung (#1851). `buildKenneyFigure` liefert dieselbe Schnittstelle
 * wie die Klötzchen-Figur (`Figure3d`), damit Bühnen, Party und Welten sie ohne Umbau zeichnen: Wurzel, Maße (auf die
 * Höhe der Klötzchen-Figur umgerechnet, damit Kamera und Aufstellung stimmen) und `pose(clip, ms, mix)`, das die
 * Klötzchen-Clips auf die neun Bewegungen des Modells abbildet. Das Modell lädt einmal je Figur und wird mit
 * Geometrie und Materialien geteilt (Klon mit eigenem Skelett); bis es da ist, bleibt die Wurzel leer.
 * Ohne Tier: `who: 'pet'` baut weiterhin die Klötzchen-Fassung (siehe `buildFigure3d`).
 */
const KIT = 'mini-characters';

/** Höhe der Klötzchen-Figur in ihren Einheiten (siehe `figur3d.test.ts`); das Modell ist etwa 0,78 hoch. */
export const KENNEY_FIGURE_HEIGHT = 32;

/** Mittlere Höhe der Modelle in ihren Einheiten (sie liegen zwischen 0,66 und 0,84). */
const MODEL_HEIGHT = 0.78;

/** Bewegungen des Modells (`apps/xr/modelle.json`). */
export type KenneyClip = 'idle' | 'walk' | 'sprint' | 'sit' | 'pick-up' | 'emote-yes' | 'emote-no' | 'interact-right' | 'interact-left';

const WALK = new Set(['gehen', 'kriechen', 'klettern', 'hangeln', 'schwimmen', 'tauchen', 'umschauen', 'schnueffeln']);
const RUN = new Set(['laufen', 'heimlaufen', 'wandlauf', 'rollen', 'fliegen', 'gleiten']);
const SIT = new Set(['sitzen', 'schlafen']);
const RIGHT = new Set(['winken', 'zeigen', 'karte_spielen', 'daumen_hoch', 'wuerfeln', 'werfen', 'kratzen', 'wedeln', 'kante_greifen']);
const UP = new Set(['jubeln', 'huepfen', 'springen', 'doppelsprung', 'aufheben', 'tragen', 'hochziehen', 'hecht', 'strecken']);
const YES = new Set(['nicken']);
const NO = new Set(['kopfschuetteln', 'nachdenken', 'schade', 'getroffen', 'schwindelig', 'staunen', 'stolpern', 'ausrutschen']);

/** Bewegung des Modells zu einem Klötzchen-Clip (alles Unbekannte steht ruhig). */
export function kenneyClipFor(clipId: string): KenneyClip {
  if (WALK.has(clipId)) return 'walk';
  if (RUN.has(clipId)) return 'sprint';
  if (SIT.has(clipId)) return 'sit';
  if (RIGHT.has(clipId)) return 'interact-right';
  if (UP.has(clipId)) return 'pick-up';
  if (YES.has(clipId)) return 'emote-yes';
  if (NO.has(clipId)) return 'emote-no';
  return 'idle';
}

const loads = new Map<string, Promise<GLTF>>();

/** Lädt (und merkt sich) das Modell einer Figur. */
export function loadKenneyFigure(id: KenneyFigureId): Promise<GLTF> {
  let promise = loads.get(id);
  if (!promise) {
    const url = kenneyKitUrls(KIT)?.models[id];
    if (!url) return Promise.reject(new Error(`Kenney-Figur fehlt: ${id}`));
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    promise = loader.loadAsync(url);
    promise.catch(() => loads.delete(id));
    loads.set(id, promise);
  }
  return promise;
}

interface Rig {
  root: Object3D;
  mixer: AnimationMixer;
  actions: Map<string, AnimationAction>;
}

function makeRig(gltf: GLTF): Rig {
  const root = cloneSkinned(gltf.scene);
  // Die Stoffe teilen sich alle Figuren dieses Modells: nur der Kantensaum (einmal je Stoff).
  ruesteSaum(root);
  root.traverse((o) => {
    // Keine Schatten, nicht anklickbar; das Skelett bewegt die Netze aus ihrer Grundlage heraus.
    o.raycast = () => undefined;
    if (o instanceof SkinnedMesh) o.frustumCulled = false;
  });
  const mixer = new AnimationMixer(root);
  const actions = new Map<string, AnimationAction>();
  for (const clip of gltf.animations) {
    const action = mixer.clipAction(clip);
    action.setEffectiveWeight(0);
    action.play();
    actions.set(clip.name, action);
  }
  return { root, mixer, actions };
}

/** Gewählte Figur und gemessene Maße eines Kenney-Modells, auf die Figurhöhe umgerechnet. */
function kenneyBounds(id: KenneyFigureId): { scale: number; bounds: Box3 } {
  const box = kenneyModelBox({ kit: KIT, model: id });
  const scale = KENNEY_FIGURE_HEIGHT / MODEL_HEIGHT;
  const bounds = new Box3(new Vector3(...box.min).multiplyScalar(scale), new Vector3(...box.max).multiplyScalar(scale));
  return { scale, bounds };
}

/** Baut die Kenney-Figur zur Beschreibung (ohne eigene Wahl: aus dem Figurtext bestimmt). */
export function buildKenneyFigure(spec: FigureSpec, options: Pick<Figure3dOptions, 'quality'> & { model?: KenneyFigureId } = {}): Figure3d {
  const id = options.model ?? kenneyFigureFor(serializePlayerFigure(spec));
  const { scale, bounds } = kenneyBounds(id);
  const root = new Group();
  root.name = 'spielfigur-kenney';
  const holder = new Group();
  holder.scale.setScalar(scale);
  root.add(holder);
  let rig: Rig | null = null;
  let disposed = false;
  const ready = loadKenneyFigure(id).then(
    (gltf) => {
      if (disposed) return;
      rig = makeRig(gltf);
      holder.add(rig.root);
    },
    () => undefined,
  );

  const weights = new Map<AnimationAction, { w: number; time: number }>();
  const put = (clipId: string, ms: number, w: number, main: boolean): boolean => {
    if (!rig) return false;
    const engineClip = figureClipFor(clipId) ?? figureClipFor('stehen')!;
    const action = rig.actions.get(kenneyClipFor(engineClip.id)) ?? rig.actions.get('idle');
    if (!action) return false;
    const duration = action.getClip().duration;
    const total = engineClip.ms * engineClip.loops;
    const done = Number.isFinite(total) && ms >= total;
    const seconds = Math.max(0, ms) / 1000;
    const time = engineClip.loops === 1 ? Math.min(seconds, duration * 0.999) : duration > 0 ? seconds % duration : 0;
    const known = weights.get(action);
    weights.set(action, { w: (known?.w ?? 0) + w, time: main || !known ? time : known.time });
    return done;
  };

  return {
    root,
    person: null,
    pet: null,
    bounds,
    ready,
    pose(clipId: string, ms: number, mix: Figure3dMix = {}): boolean {
      if (!rig) return false;
      weights.clear();
      const overClip = mix.over ? figureClipFor(mix.over.clip) : undefined;
      const overDone = !overClip || mix.over!.ms >= overClip.ms * overClip.loops;
      const mainId = mix.over && !overDone ? mix.over.clip : clipId;
      const mainMs = mix.over && !overDone ? mix.over.ms : ms;
      const blend = mix.from && mix.from.t < 1 ? mix.from : null;
      const done = put(mainId, mainMs, blend ? blend.t : 1, true);
      if (blend) put(blend.clip, blend.ms, 1 - blend.t, false);
      for (const action of rig.actions.values()) {
        const entry = weights.get(action);
        action.setEffectiveWeight(entry ? entry.w : 0);
        if (entry) action.time = entry.time;
      }
      rig.mixer.update(0);
      return mix.over && !overDone ? false : done;
    },
    dispose() {
      disposed = true;
      if (rig) {
        rig.mixer.stopAllAction();
        rig.mixer.uncacheRoot(rig.root);
        holder.remove(rig.root);
        // Geometrie und Materialien gehören dem geteilten Modell: nicht freigeben.
      }
      rig = null;
      root.clear();
    },
  };
}
