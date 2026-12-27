import type { HudSpec, ItemDef } from '@brett-und-blatt/hud/light';
import { TEXTURPAKETE, renderItemIcon, renderItemTurn, useTexturPaket, type TexturPaket } from '@brett-und-blatt/welt3d';
import { useEffect, useMemo, useState } from 'react';
import { groundModel } from '../bodenmodelle';

/*
 * Ersetzt die Farbfelder der Gegenstände durch Bilder ihrer Modelle (Beute am Boden). Einmal je Seite gezeichnet; schlägt
 * das Laden der Kacheln fehl, bleiben die Farben der Modelle, ohne Leinwand die Farbfelder.
 */

interface Satz {
  fertig: Map<string, string>;
  drehungen: Map<string, readonly string[]>;
  atlas: Promise<HTMLImageElement | null> | null;
  kacheln: HTMLImageElement | null;
}

/** Je Texturpaket eigene Bilder, sonst zeigten Leiste und Beutel nach dem Umschalten die alten Kacheln. */
const saetze = new Map<TexturPaket, Satz>();

function satzFuer(paket: TexturPaket): Satz {
  let satz = saetze.get(paket);
  if (!satz) saetze.set(paket, (satz = { fertig: new Map(), drehungen: new Map(), atlas: null, kacheln: null }));
  return satz;
}

/** Drehbilder eines Gegenstands, einmal je Seite und erst, wenn jemand die Vorschau öffnet. */
function drehung(satz: Satz, id: string): readonly string[] {
  let frames = satz.drehungen.get(id);
  if (!frames) satz.drehungen.set(id, (frames = renderItemTurn(groundModel(id), satz.kacheln)));
  return frames;
}

function loadAtlas(paket: TexturPaket): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = TEXTURPAKETE[paket];
  });
}

async function renderAll(paket: TexturPaket, items: readonly ItemDef[]): Promise<ReadonlyMap<string, string>> {
  const satz = satzFuer(paket);
  satz.atlas ??= loadAtlas(paket);
  const image = await satz.atlas;
  satz.kacheln = image;
  for (const item of items) {
    if (satz.fertig.has(item.id)) continue;
    const url = renderItemIcon(groundModel(item.id), image);
    if (url) satz.fertig.set(item.id, url);
  }
  return new Map(satz.fertig);
}

/** Dieselbe HUD-Beschreibung mit Bildern statt Farbfeldern. */
export function useSpecMitSymbolen(spec: HudSpec): HudSpec {
  const [symbole, setSymbole] = useState<ReadonlyMap<string, string> | null>(null);
  const paket = useTexturPaket();
  useEffect(() => {
    let alive = true;
    void renderAll(paket, spec.items).then((map) => {
      if (alive) setSymbole(map);
    });
    return () => {
      alive = false;
    };
  }, [spec.items, paket]);
  return useMemo(() => {
    if (!symbole) return spec;
    return {
      ...spec,
      items: spec.items.map((item) => {
        const src = symbole.get(item.id);
        return src ? { ...item, icon: { kind: 'image' as const, src, turn: () => drehung(satzFuer(paket), item.id), ...(item.icon.kind === 'swatch' ? { color: item.icon.color } : {}) } } : item;
      }),
    };
  }, [spec, symbole, paket]);
}
