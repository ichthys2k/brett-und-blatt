import { iconNode } from "../icons";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { KnsDialog } from "./KnsDialog";

/*
 * Bausteine für den Spieltisch (#666, Phase 2 P1): Kopfzeile der Partie, Symbolknöpfe in einer Werkzeugleiste,
 * Schublade und Spielerzeile. Maße und Regeln: docs/spiele/konsole-styleguide.md, Abschnitt 14.
 */

export interface KnsIconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> {
  /** Zeichen oder Emoji im Knopf. */
  icon: ReactNode;
  /** Name des Knopfs; ohne `showLabel` nur für Bildschirmleser und als Hinweis beim Schweben. */
  label: string;
  /** Name sichtbar unter bzw. neben dem Zeichen (z. B. in der Schublade). */
  showLabel?: boolean;
  /** Schalter-Zustand (`aria-pressed`). */
  pressed?: boolean;
  /** Kleiner Punkt: hier wartet etwas (Bitte, neue Nachricht). */
  attention?: boolean;
  variant?: "secondary" | "primary" | "danger";
}

/** Runder Symbolknopf, mindestens 44 px; der Name steht immer im Zugänglichkeitsbaum. */
export function KnsIconButton({
  icon,
  label,
  showLabel = false,
  pressed,
  attention = false,
  variant = "secondary",
  className = "",
  type = "button",
  title,
  ...rest
}: KnsIconButtonProps) {
  const classes = [
    "kns-iconbutton",
    variant !== "secondary" ? `kns-iconbutton-${variant}` : "",
    showLabel ? "kns-iconbutton-labelled" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      type={type}
      className={classes}
      aria-label={showLabel ? undefined : label}
      title={title ?? (showLabel ? undefined : label)}
      aria-pressed={pressed}
      data-attention={attention || undefined}
      {...rest}
    >
      <span className="kns-iconbutton-icon" aria-hidden="true">
        {iconNode(icon)}
      </span>
      {showLabel && <span className="kns-iconbutton-label">{label}</span>}
    </button>
  );
}

export interface KnsToolbarProps extends HTMLAttributes<HTMLDivElement> {
  /** Name der Gruppe, z. B. „Spielzüge“. */
  label: string;
  children: ReactNode;
}

/** Reihe von Symbolknöpfen; bricht bei Platzmangel um. */
export function KnsToolbar({
  label,
  children,
  className = "",
  ...rest
}: KnsToolbarProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`kns-toolbar ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface KnsGameBarProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "title"
> {
  title: ReactNode;
  /** Zweite Zeile, z. B. „Runde 3 · du bist am Zug“. */
  subtitle?: ReactNode;
  /** Zurück-Knopf links; ohne `onBack` entfällt er. */
  onBack?: () => void;
  backLabel?: string;
  /** Symbolknöpfe rechts (`KnsIconButton`). */
  actions?: ReactNode;
}

/** Kopfzeile der Partie: zurück, Titel, rechts Symbolknöpfe; im Hochformat schmaler. */
export function KnsGameBar({
  title,
  subtitle,
  onBack,
  backLabel = "Zurück",
  actions,
  className = "",
  ...rest
}: KnsGameBarProps) {
  return (
    <header className={`kns-gamebar ${className}`.trim()} {...rest}>
      {onBack && <KnsIconButton icon="←" label={backLabel} onClick={onBack} />}
      <div className="kns-gamebar-heading">
        <span className="kns-gamebar-title">{title}</span>
        {subtitle && <span className="kns-gamebar-sub">{subtitle}</span>}
      </div>
      {actions && <div className="kns-gamebar-actions">{actions}</div>}
    </header>
  );
}

export interface KnsSheetProps {
  title: ReactNode;
  onClose: () => void;
  /** Seite im Querformat; im Hochformat kommt die Schublade immer von unten. */
  side?: "end" | "start";
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Schublade (#666): ein `KnsDialog` am Rand – im Querformat von der Seite, im Hochformat von unten. Fokusfalle,
 * B/Esc und Rückkehr des Fokus wie bei jedem Fenster (`aria-modal`).
 */
export function KnsSheet({
  title,
  onClose,
  side = "end",
  actions,
  children,
  className = "",
}: KnsSheetProps) {
  return (
    <KnsDialog
      title={title}
      onClose={onClose}
      actions={actions}
      size="s"
      layerClassName={`kns-sheet-layer kns-sheet-${side}`}
      className={`kns-sheet ${className}`.trim()}
    >
      {children}
    </KnsDialog>
  );
}

export interface KnsSeatRowProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  "children"
> {
  name: string;
  /** Links: Zeichen mit Uhr-Ring, Wappen oder Avatar. */
  leading?: ReactNode;
  /** Zweite Zeile, z. B. „Computer · mittel“ oder die Restzeit. */
  detail?: ReactNode;
  /** Punkte rechts; werden nie abgeschnitten. */
  score?: number | string | null;
  active?: boolean;
  winner?: boolean;
  away?: boolean;
  thinking?: boolean;
}

/** Spielerzeile am Tisch: Zeichen, Name, Zustand, Punkte; „am Zug“ mit Akzentrand. */
export function KnsSeatRow({
  name,
  leading,
  detail,
  score,
  active = false,
  winner = false,
  away = false,
  thinking = false,
  className = "",
  ...rest
}: KnsSeatRowProps) {
  const state = away
    ? "abwesend – Computer spielt"
    : thinking
      ? "denkt nach …"
      : null;
  return (
    <div
      className={`kns-seat ${className}`.trim()}
      data-active={active || undefined}
      data-winner={winner || undefined}
      data-away={away || undefined}
      aria-current={active ? "true" : undefined}
      {...rest}
    >
      {leading && <span className="kns-seat-leading">{iconNode(leading)}</span>}
      <span className="kns-seat-text">
        <span className="kns-seat-name">
          {winner ? "🏆 " : ""}
          {name}
        </span>
        {(state || detail) && (
          <span className="kns-seat-detail">{state ?? detail}</span>
        )}
      </span>
      {score !== undefined && score !== null && (
        <span className="kns-seat-score" aria-label={`${score} Punkte`}>
          {score}
        </span>
      )}
    </div>
  );
}
