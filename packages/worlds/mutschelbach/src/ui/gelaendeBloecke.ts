/*
 * Fasst ferne Gelände-Kacheln blockweise zu einem Netz zusammen. Eine grobe Kachel hat nur wenige Dreiecke, kostet aber einen eigenen
 * Zeichenaufruf; bei weiter Sicht sind das über hundert je Bild, und daran hängen schwache Geräte. Am Bild ändert sich nichts: Die
 * Punkte sind dieselben, die einzelnen Kacheln sind nur ausgeblendet, solange ihr Block steht.
 */
import { Mesh, type Group } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Kacheln je Blockkante. */
export const BLOCK = 4;
/** Erst ab dieser Gitterweite wird zusammengefasst; nähere Kacheln ändern sich beim Laufen zu oft. */
export const BLOCK_AB_STUFE = 8;

export interface BlockKachel {
  stufe: number;
  mesh: Mesh;
  /** Offene Abbaugebiete werden an Ort und Stelle nachgezogen und bleiben deshalb einzeln. */
  abbau?: unknown;
}

interface Block {
  mesh: Mesh;
  teile: Mesh[];
}

const blockVon = (key: string): string => {
  const [cx, cz] = key.split(',').map(Number) as [number, number];
  return `${Math.floor(cx / BLOCK)},${Math.floor(cz / BLOCK)}`;
};

export class GelaendeBloecke {
  private bloecke = new Map<string, Block>();
  // `fasse` läuft jedes Bild; ohne Änderung an den Kacheln gibt es dort nichts zu tun.
  private offen = true;
  private anzahl = 0;

  /** Vor dem Ersetzen oder Entfernen der Kachel `key` aufrufen: Ihr Block wird aufgelöst. */
  loese(key: string): void {
    this.offen = true;
    const id = blockVon(key);
    const block = this.bloecke.get(id);
    if (!block) return;
    for (const teil of block.teile) teil.visible = true;
    block.mesh.geometry.dispose();
    block.mesh.removeFromParent();
    this.bloecke.delete(id);
  }

  /**
   * Legt fehlende oder veraltete Blöcke an; `hoechstens` begrenzt die Arbeit je Aufruf. Neue Kacheln erkennt es an der
   * Zahl, ersetzte und entfernte daran, dass vorher `loese` lief.
   */
  fasse(gruppe: Group, kacheln: ReadonlyMap<string, BlockKachel>, hoechstens = 2): void {
    if (!this.offen && kacheln.size === this.anzahl) return;
    this.anzahl = kacheln.size;
    this.offen = false;
    const mitglieder = new Map<string, { key: string; mesh: Mesh }[]>();
    for (const [key, k] of kacheln) {
      if (k.stufe < BLOCK_AB_STUFE || k.abbau) continue;
      const id = blockVon(key);
      let liste = mitglieder.get(id);
      if (!liste) mitglieder.set(id, (liste = []));
      liste.push({ key, mesh: k.mesh });
    }
    let gebaut = 0;
    for (const [id, liste] of mitglieder) {
      if (liste.length < 2) continue;
      const alt = this.bloecke.get(id);
      if (alt && alt.teile.length === liste.length && liste.every((t) => alt.teile.includes(t.mesh))) continue;
      if (gebaut >= hoechstens) {
        this.offen = true;
        break;
      }
      this.loese(liste[0]!.key);
      const geo = mergeGeometries(liste.map((t) => t.mesh.geometry));
      if (!geo) continue;
      geo.computeBoundingSphere();
      const erste = liste[0]!.mesh;
      const mesh = new Mesh(geo, erste.material);
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = erste.receiveShadow;
      mesh.userData.keinSchattenwurf = true;
      mesh.updateMatrix();
      gruppe.add(mesh);
      for (const t of liste) t.mesh.visible = false;
      this.bloecke.set(id, { mesh, teile: liste.map((t) => t.mesh) });
      gebaut += 1;
    }
  }

  leere(): void {
    this.offen = true;
    for (const block of this.bloecke.values()) {
      for (const teil of block.teile) teil.visible = true;
      block.mesh.geometry.dispose();
      block.mesh.removeFromParent();
    }
    this.bloecke.clear();
  }
}
