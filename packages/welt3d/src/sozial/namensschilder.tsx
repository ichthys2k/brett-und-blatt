import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from 'react';
import { CanvasTexture, Group, LinearFilter, PerspectiveCamera, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from 'three';

import { NAMEN_MAX, NAMEN_MAX_VR, NAMEN_REICHWEITE, NAMEN_REICHWEITE_OEFFENTLICH, namenAuswahl, namenLage, readNamenPref, writeNamenPref } from './namen';

/*
 * Die Namensschilder selbst (#2210): Sprites in der Szene, damit sie am Bildschirm, auf dem Handy und in VR gleich
 * funktionieren. Die Welt liefert je Bild, wer wo steht; alles Übrige (Auswahl, Reichweite, Größe) passiert hier.
 */

export interface MitspielerNamenProps {
  /** Die anderen, die gezeichnet werden. */
  members: readonly { id: string; name: string }[];
  /** Lage der Figur eines Mitspielers (Fußpunkt), dieselbe wie für die Zeichnung. */
  getPoseRef: (id: string) => RefObject<{ pos: readonly [number, number, number] } | null>;
  /** Lage der eigenen Figur; von ihr aus zählt die Reichweite. */
  selfPoseRef: RefObject<{ pos: readonly number[] } | null>;
  /** Abstand des Schilds über dem Fußpunkt. */
  hoehe?: number;
}

const speicher = () => (typeof localStorage === 'undefined' ? null : localStorage);

/* Einstellung „Namen anzeigen“: ein Stand für Menü und Schilder. */
let stand: boolean | null = null;
const horcher = new Set<() => void>();
const speicherStand = () => (stand ??= readNamenPref(speicher()));
const abonniere = (h: () => void) => {
  horcher.add(h);
  return () => horcher.delete(h);
};
const setze = (on: boolean) => {
  stand = on;
  writeNamenPref(speicher(), on);
  for (const h of horcher) h();
};

/** Höhe eines Schilds in Bildschirmpunkten (außerhalb von VR). */
const PIXEL = 22;

interface Schild {
  sprite: Sprite;
  material: SpriteMaterial;
  key: string;
  /** Breite zu Höhe. */
  ratio: number;
}

function zeichne(name: string, party: boolean): { texture: CanvasTexture; ratio: number } {
  const canvas = document.createElement('canvas');
  const h = 64;
  const font = '700 38px system-ui, sans-serif';
  const messen = canvas.getContext('2d');
  const text = party ? `★ ${name}` : name;
  let breite = text.length * 22;
  if (messen) {
    messen.font = font;
    breite = messen.measureText(text).width;
  }
  canvas.width = Math.ceil(breite) + 32;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Im Aussehen „Sticker“ ein heller Aufkleber mit dunkler Kontur, Party-Mitglieder gelb.
    const sticker = typeof document !== 'undefined' && document.documentElement?.dataset.look === 'sticker';
    ctx.fillStyle = sticker ? (party ? '#f6dc9a' : '#fffdf8') : 'rgb(30 22 14 / 0.72)';
    ctx.beginPath();
    ctx.roundRect(sticker ? 3 : 0, sticker ? 3 : 0, canvas.width - (sticker ? 6 : 0), h - (sticker ? 6 : 0), 26);
    ctx.fill();
    if (sticker) {
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#26211c';
      ctx.stroke();
    }
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = sticker ? '#26211c' : party ? '#ffd35c' : '#fff4d8';
    ctx.fillText(text, canvas.width / 2, h / 2 + 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  return { texture, ratio: canvas.width / h };
}

/*
 * Gehört in dieselbe Gruppe wie die Figuren (Orte sind lokal); Reichweite, Party, Ausgeblendete und die Einstellung
 * „Namen anzeigen“ liest der Baustein selbst.
 */
export function MitspielerNamen({ members, getPoseRef, selfPoseRef, hoehe = 1.75 }: MitspielerNamenProps) {
  const gl = useThree((st) => st.gl);
  const group = useMemo(() => new Group(), []);
  const schilder = useRef(new Map<string, Schild>());
  const kamera = useMemo(() => new Vector3(), []);
  const ort = useMemo(() => new Vector3(), []);
  const masse = useMemo(() => new Vector3(), []);

  const entferne = useCallback(
    (id: string) => {
      const s = schilder.current.get(id);
      if (!s) return;
      group.remove(s.sprite);
      s.material.map?.dispose();
      s.material.dispose();
      schilder.current.delete(id);
    },
    [group],
  );

  useEffect(() => {
    const alle = schilder.current;
    return () => {
      for (const id of [...alle.keys()]) entferne(id);
      delete gl.domElement.dataset.namen;
    };
  }, [entferne, gl]);

  useFrame((state) => {
    const vr = state.gl.xr.isPresenting;
    const cam = state.camera;
    cam.getWorldPosition(kamera);
    const lage = namenLage();
    const andere = new Map<string, { id: string; name: string; pos: readonly [number, number, number] }>();
    if (speicherStand()) {
      for (const m of members) {
        if (!m.name || lage.versteckt.has(m.id)) continue;
        const pos = getPoseRef(m.id).current?.pos;
        if (pos) andere.set(m.id, { id: m.id, name: m.name, pos });
      }
    }
    const mitte = selfPoseRef.current?.pos;
    const reichweite = lage.oeffentlich ? NAMEN_REICHWEITE_OEFFENTLICH : NAMEN_REICHWEITE;
    const ids = mitte ? namenAuswahl(mitte, [...andere.values()], reichweite, vr ? NAMEN_MAX_VR : NAMEN_MAX) : [];
    const gewaehlt = new Set(ids);
    for (const id of [...schilder.current.keys()]) if (!gewaehlt.has(id)) entferne(id);
    // Maßstab der Gruppe (VR-Diorama): Orte sind lokal, Abstand und Größe in Weltmaßen.
    const massstab = group.getWorldScale(masse).x || 1;

    // Halbe Bildhöhe in Weltmaßen je Meter Abstand: damit bleibt das Schild am Bildschirm gleich groß.
    const tan = cam instanceof PerspectiveCamera ? Math.tan((cam.fov * Math.PI) / 360) / cam.zoom : 0.58;
    const namen: string[] = [];
    for (const id of ids) {
      const p = andere.get(id)!;
      const party = lage.party.has(p.name);
      const key = `${party ? '★' : ''}${p.name}`;
      let s = schilder.current.get(id);
      if (s && s.key !== key) {
        entferne(id);
        s = undefined;
      }
      if (!s) {
        const { texture, ratio } = zeichne(p.name, party);
        const material = new SpriteMaterial({ map: texture, depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false });
        const sprite = new Sprite(material);
        sprite.center.set(0.5, 0);
        sprite.renderOrder = 20;
        s = { sprite, material, key, ratio };
        schilder.current.set(id, s);
        group.add(sprite);
      }
      ort.set(p.pos[0], p.pos[1] + hoehe, p.pos[2]);
      s.sprite.position.copy(ort);
      const d = kamera.distanceTo(group.localToWorld(ort));
      const h = vr ? Math.min(0.8, Math.max(0.08, d * 0.032)) : (PIXEL * 2 * d * tan) / Math.max(1, state.size.height);
      s.sprite.scale.set((h * s.ratio) / massstab, h / massstab, 1);
      namen.push(key);
    }
    // Für Proben im Browser: welche Schilder gerade stehen.
    const stand = namen.join('|');
    if (gl.domElement.dataset.namen !== stand) gl.domElement.dataset.namen = stand;
  });

  return <primitive object={group} />;
}

/** Fertiger Eintrag „Namen anzeigen“ für das Weltmenü. */
export function useNamensschilder() {
  const show = useSyncExternalStore(abonniere, speicherStand, speicherStand);
  return {
    show,
    menuItem: { id: 'namen', label: 'Namen anzeigen', hint: 'Namen über den Figuren in der Nähe', checked: show, onToggle: setze, attrs: { 'data-option': 'namen' } },
  };
}
