import { CommandCard, Hotbar } from '@brett-und-blatt/hud';
import { createContainer, resolveHotbar, type Containers, type HudIcon, type HudSpec, type ItemDef } from '@brett-und-blatt/hud/light';
import { KnsSection, paintedUrl } from '@brett-und-blatt/ui';
import { ICON_STYLE_INFO, itemIconGroups, itemIconLabel, itemIconUrl, useIconStyle, type ItemIconName } from '@brett-und-blatt/ui/farbig';
import { useMemo, useState } from 'react';

/*
 * Vergleich der Mini-Icons (#1912): Variante A (gezeichnete SVGs, #1910) neben Variante B (gemalte WebPs, #1911,
 * `icons/gemalt/mini-<kennung>.webp`) in 16/24/32/48 px auf hellem und dunklem Grund, dazu eine Leiste und eine
 * Befehlskarte je Variante. Fehlt B noch, steht ein neutraler Platzhalter da.
 */

const SIZES = [16, 24, 32, 48] as const;
const GROUND = { hell: '#f4ead6', dunkel: '#262a33' } as const;
type Ground = keyof typeof GROUND;

/** Adresse der gemalten Fassung (Variante B) oder `undefined`, solange sie nicht gerendert ist. */
function miniB(name: string): string | undefined {
  return paintedUrl(`mini-${name}`);
}

function Missing({ size }: { size: number }) {
  return (
    <span
      role="img"
      aria-label="noch nicht gerendert"
      title="noch nicht gerendert"
      style={{ display: 'inline-block', width: size, height: size, boxSizing: 'border-box', border: '1px dashed currentColor', borderRadius: 4, opacity: 0.45 }}
    />
  );
}

function Pic({ url, size, label }: { url: string | undefined; size: number; label: string }) {
  if (!url) return <Missing size={size} />;
  return <img src={url} alt={label} width={size} height={size} loading="lazy" decoding="async" draggable={false} style={{ display: 'block', objectFit: 'contain' }} />;
}

function Strip({ ground, children, label }: { ground: Ground; children: React.ReactNode; label: string }) {
  return (
    <div
      role="group"
      aria-label={label}
      style={{ background: GROUND[ground], color: ground === 'hell' ? '#3a2f22' : '#e8e4da', display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px', borderRadius: 8 }}
    >
      {children}
    </div>
  );
}

function Row({ name }: { name: ItemIconName }) {
  const label = itemIconLabel(name) ?? name;
  const a = itemIconUrl(name, 'a-gezeichnet');
  const aufkleber = itemIconUrl(name, 'a-aufkleber');
  const b = miniB(name);
  return (
    <li style={{ display: 'grid', gridTemplateColumns: 'minmax(7rem, 9rem) 1fr', gap: 8, alignItems: 'center', padding: '6px 0' }}>
      <span>
        <strong>{label}</strong>
        <br />
        <code style={{ fontSize: '0.75em', opacity: 0.7 }}>{name}</code>
      </span>
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {(['A', 'S', 'B'] as const).map((v) =>
          (['hell', 'dunkel'] as const).map((g) => (
            <Strip key={`${v}${g}`} ground={g} label={`Variante ${v === 'S' ? 'A Aufkleber' : v}, ${g}er Grund, ${label}`}>
              <b style={{ fontSize: '0.75em', width: '1rem' }}>{v}</b>
              {SIZES.map((s) => (
                <Pic key={s} url={v === 'A' ? a : v === 'S' ? aufkleber : b} size={s} label={`${label}, Variante ${v === 'S' ? 'A Aufkleber' : v}, ${s} Pixel`} />
              ))}
            </Strip>
          )),
        )}
      </span>
    </li>
  );
}

const EXAMPLE: readonly ItemIconName[] = ['holz', 'stein', 'brezel', 'hammer', 'muenze', 'beutel'];
const COMMANDS: readonly ItemIconName[] = ['befehl-sammeln', 'befehl-bringen', 'befehl-hingehen', 'befehl-warten', 'befehl-folgen', 'befehl-bauen'];

function iconOf(variant: 'A' | 'B', name: ItemIconName): HudIcon {
  if (variant === 'A') return { kind: 'item', name };
  const url = miniB(name);
  return url ? { kind: 'image', src: url } : { kind: 'glyph', name: 'fragezeichen' };
}

function specOf(variant: 'A' | 'B'): HudSpec {
  const items: ItemDef[] = EXAMPLE.map((n) => ({ id: n, name: itemIconLabel(n) ?? n, category: 'alles', icon: iconOf(variant, n), maxStack: 99 }));
  return {
    world: 'mini-icons',
    items,
    categories: [{ id: 'alles', label: 'Alles' }],
    containers: [{ id: 'beutel', label: 'Beutel', form: 'grid', size: 8, authority: 'local' }],
    hotbars: [{ id: 'leiste', label: 'Schnellleiste', slots: EXAMPLE.map((_, i) => ({ kind: 'real' as const, ref: { container: 'beutel', index: i } })), editable: false }],
    actions: [],
    bindings: [],
    modes: [{ id: 'laufen', label: 'Laufen', hotbar: 'leiste', touchActions: [], pointer: 'free', crosshair: 'none', dpad: 'move' }],
    widgets: ['hotbar'],
    transfer: [],
    allowDrop: false,
  } as HudSpec;
}

function Examples({ variant }: { variant: 'A' | 'B' }) {
  const spec = useMemo(() => specOf(variant), [variant]);
  const containers = useMemo<Containers>(() => {
    const beutel = createContainer(spec.containers[0]!, { kind: 'player', id: 'schau' });
    EXAMPLE.forEach((n, i) => (beutel.slots[i] = { item: n, count: (i + 1) * 3 }));
    return { beutel };
  }, [spec]);
  const slots = resolveHotbar(spec.hotbars[0]!, containers, spec.items, spec.actions);
  const [selected, setSelected] = useState(0);
  const [command, setCommand] = useState<string>(COMMANDS[0]!);
  const chosen = useIconStyle();
  const missing = variant === 'B' && !EXAMPLE.every((n) => miniB(n));
  return (
    <div style={{ marginBottom: 16 }}>
      <h4 style={{ margin: '4px 0' }}>
        Variante {variant}
        {variant === 'A' && <span style={{ fontWeight: 400, opacity: 0.7 }}> – gewählter Symbolstil: {ICON_STYLE_INFO[chosen].label}</span>}
        {missing && <span style={{ fontWeight: 400, opacity: 0.7 }}> – noch nicht gerendert, Platzhalter</span>}
      </h4>
      <Hotbar slots={slots} selected={selected} onSelect={setSelected} label={`Beispielleiste, Variante ${variant}`} items={spec.items} categories={spec.categories} />
      <div style={{ marginTop: 8 }}>
        <CommandCard
          label={`Befehle, Variante ${variant}`}
          pages={[{ id: 'a', label: 'Befehle' }]}
          page="a"
          onPage={() => {}}
          commands={COMMANDS.map((n) => ({ action: n, label: itemIconLabel(n) ?? n, icon: iconOf(variant, n), pressed: n === command }))}
          onCommand={setCommand}
        />
      </div>
    </div>
  );
}

export default function GalleryMiniIcons() {
  const groups = useMemo(() => itemIconGroups(), []);
  return (
    <>
      <KnsSection title="Mini-Icons: Vergleich A und B" hint="A = gezeichnete SVGs (#1910), S = A mit Aufkleber-Rand, B = gemalte WebPs (#1911) in 16, 24, 32 und 48 px, je auf hellem und dunklem Grund. Fehlende Bilder zeigen einen gestrichelten Platzhalter.">
        <div className="p-4">
          {groups.map(({ group, names }) => (
            <section key={group} aria-label={group} style={{ marginBottom: 12 }}>
              <h4 style={{ margin: '8px 0 2px' }}>
                {group} <span style={{ fontWeight: 400, opacity: 0.6 }}>({names.length})</span>
              </h4>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {names.map((n) => (
                  <Row key={n} name={n} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </KnsSection>
      <KnsSection title="Mini-Icons in Leiste und Befehlskarte" hint="Dieselben Bausteine wie in den Welten, einmal mit A und einmal mit B.">
        <div className="p-4">
          <Examples variant="A" />
          <Examples variant="B" />
        </div>
      </KnsSection>
    </>
  );
}
