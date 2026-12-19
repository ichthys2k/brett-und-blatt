import { KnsButton } from '@brett-und-blatt/ui';
import type { ChestView } from '@brett-und-blatt/online';
import { useState } from 'react';
import { ITEM_NAMES, type ItemKey } from '../kreislauf';

/*
 * Verlauf und Leitung der Kreiskiste (Item-System B, #2040). Nur feste Bausteine: Sätze entstehen hier aus Art des Schritts,
 * Gegenstand, Zahl und dem gewählten Namen des Mitglieds – nie Freitext. Die Leitung sieht zusätzlich Sperre, Rollen,
 * Schalter und „gleichmäßig aufteilen“.
 */

export interface KreisKistePanelProps {
  view: ChestView;
  members: readonly { id: string; name: string }[];
  ownId: string;
  onConfig: (config: Partial<ChestView['config']>) => void;
  onRole: (member: string, role: 'put' | 'take') => void;
  onSplit: (slot: number) => void;
}

const nameOf = (item: string | undefined) => (item ? (ITEM_NAMES[item as ItemKey] ?? item) : '');
const LIMITS: readonly (number | null)[] = [null, 20, 50, 100];

/** Ein Satz aus festen Bausteinen für einen Verlaufseintrag. */
export function logLine(entry: ChestView['log'][number], nameOfMember: (id: string) => string): string {
  const who = entry.name;
  switch (entry.kind) {
    case 'put':
      return `${who} legt ${entry.count}× ${nameOf(entry.item)} ein`;
    case 'take':
      return `${who} nimmt ${entry.count}× ${nameOf(entry.item)} heraus`;
    case 'split':
      return `${who} teilt ${entry.count}× ${nameOf(entry.item)} gleichmäßig auf`;
    case 'role':
      return `${who} erlaubt ${nameOfMember(entry.target ?? '')} ${entry.role === 'take' ? 'Einlegen und Entnehmen' : 'nur Einlegen'}`;
    case 'lock':
      return `${who} ${entry.on ? 'sperrt die Kiste' : 'öffnet die Kiste wieder'}`;
    default:
      return `${who} ändert eine Einstellung`;
  }
}

export function KreisKistePanel({ view, members, ownId, onConfig, onRole, onSplit }: KreisKistePanelProps) {
  const [slot, setSlot] = useState<number | null>(null);
  const nameOfMember = (id: string) => (id === ownId ? 'dir' : (members.find((m) => m.id === id)?.name ?? 'jemandem'));
  const filled = view.slots.map((s, i) => ({ s, i })).filter((x) => x.s !== null);
  const cfg = view.config;
  return (
    <div className="kzl-kreis" data-kreis-kiste="">
      {view.config.locked && !view.you.host && <p className="kzl-kreis-hinweis">Die Leitung hat die Kiste gesperrt. Du kannst zusehen.</p>}
      {!view.you.take && !view.config.locked && <p className="kzl-kreis-hinweis">Du darfst hier einlegen, aber nichts herausnehmen.</p>}
      <h3 className="kzl-kreis-titel">Verlauf</h3>
      <ul className="kzl-kreis-verlauf" aria-label="Verlauf der Kreiskiste">
        {view.log.length === 0 && <li>Noch nichts passiert.</li>}
        {[...view.log].reverse().slice(0, 8).map((e, i) => (
          <li key={`${e.at}-${i}`}>{logLine(e, nameOfMember)}</li>
        ))}
      </ul>
      {view.you.host && (
        <div className="kzl-kreis-leitung" role="group" aria-label="Leitung">
          <h3 className="kzl-kreis-titel">Leitung</h3>
          <div className="kzl-kreis-zeile">
            <KnsButton aria-pressed={cfg.locked} onClick={() => onConfig({ locked: !cfg.locked })}>
              {cfg.locked ? 'Kiste öffnen' : 'Kiste sperren'}
            </KnsButton>
            <KnsButton aria-pressed={cfg.dropbox} onClick={() => onConfig({ dropbox: !cfg.dropbox })}>
              Einwurfkiste: {cfg.dropbox ? 'an' : 'aus'}
            </KnsButton>
            <KnsButton aria-pressed={cfg.newcomerPutOnly} onClick={() => onConfig({ newcomerPutOnly: !cfg.newcomerPutOnly })}>
              Neue nur einlegen: {cfg.newcomerPutOnly ? 'an' : 'aus'}
            </KnsButton>
            <KnsButton onClick={() => onConfig({ takeLimitPerHour: LIMITS[(LIMITS.indexOf(cfg.takeLimitPerHour) + 1) % LIMITS.length] ?? null })}>
              Entnahme je Stunde: {cfg.takeLimitPerHour === null ? 'ohne Grenze' : `höchstens ${cfg.takeLimitPerHour}`}
            </KnsButton>
          </div>
          <h4 className="kzl-kreis-titel">Wer darf herausnehmen?</h4>
          <ul className="kzl-kreis-rollen">
            {members.filter((m) => m.id !== ownId).map((m) => {
              const role = view.roles[m.id] ?? cfg.defaultRole;
              return (
                <li key={m.id}>
                  <span>{m.name}</span>
                  <KnsButton aria-pressed={role === 'take'} onClick={() => onRole(m.id, role === 'take' ? 'put' : 'take')}>
                    {role === 'take' ? 'Darf entnehmen' : 'Nur einlegen'}
                  </KnsButton>
                </li>
              );
            })}
          </ul>
          <h4 className="kzl-kreis-titel">Gleichmäßig aufteilen</h4>
          <div className="kzl-kreis-zeile">
            <select aria-label="Stapel zum Aufteilen" value={slot ?? ''} onChange={(e) => setSlot(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">Stapel wählen</option>
              {filled.map(({ s, i }) => (
                <option key={i} value={i}>
                  {s!.count}× {nameOf(s!.item)}
                </option>
              ))}
            </select>
            <KnsButton variant="primary" disabled={slot === null} onClick={() => slot !== null && onSplit(slot)}>
              Aufteilen
            </KnsButton>
          </div>
        </div>
      )}
    </div>
  );
}
