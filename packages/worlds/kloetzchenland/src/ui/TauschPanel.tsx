import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import type { TradeLine, TradeLogView, TradeView } from '@brett-und-blatt/online';
import { ITEM_NAMES, type ItemKey } from '../kreislauf';
import { waage } from '../tausch';

/*
 * Fenster des Tauschs (Item-System C, #2041). Nur feste Bausteine: Sätze entstehen aus Gegenstand, Zahl und dem gewählten Namen,
 * nie Freitext. Drei Bilder: Einladung (Lobby), Angebote bearbeiten (Kinder von `ContainerWindow`) und das Prüffenster (nur
 * ansehen und endgültig bestätigen). Alle Knöpfe sind gewöhnliche Knöpfe (Maus, Finger, Controller über Fokus und A).
 */

const nameOf = (item: string) => ITEM_NAMES[item as ItemKey] ?? item;
export const linesText = (lines: readonly TradeLine[]) => (lines.length === 0 ? 'nichts' : lines.map((l) => `${l.count}× ${nameOf(l.item)}`).join(', '));

export function logSentence(e: TradeLogView): string {
  switch (e.kind) {
    case 'done':
      return `Getauscht mit ${e.partner.name}: du gabst ${linesText(e.gave)}, du bekamst ${linesText(e.got)}`;
    case 'declined':
      return `${e.partner.name} wollte nicht tauschen`;
    case 'expired':
      return `Tausch mit ${e.partner.name} lief ab, alles kam zurück`;
    default:
      return `Tausch mit ${e.partner.name} abgebrochen, alles kam zurück`;
  }
}

function Waage({ mine, theirs }: { mine: readonly TradeLine[]; theirs: readonly TradeLine[] }) {
  if (mine.length === 0 || theirs.length === 0) return null;
  const w = waage(mine, theirs);
  if (w.level === 'gleich') return <p className="kzl-tausch-waage" data-waage="gleich">Die Waage steht ungefähr gleich.</p>;
  const side = w.mine > w.theirs ? 'Du gibst deutlich mehr her als du bekommst.' : 'Du bekommst deutlich mehr, als du hergibst.';
  return (
    <p className="kzl-tausch-waage kzl-tausch-warnung" data-waage={w.level} role="status">
      {w.level === 'stark' ? 'Achtung, das ist ein sehr ungleicher Tausch. ' : 'Die Waage neigt sich etwas. '}
      {side} Ihr dürft trotzdem tauschen, wenn ihr beide es wollt.
    </p>
  );
}

function Verlauf({ log, onReport }: { log: readonly TradeLogView[]; onReport: (member: string) => void }) {
  return (
    <>
      <h3 className="kzl-kreis-titel">Verlauf</h3>
      <ul className="kzl-kreis-verlauf" aria-label="Verlauf der Tausche">
        {log.length === 0 && <li>Noch nichts getauscht.</li>}
        {[...log].reverse().map((e, i) => (
          <li key={`${e.at}-${i}`}>
            {logSentence(e)}{' '}
            <KnsButton onClick={() => onReport(e.partner.id)} aria-label={`${e.partner.name} melden`}>
              Melden
            </KnsButton>
          </li>
        ))}
      </ul>
    </>
  );
}

export interface TauschLobbyProps {
  view: TradeView;
  members: readonly { id: string; name: string }[];
  ownId: string;
  onInvite: (member: string) => void;
  onAccept: () => void;
  onDecline: () => void;
  onCancel: () => void;
  onReport: (member: string) => void;
  onClose: () => void;
}

/** Einladung schicken, annehmen oder zurückziehen. */
export function TauschLobby({ view, members, ownId, onInvite, onAccept, onDecline, onCancel, onReport, onClose }: TauschLobbyProps) {
  const t = view.trade;
  return (
    <KnsDialog title="Tauschen" onClose={onClose} size="m" data-tausch="lobby">
      <div className="kzl-kreis">
        {t?.incoming ? (
          <>
            <p className="kzl-kreis-hinweis">{t.partner.name} möchte mit dir tauschen.</p>
            <div className="kzl-kreis-zeile">
              <KnsButton variant="primary" onClick={onAccept}>Annehmen</KnsButton>
              <KnsButton onClick={onDecline}>Ablehnen</KnsButton>
            </div>
          </>
        ) : t ? (
          <>
            <p className="kzl-kreis-hinweis">Du wartest auf {t.partner.name}.</p>
            <KnsButton onClick={onCancel}>Anfrage zurückziehen</KnsButton>
          </>
        ) : (
          <>
            <p>Tauschen geht nur mit Freunden am selben Tisch, die höchstens fünf Schritte entfernt stehen. Heute noch möglich: {view.left}.</p>
            <ul className="kzl-kreis-rollen" aria-label="Wer ist am Tisch">
              {members.filter((m) => m.id !== ownId).length === 0 && <li>Gerade ist niemand sonst da.</li>}
              {members.filter((m) => m.id !== ownId).map((m) => (
                <li key={m.id}>
                  <span>{m.name}</span>
                  <KnsButton disabled={view.left < 1} onClick={() => onInvite(m.id)}>Zum Tausch einladen</KnsButton>
                </li>
              ))}
            </ul>
          </>
        )}
        <Verlauf log={view.log} onReport={onReport} />
      </div>
    </KnsDialog>
  );
}

export interface TauschEditProps {
  view: TradeView;
  onConfirm: () => void;
  onCancel: () => void;
  onReport: (member: string) => void;
}

/** Unter den Plätzen im Bearbeiten-Fenster: Angebot des anderen, Waage, Bereit und Abbrechen. */
export function TauschEdit({ view, onConfirm, onCancel, onReport }: TauschEditProps) {
  const t = view.trade;
  if (!t) return null;
  return (
    <div className="kzl-kreis" data-tausch="edit">
      <p className="kzl-kreis-hinweis">
        {t.partner.name} bietet: <span data-tausch-theirs="">{linesText(t.theirs)}</span>
      </p>
      <Waage mine={t.mine} theirs={t.theirs} />
      <p aria-live="polite">
        {t.myReady ? 'Du bist bereit.' : 'Du bist noch nicht bereit.'} {t.theirReady ? `${t.partner.name} ist bereit.` : `${t.partner.name} ist noch nicht bereit.`} Jede Änderung setzt beide Bestätigungen zurück.
      </p>
      <div className="kzl-kreis-zeile">
        <KnsButton variant="primary" disabled={t.myReady || t.mine.length === 0 || t.theirs.length === 0} onClick={onConfirm}>
          Bereit
        </KnsButton>
        <KnsButton onClick={onCancel}>Tausch abbrechen</KnsButton>
        <KnsButton onClick={() => onReport(t.partner.id)} aria-label={`${t.partner.name} melden`}>Melden</KnsButton>
      </div>
    </div>
  );
}

export interface TauschReviewProps {
  view: TradeView;
  onConfirm: () => void;
  onCancel: () => void;
  onClose: () => void;
}

/** Zweites Prüffenster: nichts mehr ändern, nur endgültig bestätigen oder abbrechen. */
export function TauschReview({ view, onConfirm, onCancel, onClose }: TauschReviewProps) {
  const t = view.trade;
  if (!t) return null;
  return (
    <KnsDialog title="Tausch prüfen" onClose={onClose} size="m" data-tausch="review">
      <div className="kzl-kreis">
        <p className="kzl-kreis-hinweis">Du gibst: {linesText(t.mine)}</p>
        <p className="kzl-kreis-hinweis">Du bekommst von {t.partner.name}: {linesText(t.theirs)}</p>
        <Waage mine={t.mine} theirs={t.theirs} />
        <p aria-live="polite">
          {t.myFinal ? 'Du hast bestätigt.' : 'Noch nicht bestätigt.'} {t.theirFinal ? `${t.partner.name} hat bestätigt.` : `${t.partner.name} hat noch nicht bestätigt.`} Hier kann nichts mehr geändert werden.
        </p>
        <div className="kzl-kreis-zeile">
          <KnsButton variant="primary" disabled={t.myFinal} onClick={onConfirm}>Tausch abschließen</KnsButton>
          <KnsButton onClick={onCancel}>Tausch abbrechen</KnsButton>
        </div>
      </div>
    </KnsDialog>
  );
}
