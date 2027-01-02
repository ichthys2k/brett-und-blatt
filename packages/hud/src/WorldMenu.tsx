import { Icon, KnsDialog, KnsSection, useInputContext, useInputIntent, useWorldIntentGuard, type IconName } from '@brett-und-blatt/ui';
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
  /** Die Zeile klappt auf und bietet diese Wahl an (z. B. „Hinreisen“ und „Weg zeigen“); jede schließt das Menü. */
  choices?: readonly { label: string; onSelect: () => void; attrs?: Readonly<Record<`data-${string}`, string>> }[];
}

/**
 * Unterseite des Weltmenüs: Welten mit vielen Einträgen zeigen auf der Hauptseite nur Kacheln und Zeilen, die je eine
 * Seite öffnen. B und Escape führen von dort zurück zur Hauptseite.
 */
export interface WorldMenuPage {
  id: string;
  title: string;
  hint?: string;
  /** Mit Zeichen steht die Seite als Kachel auf der Hauptseite, ohne als Zeile. */
  icon?: IconName;
  /** Einzelne Einträge über den Reitern bzw. Abschnitten. */
  actions?: readonly WorldMenuItem[];
  tabs?: readonly { id: string; title: string; items: readonly WorldMenuItem[] }[];
  sections?: readonly WorldMenuSection[];
  /** Diese Seite nimmt „Knöpfe am Bildschirm“, „Tasten“, den Zeiger, die Schnellschalter und „Einstellungen“ der App auf. */
  settings?: boolean;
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
  /** Unterseiten; mit ihnen sind `sections` das, was zusätzlich oben auf der Hauptseite steht. */
  pages?: readonly WorldMenuPage[];
  /** Zeilen der Hauptseite unter den Unterseiten (z. B. Hilfe). */
  footer?: readonly WorldMenuItem[];
  /** Gesteuert von außen (optional). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Abschnitt „Knöpfe am Bildschirm“ mit `LayoutPicker` (Standard an). */
  layout?: boolean;
  /** Escape und Start öffnen (Standard an). */
  hotkeys?: boolean;
  /**
   * Taste E (#2577): E benutzt, was vor einem steht; ein zweites E schließt das oberste Fenster. Das Weltmenü öffnet E nie.
   * Die Welt sagt mit der Funktion, ob E gerade ihr gehört, dann bleibt `onTools` aus. `false`: E ist hier ganz vergeben
   * (Beutel, Befehlstasten).
   */
  eKey?: false | (() => boolean);
  /** E, wenn nichts davor liegt und kein Fenster offen ist: das Bau- und Werkzeugmenü der Welt. Das Weltmenü öffnet nur Esc. */
  onTools?: (() => void) | undefined;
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

const topWindow = (): HTMLElement | null => {
  const all = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].filter((el) => el.getClientRects().length > 0);
  return all.at(-1) ?? null;
};
/** Wie Escape: der Schließen-Knopf, sonst die Taste selbst. */
function closeWindow(win: HTMLElement): void {
  const close = win.querySelector<HTMLElement>('.kns-dialog-close');
  if (close) close.click();
  else win.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
}

/** Nach dem Lösen des Mausfangs zählt Escape nicht als „Menü öffnen“ (der Browser gibt die Maus mit Escape frei). */
const LOCK_GRACE_MS = 400;

export function WorldMenu({ title, subtitle, onBack, backLabel = 'Zurück', sections, pages, footer, open: openProp, onOpenChange, layout = true, hotkeys = true, eKey, onTools, fixed = false, compact, className = '' }: WorldMenuProps) {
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
  const comfort = [...sections, ...(pages ?? []).flatMap((p) => p.sections ?? [])].flatMap((s) => s.items).filter((i) => i.id.startsWith('vr-') && i.onToggle);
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

  const eRef = useRef(eKey);
  eRef.current = eKey;
  const toolsRef = useRef(onTools);
  toolsRef.current = onTools;
  useEffect(() => {
    if (!hotkeys || typeof window === 'undefined') return;
    const onE = (event: KeyboardEvent) => {
      if (eRef.current === false || event.code !== 'KeyE' || event.repeat || event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
      // Vor allen anderen merken, was jetzt gilt; gehandelt wird, nachdem die Welt ihr E hatte.
      const before = topWindow();
      const used = !before && !latest.current.open && eRef.current?.() === true;
      setTimeout(() => {
        if (event.defaultPrevented || used) return;
        if (latest.current.open && topWindow()?.matches('[data-hud-menu]')) setOpen(false);
        else if (before) {
          if (before.isConnected && before === topWindow()) closeWindow(before);
        } else if (!latest.current.open && !topWindow()) toolsRef.current?.();
      }, 0);
    };
    window.addEventListener('keydown', onE, true);
    return () => window.removeEventListener('keydown', onE, true);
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
      {open && typeof document !== 'undefined' && createPortal(<WorldMenuDialog title={title} subtitle={subtitle} onBack={onBack} backLabel={backLabel} sections={sections} pages={pages} footer={footer} layout={layout} onClose={() => setOpen(false)} onSettings={Settings ? () => { setOpen(false); setSettingsOpen(true); } : undefined} />, portalTarget(hud.portal))}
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
  pages?: readonly WorldMenuPage[];
  footer?: readonly WorldMenuItem[];
  /** Offene Unterseite zu Beginn (Schauseite, Tests). */
  initialPage?: string;
  layout?: boolean;
  onClose: () => void;
  /** Zeile „Einstellungen“ (nur, wenn die App welche mitgibt). */
  onSettings?: () => void;
}

/** Das Fenster des Weltmenüs (auch allein für die Schauseite). */
export function WorldMenuDialog({ title, subtitle, onBack, backLabel = 'Zurück', sections, pages, footer, initialPage, layout = true, onClose, onSettings }: WorldMenuDialogProps) {
  const { Quick } = useContext(WorldMenuApp);
  const input = useInputContext();
  const [prefs, setPrefs] = useHudPrefs();
  const { spec, mode } = useHud();
  // Seite „Tasten“ (#1964): die Controller-Belegung der Welt, aus der HudSpec erzeugt (nur in Welten mit `HudRoot`).
  const padRows = spec && mode !== undefined ? padKeyRows(spec, mode) : [];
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
  const [pageId, setPageId] = useState<string | null>(initialPage ?? null);
  const page = pages?.find((p) => p.id === pageId) ?? null;
  const [tabId, setTabId] = useState<string | null>(null);
  const tab = page?.tabs?.find((t) => t.id === tabId) ?? page?.tabs?.[0];
  // Beim Seitenwechsel wandert der Fokus mit (Controller und Tastatur): auf der Unterseite zu „Zurück“, danach zur Kachel.
  const lastPage = useRef<string | null>(initialPage ?? null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (lastPage.current === pageId) return;
    const from = lastPage.current;
    lastPage.current = pageId;
    const root = body.current;
    if (!root) return;
    const scroller = root.closest('[data-scroll-container]');
    if (scroller) scroller.scrollTop = 0;
    root.querySelector<HTMLElement>(pageId ? '[data-hud-menu-up]' : `[data-hud-menu-page="${from}"]`)?.focus({ preventScroll: true });
  }, [pageId]);
  // B geht von der Unterseite erst zurück (vor dem Schließen-Knopf des Fensters, Priorität 0).
  useInputIntent((intent, source) => {
    if (intent !== 'cancel' || source !== 'gamepad' || !page) return false;
    setPageId(null);
    return true;
  }, 10);

  // Schnellschalter, Zeiger und „Einstellungen“ der App: ohne Unterseiten unten im Menü, sonst auf der Einstellungsseite.
  const appParts = (
    <>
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
            <RowText label={pages ? 'Alle Einstellungen' : 'Einstellungen'} />
            <span className="kns-row-control" aria-hidden="true">
              ›
            </span>
          </button>
        </KnsSection>
      )}
    </>
  );

  const renderSections = (list: readonly WorldMenuSection[], extras: boolean) => {
    const all: WorldMenuSection[] = [
      ...list.filter((s) => s.id !== 'back' && (s.items.length > 0 || s.id === 'layout')),
      ...(extras && padRows.length > 0 && !list.some((s) => s.id === 'keys') ? [{ id: 'keys', items: [{ id: 'keys', label: 'Tasten', content: <><PadKeysList rows={padRows} /><p className="hud-menu-info">Tastatur: Die Num-Taste schaltet den Dauerlauf ein und aus.</p></> }] }] : []),
    ];
    if (extras && layout && !all.some((s) => s.id === 'layout')) all.push({ id: 'layout', items: [] });
    return sortMenuSections(all).map((section) => (
      <KnsSection key={section.id} title={section.title ?? WORLD_MENU_TITLES[section.id as WorldMenuSectionKind] ?? section.id} hint={section.hint} data-hud-menu-section={section.id}>
        <div className="hud-menu-items">
          {section.items.map((item) => (
            <MenuRow key={item.id} item={item} onClose={onClose} />
          ))}
          {section.id === 'layout' && layout && <LayoutPicker value={prefs} onChange={setPrefs} />}
        </div>
      </KnsSection>
    ));
  };

  const rows = (items: readonly WorldMenuItem[], id: string) =>
    items.length > 0 && (
      <KnsSection data-hud-menu-section={id}>
        <div className="hud-menu-items">
          {items.map((item) => (
            <MenuRow key={item.id} item={item} onClose={onClose} />
          ))}
        </div>
      </KnsSection>
    );

  const pageRow = (p: WorldMenuPage) => (
    <button key={p.id} type="button" className="kns-row kns-row-button hud-menu-row" data-hud-menu-page={p.id} onClick={() => setPageId(p.id)}>
      <RowText label={p.title} hint={p.hint} />
      <span className="kns-row-control" aria-hidden="true">
        ›
      </span>
    </button>
  );

  const tiles = pages?.filter((p) => p.icon) ?? [];
  const plain = pages?.filter((p) => !p.icon) ?? [];

  return (
    <KnsDialog
      title={page?.title ?? title}
      size="m"
      onClose={onClose}
      className="hud-menu bub-game-panel"
      data-hud-menu=""
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !page) return;
        event.preventDefault();
        event.stopPropagation();
        setPageId(null);
      }}
    >
      <div ref={body} className="hud-menu-body">
        {page ? (
          <>
            <button type="button" className="kns-row kns-row-button hud-menu-row hud-menu-up" data-hud-menu-up="" onClick={() => setPageId(null)}>
              <Icon name="zurueck" />
              <RowText label="Zurück zum Menü" />
            </button>
            {rows(page.actions ?? [], 'actions')}
            {page.tabs && tab && (
              <>
                <div className="hud-menu-tabs" role="group" aria-label={page.title}>
                  {page.tabs.map((t) => (
                    <button key={t.id} type="button" className="bub-game-button hud-menu-tab" aria-pressed={t.id === tab.id} data-hud-menu-tab={t.id} onClick={() => setTabId(t.id)}>
                      {t.title}
                    </button>
                  ))}
                </div>
                {rows(tab.items, `tab-${tab.id}`)}
              </>
            )}
            {renderSections(page.sections ?? [], Boolean(page.settings))}
            {page.settings && appParts}
          </>
        ) : (
          <>
            {subtitle && <p className="hud-menu-subtitle">{subtitle}</p>}
            {renderSections(sections, !pages)}
            {tiles.length > 0 && (
              <div className="hud-menu-tiles" data-hud-menu-section="tiles">
                {tiles.map((p) => (
                  <button key={p.id} type="button" className="hud-menu-tile" data-hud-menu-page={p.id} onClick={() => setPageId(p.id)}>
                    <Icon name={p.icon!} className="hud-menu-tile-icon" />
                    <span className="kns-row-label">{p.title}</span>
                    {p.hint && <span className="kns-row-hint">{p.hint}</span>}
                  </button>
                ))}
              </div>
            )}
            {(plain.length > 0 || (footer?.length ?? 0) > 0) && (
              <KnsSection data-hud-menu-section="pages">
                <div className="hud-menu-items">
                  {plain.map(pageRow)}
                  {footer?.map((item) => <MenuRow key={item.id} item={item} onClose={onClose} />)}
                </div>
              </KnsSection>
            )}
            {!pages && appParts}
            <KnsSection data-hud-menu-section="back">
              <div className="hud-menu-items">
                <MenuRow item={leave} onClose={onClose} />
              </div>
            </KnsSection>
          </>
        )}
      </div>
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

function ChoiceRow({ item, onClose }: { item: WorldMenuItem; onClose: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="hud-menu-choice">
      <button type="button" className="kns-row kns-row-button hud-menu-row" aria-expanded={open} data-hud-menu-item={item.id} {...item.attrs} onClick={() => setOpen(!open)}>
        <RowText label={item.label} hint={item.hint} />
        <span className="kns-row-control" aria-hidden="true">
          {open ? '⌄' : '›'}
        </span>
      </button>
      {open && (
        <div className="hud-menu-choices">
          {item.choices!.map((c) => (
            <button
              key={c.label}
              type="button"
              className="bub-game-button"
              {...c.attrs}
              onClick={() => {
                c.onSelect();
                onClose();
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function MenuRow({ item, onClose }: { item: WorldMenuItem; onClose: () => void }) {
  if (item.choices) return <ChoiceRow item={item} onClose={onClose} />;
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
