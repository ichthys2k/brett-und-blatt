import { activePastry, pastryText, type Pastry } from '@brett-und-blatt/brezelbach';
import { KnsBanner, KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { openBrezelbachAt } from '../lib/brezelbachJump';
import { useBrezelbach } from '../lib/brezelbachStore';
import { heraldPopupDue, heraldToday, loadHeraldSeen, saveHeraldSeen, type HeraldToday } from '../lib/heraldToday';
import { sound } from '../lib/sound';
import { useBrezelbachAllowed } from '../lib/useBrezelbachAllowed';
import { useSeasonEvent } from '../lib/useSeasonEvent';
import { residentArt } from './brezelbach/art';

/*
 * Der Ausrufer auf dem Startbildschirm (#1430): eine Karte mit dem Tagesauftrag und seinem Fortschritt, beim ersten
 * Start des Tages zusätzlich ein Fenster mit Glocke. Fehlt, solange der Ausrufer in Brezelbach nicht freigeschaltet
 * ist oder eine Klasse Brezelbach abgeschaltet hat (#856). Die Festbrezel bucht die Partie selbst (`brezelbachReward.ts`).
 */

function progressText(today: HeraldToday, pastry: Pastry): string {
  if (today.paid) return pastryText('Erledigt – die Festmutscheln liegen im Vorrat. ✅', pastry);
  if (today.progress.complete) return 'Geschafft! ✅';
  return `${today.progress.done} von ${today.progress.need}`;
}

export function HeraldCard() {
  const allowed = useBrezelbachAllowed();
  const season = useSeasonEvent();
  const state = useBrezelbach();
  const today = allowed ? heraldToday(state, Date.now(), season) : null;
  const [popup, setPopup] = useState(false);

  const due = today !== null && heraldPopupDue(today, loadHeraldSeen());
  const day = today?.day;
  useEffect(() => {
    if (!due || !day) return;
    saveHeraldSeen(day);
    setPopup(true);
    sound.play('nh-herold');
  }, [due, day]);

  if (!today) return null;
  const close = () => {
    setPopup(false);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-kns-id="herald-card"]')?.focus({ preventScroll: true }));
  };
  const toHerald = () => {
    setPopup(false);
    openBrezelbachAt('herald');
  };
  const done = today.paid || today.progress.complete;

  return (
    <>
      <KnsBanner
        className="kns-herald-card"
        tone={done ? 'success' : 'info'}
        title={<>📯 Der Ausrufer – Tagesauftrag</>}
        action={
          <KnsButton data-kns-id="herald-card" onClick={() => openBrezelbachAt('herald')}>
            Zum Ausrufer
          </KnsButton>
        }
      >
        <p className="kns-herald-card-task">
          {today.order.task} <strong>{progressText(today, activePastry(state))}</strong>
        </p>
      </KnsBanner>
      {popup && (
        <KnsDialog
          title="Hört, hört!"
          size="s"
          onClose={close}
          actions={
            <>
              <KnsButton onClick={toHerald}>Nach Mutschelland</KnsButton>
              <KnsButton variant="primary" data-bub-autofocus="" onClick={close}>
                Los geht’s
              </KnsButton>
            </>
          }
        >
          <div className="kns-herald-popup">
            <span className="kns-herald-popup-art" aria-hidden="true">
              {residentArt('herald', '📯')}
            </span>
            <div className="kns-herald-popup-text">
              <p>„{today.order.text}“</p>
              <p className="kns-herald-popup-task">
                Tagesauftrag: {today.order.task} <strong>{progressText(today, activePastry(state))}</strong>
              </p>
            </div>
          </div>
        </KnsDialog>
      )}
    </>
  );
}
