import { Icon, KnsDialog, KnsSection, useInputContext, useInputIntent, useWorldIntentGuard } from '@brett-und-blatt/ui';
import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LayoutPicker } from './LayoutPicker';
import { WORLD_MENU_TITLES, padKeyRows, playHudSound, sortMenuSections, type PadRow, type WorldMenuSectionKind } from './light';
import { useHud } from './HudRoot';
import { useHudPrefs } from './prefsStore';
import { modalOpen } from './useHudPad';
import { useXrPublish, xrComfortSlot } from './xrMenuStore';
import { WorldMenuApp } from './worldMenuApp';

/*
 * Weltmenü (Vorhaben #1964, G1 #1966): Statt einer Kopfzeile je Welt bleibt oben links nur ein kleiner Knopf „Menü“
 * mit „Zurück“ daneben. Das Menü ist aufgebaut wie überall (Dezember 2026): erst die Sachen der Welt, dann
 * Schnellschalter und „Einstellungen“ der App (`WorldMenuApp`), ganz unten „Verlassen“. Es ist ein Konsolen-Fenster (`KnsDialog`, Fokusfalle, B schließt, Controller wie jedes
 * Fenster) mit Abschnitten, die die Welt per Props füllt: Kamera, Figur, Touch, Online-Raum, Neu starten und eigene
 * Einträge; „Knöpfe am Bildschirm“ (`LayoutPicker`) gibt es dadurch in jeder Welt. Escape (ohne Mausfang) und die
 * Start-Taste öffnen und schließen es. In Welten mit `HudRoot` liegt der Knopf in der Zone `menuButton`, sonst setzt
 * die Welt ihn selbst oben links (`fixed`).
 */

export interface WorldMenuItem {
  id: string;
  label: string;
  hint?: string;
  /** Knopf: wird ausgeführt, danach schließt das Menü (außer `stay`). */
  onSelect?: () => void;
  /** Schalter: zeigt an/aus und bleibt offen. */
  checked?: boolean;
  onToggle?: (on: boolean) => void;
  /** Gewählt (z. B. die aktive Kamera); bleibt offen. */
  pressed?: boolean;
  disabled?: boolean;
  danger?: boolean;
  /** Nur Anzeige (Raumcode, Messwerte). */
  value?: string;
  /** Freier Inhalt statt einer Zeile (z. B. ein Bauteil der Welt). */
  content?: ReactNode;
  /** Menü nach der Wahl offen lassen (Vorgabe: nur bei `pressed`; `false` schließt auch dann). */
  stay?: boolean;
  /** Zusätzliche data-Attribute (Prüfskripte steuern so z. B. `data-camera`). */
  attrs?: Readonly<Record<`data-${string}`, string>>;
}

export interface WorldMenuSection {
  /** Feste Abschnitte (`WORLD_MENU_SECTIONS`) in fester Reihenfolge, weitere danach. */
  id: WorldMenuSectionKind | (string & {});
  /** Überschrift; Standard für feste Abschnitte aus `WORLD_MENU_TITLES`. */
  title?: string;
  hint?: string;
  items: readonly WorldMenuItem[];
}

export interface WorldMenuProps {
  /** Name der Welt (Titel des Fensters). */
  title: string;
  /** Ort in der Welt o. Ä. (Untertitel im Fenster). */
  subtitle?: string;
  onBack: () => void;
  /** Beschriftung von Zurück (Standard „Zurück“). */
  backLabel?: string;
  sections: readonly WorldMenuSection[];
  /** Gesteuert von außen (optional). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Abschnitt „Knöpfe am Bildschirm“ mit `LayoutPicker` (Standard an). */
  layout?: boolean;
  /** Escape und Start öffnen (Standard an). */
  hotkeys?: boolean;
  /** Knopf selbst fest oben links setzen (Welten ohne `HudRoot`). */
  fixed?: boolean;
  /** Kleiner Knopf nur mit Symbolen (Handy). */
  compact?: boolean;
  className?: string;
}

/**
 * Ablage der Fenster (G1 #1966): neben den Zonen der `HudRoot` (Zonen lassen keine Zeiger durch, Vollbild der Bühne wirkt),
 * ohne HUD im echten Vollbild dort hinein, sonst an den Seitenkörper.
 */
export function portalTarget(host?: HTMLElement | null): Element {
  return host ?? document.fullscreenElement ?? document.body;
}

const typing = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable));
};

/** Nach dem Lösen des Mausfangs zählt Escape nicht als „Menü öffnen“ (der Browser gibt die Maus mit Escape frei). */
const LOCK_GRACE_MS = 400;

export function WorldMenu({ title, subtitle, onBack, backLabel = 'Zurück', sections, open: openProp, onOpenChange, layout = true, hotkeys = true, fixed = false, compact, className = '' }: WorldMenuProps) {
  const [openOwn, setOpenOwn] = useState(false);
  const open = openProp ?? openOwn;
  const latest = useRef({ open, onOpenChange });
  latest.current = { open, onOpenChange };
  const setOpen = useCallback((next: boolean) => {
    setOpenOwn(next);
    latest.current.onOpenChange?.(next);
  }, []);
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && (window.matchMedia?.('(max-width: 999px)').matches ?? false));
  useEffect(() => {
    const mq = typeof window !== 'undefined' ? window.matchMedia?.('(max-width: 999px)') : undefined;
    if (!mq) return;
    const on = () => setPhone(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  useWorldIntentGuard();
  const hud = useHud();
  // VR-Menü (`XrHud`): die Komfort-Schalter (`vrLocomotionToggles`, Kennungen `vr-…`) auch in der Brille.
  const comfort = sections.flatMap((s) => s.items).filter((i) => i.id.startsWith('vr-') && i.onToggle);
  const comfortRef = useRef(comfort);
  comfortRef.current = comfort;
  useXrPublish(xrComfortSlot, JSON.stringify(comfort.map((i) => [i.id, i.label, i.checked, i.disabled])), () =>
    comfortRef.current.map((i) => ({
      id: i.id,
      label: i.label,
      checked: Boolean(i.checked),
      ...(i.disabled ? { disabled: true } : {}),
      toggle: () => {
        const now = comfortRef.current.find((x) => x.id === i.id);
        now?.onToggle?.(!now.checked);
      },
    })),
  );
  const { Settings } = useContext(WorldMenuApp);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // In der HUD-Zone entscheidet die Form (Handy: nur Symbole), sonst die Fensterbreite.
  const showsKeys = Boolean(hud.rects.menuButton) && (hud.device === 'keyboard' || hud.device === 'mouse');
  const small = compact ?? (hud.rects.menuButton ? hud.form === 'phone-portrait' || hud.form === 'phone-landscape' : phone);

  // Escape öffnet, wenn kein anderes Fenster offen ist und die Maus nicht gerade gefangen war.
  useEffect(() => {
    if (!hotkeys || typeof window === 'undefined') return;
    let unlockedAt = 0;
    const onLock = () => {
      if (!document.pointerLockElement) unlockedAt = Date.now();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return;
      // Im Vollbild mit Esc-Sperre (`welt3d/immersion`, #2211) gehört Esc dem Spiel und öffnet das Menü auch bei gefangener Maus.
      const escImSpiel = document.documentElement.hasAttribute('data-esc-im-spiel');
      if (latest.current.open || (!escImSpiel && (document.pointerLockElement || Date.now() - unlockedAt < LOCK_GRACE_MS))) return;
      if (typing(event.target) || modalOpen()) return;
      event.preventDefault();
      setOpen(true);
    };
    document.addEventListener('pointerlockchange', onLock);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerlockchange', onLock);
      window.removeEventListener('keydown', onKey);
    };
  }, [hotkeys, setOpen]);

  // Start-Taste: öffnet und schließt das Weltmenü (vor dem Systemmenü der Plattform); über anderen Fenstern bleibt sie frei.
  useInputIntent((intent) => {
    if (!hotkeys || intent !== 'menu') return false;
    if (latest.current.open) {
      setOpen(false);
      return true;
    }
    if (modalOpen()) return false;
    setOpen(true);
    return true;
  }, 30);

  const buttons = (
    <div className={`hud-world-menu${small ? ' hud-world-menu-compact' : ''}${fixed ? ' hud-world-menu-fixed' : ''} ${className}`.trim()} data-hud-world-menu="" role="group" aria-label="Weltmenü">
      <button type="button" className="hud-world-menu-btn bub-game-button" data-hud-world-menu-open="" aria-haspopup="dialog" aria-expanded={open} aria-label="Menü (Esc)" title={small ? 'Menü' : undefined} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>
        <Icon name="menue" className="hud-world-menu-icon" />
        {!small && <span>Menü</span>}
        {hotkeys && showsKeys && (
          <kbd className={`hud-key${small ? ' hud-key-corner' : ''}`} aria-hidden="true">
            Esc
          </kbd>
        )}
      </button>
      <button type="button" className="hud-world-menu-btn bub-game-button" data-hud-world-back="" aria-label={backLabel} title={small ? backLabel : undefined} onMouseDown={(e) => e.preventDefault()} onClick={onBack}>
        <Icon name="zurueck" className="hud-world-menu-icon" />
        {!small && <span>{backLabel}</span>}
      </button>
    </div>
  );

  return (
    <>
      {buttons}
      {open && typeof document !== 'undefined' && createPortal(<WorldMenuDialog title={title} subtitle={subtitle} onBack={onBack} backLabel={backLabel} sections={sections} layout={layout} onClose={() => setOpen(false)} onSettings={Settings ? () => { setOpen(false); setSettingsOpen(true); } : undefined} />, portalTarget(hud.portal))}
      {settingsOpen && Settings && typeof document !== 'undefined' && createPortal(<Settings onClose={() => setSettingsOpen(false)} />, portalTarget(hud.portal))}
    </>
  );
}

export interface WorldMenuDialogProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  backLabel?: string;
  sections: readonly WorldMenuSection[];
  layout?: boolean;
  onClose: () => void;
  /** Zeile „Einstellungen“ (nur, wenn die App welche mitgibt). */
  onSettings?: () => void;
}

/** Das Fenster des Weltmenüs (auch allein für die Schauseite). */
export function WorldMenuDialog({ title, subtitle, onBack, backLabel = 'Zurück', sections, layout = true, onClose, onSettings }: WorldMenuDialogProps) {
  const { Quick } = useContext(WorldMenuApp);
  const input = useInputContext();
  const [prefs, setPrefs] = useHudPrefs();
  const { spec, mode } = useHud();
  // Seite „Tasten“ (#1964): die Controller-Belegung der Welt, aus der HudSpec erzeugt (nur in Welten mit `HudRoot`).
  const padRows = spec && mode !== undefined ? padKeyRows(spec, mode) : [];
  const all: WorldMenuSection[] = [
    ...sections.filter((s) => s.id !== 'back' && (s.items.length > 0 || s.id === 'layout')),
    ...(padRows.length > 0 && !sections.some((s) => s.id === 'keys') ? [{ id: 'keys', items: [{ id: 'keys', label: 'Tasten', content: <><PadKeysList rows={padRows} /><p className="hud-menu-info">Tastatur: Die Num-Taste schaltet den Dauerlauf ein und aus.</p></> }] }] : []),
  ];
  if (layout && !all.some((s) => s.id === 'layout')) all.push({ id: 'layout', items: [] });
  const ordered = sortMenuSections(all);
  // „Verlassen“ steht wie in jedem Menü ganz unten.
  const leave: WorldMenuItem = { id: 'back', label: backLabel === 'Zurück' ? 'Verlassen' : backLabel, onSelect: onBack, attrs: { 'data-hud-menu-back': '' } };
  // Klang: Öffnen ja, Schließen bewusst nicht; Fokuswechsel nur per Controller/Tastatur (`:focus-visible`), höchstens alle 60 ms.
  useEffect(() => {
    const openedAt = Date.now();
    let last = 0;
    playHudSound('menu-open');
    const onFocusIn = (event: FocusEvent) => {
      const el = event.target instanceof HTMLElement ? event.target : null;
      if (!el || !el.closest('[data-hud-menu]')) return;
      const now = Date.now();
      if (now - openedAt < 150 || now - last < 60) return;
      let keyboardLike = false;
      try {
        keyboardLike = el.matches(':focus-visible');
      } catch {
        keyboardLike = false;
      }
      if (!keyboardLike) return;
      last = now;
      playHudSound('focus');
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);
  return (
    <KnsDialog title={title} size="m" onClose={onClose} className="hud-menu bub-game-panel" data-hud-menu="">
      {subtitle && <p className="hud-menu-subtitle">{subtitle}</p>}
      {ordered.map((section) => (
        <KnsSection key={section.id} title={section.title ?? WORLD_MENU_TITLES[section.id as WorldMenuSectionKind] ?? section.id} hint={section.hint} data-hud-menu-section={section.id}>
          <div className="hud-menu-items">
            {section.items.map((item) => (
              <MenuRow key={item.id} item={item} onClose={onClose} />
            ))}
            {section.id === 'layout' && layout && <LayoutPicker value={prefs} onChange={setPrefs} />}
          </div>
        </KnsSection>
      ))}
      {input && input.connectedGamepads > 0 && (
        <KnsSection data-hud-menu-section="pointer">
          <button
            type="button"
            className="kns-row kns-row-button hud-menu-row"
            data-hud-menu-item="pointer"
            onClick={() => {
              onClose();
              input.setCursorActive(true);
            }}
          >
            <RowText label="Zeiger für den Controller" hint="Für Knöpfe im Bild. Auch mit R3, B beendet ihn." />
            <span className="kns-row-control" aria-hidden="true">
              ›
            </span>
          </button>
        </KnsSection>
      )}
      {Quick && <Quick />}
      {onSettings && (
        <KnsSection data-hud-menu-section="settings">
          <button type="button" className="kns-row kns-row-button hud-menu-row" data-hud-menu-item="settings" onClick={onSettings}>
            <RowText label="Einstellungen" />
            <span className="kns-row-control" aria-hidden="true">
              ›
            </span>
          </button>
        </KnsSection>
      )}
      <KnsSection data-hud-menu-section="back">
        <div className="hud-menu-items">
          <MenuRow item={leave} onClose={onClose} />
        </div>
      </KnsSection>
    </KnsDialog>
  );
}

/** Controller-Belegung der Welt als Liste (Steuerkreuz wandert zeilenweise, B schließt das Menü). */
function PadKeysList({ rows }: { rows: readonly PadRow[] }) {
  return (
    <ul className="hud-padkeys" role="list" aria-label="Tasten am Controller" data-hud-padkeys="">
      {rows.map((row) => (
        <li key={`${row.key}-${row.verb}`} className="kns-row hud-menu-row hud-menu-info hud-padkeys-row" tabIndex={0} data-hud-padkey={row.key} aria-label={`${row.key}: ${row.verb}`}>
          <kbd className="hud-key" aria-hidden="true">
            {row.key}
          </kbd>
          <span className="kns-row-text">
            <span className="kns-row-label" aria-hidden="true">
              {row.verb}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function MenuRow({ item, onClose }: { item: WorldMenuItem; onClose: () => void }) {
  if (item.content !== undefined) return <div className="hud-menu-content">{item.content}</div>;
  const attrs = item.attrs ?? {};
  if (item.onToggle) {
    const on = Boolean(item.checked);
    return (
      <button type="button" role="switch" aria-checked={on} disabled={item.disabled} className="kns-row kns-row-button hud-menu-row" data-hud-menu-item={item.id} {...attrs} onClick={() => item.onToggle?.(!on)}>
        <RowText label={item.label} hint={item.hint} />
        <span className="kns-row-control">
          <span className="kns-switch" data-on={on ? '' : undefined} aria-hidden="true">
            <span className="kns-switch-knob" />
          </span>
        </span>
      </button>
    );
  }
  if (!item.onSelect) {
    return (
      <div className="kns-row hud-menu-row hud-menu-info" data-hud-menu-item={item.id} {...attrs}>
        <RowText label={item.label} hint={item.hint} />
        {item.value !== undefined && <span className="kns-row-control hud-menu-value">{item.value}</span>}
      </div>
    );
  }
  const keep = item.stay ?? item.pressed !== undefined;
  return (
    <button
      type="button"
      className={`kns-row kns-row-button hud-menu-row${item.danger ? ' hud-menu-danger' : ''}`}
      disabled={item.disabled}
      data-hud-menu-item={item.id}
      {...(item.pressed !== undefined ? { 'aria-pressed': item.pressed } : {})}
      {...attrs}
      onClick={() => {
        item.onSelect?.();
        if (!keep) onClose();
      }}
    >
      <RowText label={item.label} hint={item.hint} />
      <span className="kns-row-control" aria-hidden="true">
        {item.value ?? (item.pressed ? <Icon name="haken-einfach" /> : '›')}
      </span>
    </button>
  );
}

function RowText({ label, hint }: { label: string; hint?: string }) {
  return (
    <span className="kns-row-text">
      <span className="kns-row-label">{label}</span>
      {hint && <span className="kns-row-hint">{hint}</span>}
    </span>
  );
}
