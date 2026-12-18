import { KnsChoiceRow, KnsToggleRow } from '@brett-und-blatt/ui';
import { HUD_SIZES, type HudPrefs, type HudSize } from './light';

/*
 * Auswahl der Aufstellung (`LayoutPicker`, H2 #1805, Entscheidung 3): Größe der Touch-Steuerung (klein, mittel, groß) und
 * Linkshänder (spiegelt die Daumenzonen). Wirkt sofort und gilt für dieses Gerät (`useHudPrefs`).
 */

export interface LayoutPickerProps {
  value: HudPrefs;
  onChange: (next: HudPrefs) => void;
}

export function LayoutPicker({ value, onChange }: LayoutPickerProps) {
  return (
    <div className="hud-layout-picker" data-hud-layout-picker="">
      <KnsChoiceRow<HudSize>
        label="Größe der Knöpfe"
        hint="Sticks und Daumenknöpfe am Handy und Tablet"
        value={value.size}
        choices={HUD_SIZES.map((s) => ({ value: s.id, label: s.label }))}
        onChange={(size) => onChange({ ...value, size })}
        mode="inline"
      />
      <KnsToggleRow label="Linkshänder" hint="Bewegen rechts, Knöpfe links" checked={value.leftHanded} onChange={(leftHanded) => onChange({ ...value, leftHanded })} />
    </div>
  );
}
