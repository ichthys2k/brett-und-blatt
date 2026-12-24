import type { HudSpec, ItemDef } from '@brett-und-blatt/hud/light';
import { BLOCK_ATLAS_URL, renderItemIcon } from '@brett-und-blatt/welt3d';
import { useEffect, useMemo, useState } from 'react';
import { groundModel } from '../bodenmodelle';

/*
 * Ersetzt die Farbfelder der Gegenstände durch Bilder ihrer Modelle (Beute am Boden). Einmal je Seite gezeichnet; schlägt
 * das Laden der Kacheln fehl, bleiben die Farben der Modelle, ohne Leinwand die Farbfelder.
 */

const fertig = new Map<string, string>();
let atlas: Promise<HTMLImageElement | null> | null = null;

function loadAtlas(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = BLOCK_ATLAS_URL;
  });
}

async function renderAll(items: readonly ItemDef[]): Promise<ReadonlyMap<string, string>> {
  atlas ??= loadAtlas();
  const image = await atlas;
  for (const item of items) {
    if (fertig.has(item.id)) continue;
    const url = renderItemIcon(groundModel(item.id), image);
    if (url) fertig.set(item.id, url);
  }
  return new Map(fertig);
}

/** Dieselbe HUD-Beschreibung mit Bildern statt Farbfeldern. */
export function useSpecMitSymbolen(spec: HudSpec): HudSpec {
  const [symbole, setSymbole] = useState<ReadonlyMap<string, string> | null>(null);
  useEffect(() => {
    let alive = true;
    void renderAll(spec.items).then((map) => {
      if (alive) setSymbole(map);
    });
    return () => {
      alive = false;
    };
  }, [spec.items]);
  return useMemo(() => {
    if (!symbole) return spec;
    return {
      ...spec,
      items: spec.items.map((item) => {
        const src = symbole.get(item.id);
        return src ? { ...item, icon: { kind: 'image' as const, src, ...(item.icon.kind === 'swatch' ? { color: item.icon.color } : {}) } } : item;
      }),
    };
  }, [spec, symbole]);
}
