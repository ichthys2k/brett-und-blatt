import { KnsButton, KnsGrid, KnsTile } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { enterKlassenstadt, klassenFuerStadt } from '../../lib/klassenstadt';
import { navigate, paths } from '../../lib/router';
import { useGameShots } from '../../lib/gameShots';
import { LOBBY_WORLD_ID } from '../../lib/worlds';

/**
 * Einstieg in die Stadt Mutschelbach (Refs #2161, Paket D1): auffälliges Feld ganz oben unter „Spielen“ und auf „Start“.
 * Es nutzt die Maße des Weiterspielen-Felds (`kns-resume`), damit Controller-Navigation und Hochformat dieselben bleiben;
 * der Knopf trägt eine feste Kennung für die Fokus-Wiederherstellung.
 */
/**
 * Klassenstadt: Wer zu einer Klasse gehört, sieht unter dem Einstieg „Zu deiner Klassenstadt“ (immer derselbe Ort, nur für
 * Mitglieder). Mehrere Klassen: eine Karte je Klasse, nebeneinander. Die öffentliche Stadt bleibt daneben wählbar.
 */
export function KlassenstadtKnoepfe({ idPrefix, onError }: { idPrefix: string; onError?: (text: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const classes = klassenFuerStadt();
  if (classes.length === 0) return null;
  const go = (code: string) => {
    setBusy(code);
    enterKlassenstadt(code)
      .then((room) => navigate(paths.worldRoom(LOBBY_WORLD_ID, room)))
      .catch((error: unknown) => {
        setBusy(null);
        onError?.(error instanceof Error ? error.message : 'Die Klassenstadt ließ sich nicht öffnen.');
      });
  };
  if (classes.length === 1) {
    const only = classes[0];
    return (
      <KnsButton data-kns-id={`${idPrefix}:klassenstadt:${only.code}`} disabled={busy !== null} onClick={() => go(only.code)}>
        Zu deiner Klassenstadt
      </KnsButton>
    );
  }
  return (
    <KnsGrid className="kns-stadt-karten" label="Deine Klassenstädte">
      {classes.map((c) => (
        <li key={c.code}>
          <KnsTile
            art="🏫"
            title={c.name}
            meta="Klassenstadt"
            aria-label={`Zu deiner Klassenstadt: ${c.name}`}
            data-kns-id={`${idPrefix}:klassenstadt:${c.code}`}
            {...{ disabled: busy !== null }}
            onActivate={() => go(c.code)}
          />
        </li>
      ))}
    </KnsGrid>
  );
}

export function StadtEinstieg({ idPrefix, autoFocus = false }: { idPrefix: string; autoFocus?: boolean }) {
  const image = useGameShots(LOBBY_WORLD_ID)[0]?.src;
  return (
    <section className="kns-resume kns-stadt-einstieg" data-stadt="" aria-label="Mutschelbach: Stadt und Treffpunkt">
      <span className="kns-resume-art" aria-hidden="true">
        {image ? <img src={image} alt="" loading="lazy" decoding="async" style={{ borderRadius: 8 }} /> : '🏘'}
      </span>
      <div className="kns-resume-text">
        <p className="kns-resume-kicker">Neu: Hier geht alles los</p>
        <p className="kns-resume-name">Mutschelbach: Stadt und Treffpunkt</p>
        <p className="kns-stadt-einstieg-text">Lauf durch die Stadt, setz dich an einen Tisch oder geh durch ein Portal.</p>
      </div>
      <div className="kns-resume-actions">
        <KnsButton variant="primary" data-kns-id={`${idPrefix}:stadt`} {...(autoFocus ? { 'data-kns-autofocus': '' } : {})} onClick={() => navigate(paths.world(LOBBY_WORLD_ID))}>
          In die Stadt
        </KnsButton>
        <KlassenstadtKnoepfe idPrefix={idPrefix} />
      </div>
    </section>
  );
}
