/*
 * Gegenstände und Effekte der Clips (#1587) für die gezeichneten Stile. Alles entsteht erst, wenn ein Clip es zeigt.
 */
import { FIGURE_ITEMS, type FigureFx, type FigureItem } from '@brett-und-blatt/engine';
import { BoxGeometry, BufferAttribute, CanvasTexture, Color, CylinderGeometry, Group, Mesh, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, type BufferGeometry, type MeshToonMaterial, type ShaderMaterial } from 'three';
import type { HumanRig } from './mensch';
import { INK, smoothNormals, type Kit } from './teile';

type Piece = [geometry: BufferGeometry, color: string, at?: [number, number, number]];

const ITEMS: Readonly<Record<FigureItem, () => Piece[]>> = {
  ball: () => [[new SphereGeometry(0.19, 16, 12), '#e2574c']],
  wuerfel: () => [[new BoxGeometry(0.22, 0.22, 0.22), '#f4f1e6'], [new SphereGeometry(0.035, 8, 6), '#2b2622', [0, 0, 0.115]]],
  karte: () => [[new BoxGeometry(0.24, 0.34, 0.025), '#f4f1e6'], [new SphereGeometry(0.05, 8, 6), '#e2574c', [0, 0, 0.015]]],
  stab: () => [[new CylinderGeometry(0.028, 0.028, 0.75, 8), '#6b4222', [0, 0.2, 0]], [new SphereGeometry(0.09, 12, 8), '#ffe27a', [0, 0.6, 0]]],
  becher: () => [[new CylinderGeometry(0.13, 0.1, 0.22, 14), '#b9c0c9']],
  buch: () => [[new BoxGeometry(0.34, 0.26, 0.09), '#7a1f2b'], [new BoxGeometry(0.3, 0.22, 0.095), '#f4f1e6', [0.025, 0, 0]]],
  kiste: () => [[new BoxGeometry(0.5, 0.36, 0.36), '#8a5a32'], [new BoxGeometry(0.52, 0.07, 0.38), '#4a2e1e', [0, 0.1, 0]]],
};

/** Zeichen und Farbe je Effekt. */
const FX: Readonly<Record<FigureFx, readonly [string, string]>> = {
  sterne: ['★', '#f2c84b'], herzen: ['♥', '#e2574c'], idee: ['!', '#f2c84b'], zzz: ['z', '#3b82d8'],
  noten: ['♪', '#6a5acd'], funken: ['✦', '#ffb13b'], glanz: ['✧', '#8fd8e8'], staub: ['●', '#d8cfc4'],
};

export class Props {
  private readonly items = new Map<FigureItem, Group>();
  private readonly effects = new Map<FigureFx, Sprite[]>();
  private readonly geometries: BufferGeometry[] = [];
  private readonly textures: CanvasTexture[] = [];
  private readonly materials: SpriteMaterial[] = [];
  private surface: MeshToonMaterial | null = null;
  private outline: ShaderMaterial | null = null;

  constructor(
    private readonly kit: Kit,
    private readonly human: HumanRig,
    private readonly holder: Group,
    private readonly handDrop: number,
  ) {}

  private item(id: FigureItem): Group {
    let group = this.items.get(id);
    if (group) return group;
    group = new Group();
    group.name = `ding.${id}`;
    this.surface ??= this.kit.surface();
    this.outline ??= this.kit.hull(this.kit.style.ink, INK);
    const hull = this.outline;
    for (const [geometry, color, at] of ITEMS[id]()) {
      const c = new Color(color);
      const count = geometry.getAttribute('position').count;
      const data = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) data.set([c.r, c.g, c.b], i * 3);
      geometry.setAttribute('color', new BufferAttribute(data, 3));
      smoothNormals(geometry);
      this.geometries.push(geometry);
      for (const material of [this.surface, hull]) {
        const mesh = new Mesh(geometry, material);
        mesh.name = material === hull ? 'ding.umriss' : 'ding';
        if (at) mesh.position.set(...at);
        group.add(mesh);
      }
    }
    if (FIGURE_ITEMS[id] === 'brust') {
      group.position.set(0, this.human.torso.position.y + 0.3, 0.5);
      this.human.torso.add(group);
    } else {
      group.position.set(0, -this.handDrop, 0.14);
      this.human.elbows[1].add(group);
    }
    this.items.set(id, group);
    return group;
  }

  private effect(id: FigureFx): Sprite[] {
    let list = this.effects.get(id);
    if (list) return list;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.font = '900 50px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 8;
    g.strokeStyle = '#1d1524';
    g.strokeText(FX[id][0], 32, 34);
    g.fillStyle = FX[id][1];
    g.fillText(FX[id][0], 32, 34);
    const texture = new CanvasTexture(c);
    texture.colorSpace = SRGBColorSpace;
    this.textures.push(texture);
    const material = new SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    this.materials.push(material);
    list = [0, 1, 2].map(() => {
      const sprite = new Sprite(material);
      sprite.name = `effekt.${id}`;
      sprite.scale.setScalar(0.32);
      this.holder.add(sprite);
      return sprite;
    });
    this.effects.set(id, list);
    return list;
  }

  /** Zeigt genau den Gegenstand und die Effekte des Augenblicks. */
  show(hold: FigureItem | null, fx: readonly FigureFx[], ms: number): void {
    if (hold) this.item(hold);
    for (const [id, group] of this.items) group.visible = id === hold;
    // Ohne Zeichenfläche (Tests unter Node) gibt es keine Effekte.
    if (typeof document === 'undefined') return;
    for (const id of fx) this.effect(id);
    const t = ms / 1000;
    const head = this.human.hipY + this.human.torso.scale.y * this.kit.style.torso + this.kit.style.head * 1.9;
    for (const [id, list] of this.effects) {
      const on = fx.includes(id);
      list.forEach((sprite, i) => {
        sprite.visible = on;
        if (!on) return;
        const a = t * 2.4 + (i * Math.PI * 2) / 3;
        if (id === 'staub') sprite.position.set(Math.cos(a) * 0.55, 0.12 + ((t + i / 3) % 0.6) * 0.3, Math.sin(a) * 0.4);
        else if (id === 'funken' || id === 'glanz') sprite.position.set(0.6 + Math.cos(a * 2) * 0.2, this.human.hipY + 0.2 + Math.sin(a * 2) * 0.25, 0.45);
        else if (id === 'idee') sprite.position.set(0, head + 0.25 + i * 0.01, 0.1);
        else sprite.position.set(Math.cos(a) * 0.55, head + Math.sin(a * 1.5) * 0.12, Math.sin(a) * 0.35);
      });
    }
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const t of this.textures) t.dispose();
    for (const m of this.materials) m.dispose();
  }
}
