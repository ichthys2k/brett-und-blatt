import { PARTY_MAX_MEMBERS } from '@brett-und-blatt/online';
import { askConfirm, KnsActionRow, KnsBanner, KnsButton, KnsDialog, KnsSection } from '@brett-und-blatt/ui';
import { useState, useSyncExternalStore } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { GAME_SERVER } from '../lib/online';
import { party, usePartyState } from '../lib/party';
import { partyOffer, usePartyOffer } from '../lib/partyOffer';
import { isNewcomer } from '../lib/newcomer';
import { navigate, paths, useRoute } from '../lib/router';
import { ConsoleEmojiKeypad } from './ConsoleCodeEntry';
import { ConsolePinRoomRow } from './lobby/LobbyRows';
import { PartyInvite } from './PartyInvite';
import { PartyMitkommen } from './stadt/PartyMitkommen';

/*
 * Party-Leiste (#1876): ein kleines Feld, das in jedem Bildschirm am selben Platz sitzt und die Party zeigt, solange
 * man in einer ist. Es öffnet das Party-Fenster mit Code, Mitgliedern, Sprache und dem gemeinsamen Spielwechsel.
 * Die Party selbst liegt in `lib/party.ts` über dem Router, deshalb reißt nichts ab, wenn man das Spiel wechselt.
 */

/** Bildschirme für Fernseher und Beamer, Einbettungen und Schauseiten: dort stört die Leiste. */
const HIDDEN_ON = new Set(['display', 'tournamentBeamer', 'tournamentEmbed', 'seriesEmbed', 'demo', 'gallery', 'abbauProbe', 'dig', 'hillFactory']);

/**
 * 3D-Welten (G1 #1966): Dort zeigt das Leuteband oben rechts die Party; die Pille unten links lag über dem Bewegen-Stick
 * (Befund G0). Fenster und Einladung bleiben, das Leuteband öffnet das Fenster über `openPartyDialog`. Im Welt-Editor lag die
 * Pille auf der Minikarte, dort steht „Party“ im Menü (in der Vorschau läge sie auf dem Bewegen-Stick).
 */
export const PARTY_IN_PEOPLE_BAND = new Set(['world', 'obstacleRace', 'figurenzauber', 'movementLab', 'minigolf', 'playground', 'mutschelbachBau', 'mutschelbachKenney']);

let dialogOpen = false;
const dialogListeners = new Set<() => void>();
function setDialogOpen(next: boolean): void {
  dialogOpen = next;
  for (const listener of dialogListeners) listener();
}
/** Öffnet das Party-Fenster von außen (Leuteband der Welten). */
export function openPartyDialog(): void {
  setDialogOpen(true);
}
function usePartyDialogOpen(): [boolean, (next: boolean) => void] {
  const open = useSyncExternalStore(
    (listener) => {
      dialogListeners.add(listener);
      return () => dialogListeners.delete(listener);
    },
    () => dialogOpen,
    () => false,
  );
  return [open, setDialogOpen];
}

export function PartyBar() {
  const state = usePartyState();
  const route = useRoute();
  const [open, setOpen] = usePartyDialogOpen();
  const offer = usePartyOffer();
  if (!GAME_SERVER || HIDDEN_ON.has(route.name)) return null;
  const members = state.view?.members ?? [];
  const speaking = state.voice.speaking;
  const inParty = state.status === 'open' || (state.status === 'connecting' && state.code !== null);
  // Beim ersten Besuch verdeckte die Pille Start und Spieleliste; wer in einer Party ist, sieht sie immer.
  const pill = !PARTY_IN_PEOPLE_BAND.has(route.name) && (inParty || !((route.name === 'menu' || route.name === 'home') && isNewcomer()));
  return (
    <>
      {pill && (
      <button type="button" className="bub-party-pill" aria-label={t('party.pillOpen')} onClick={() => setOpen(true)} data-in-party={inParty ? '' : undefined}>
        <span aria-hidden="true">👥</span>
        {inParty ? (
          <span className="bub-party-pill-members">
            {members.map((m) => (
              <span key={m.id} className="bub-party-dot" data-speaking={speaking.includes(m.id) ? '' : undefined} data-off={m.connected ? undefined : ''} aria-hidden="true">
                <Avatar value={m.avatar} own={m.id === state.view?.you} figure={m.figure} />
              </span>
            ))}
            <span aria-hidden="true">{state.voice.joined ? (state.voice.muted ? '🔇' : '🎙') : ''}</span>
          </span>
        ) : (
          <span>{t('party.pill')}</span>
        )}
      </button>
      )}
      {open && <PartyDialog onClose={() => setOpen(false)} />}
      <PartyMitkommen />
      {state.voiceResumed && (
        <KnsBanner
          floating
          tone="warning"
          onClose={() => party.dismissVoiceResumed()}
          action={<KnsButton onClick={() => party.leaveVoice()}>{t('voice.leave')}</KnsButton>}
        >
          <p>{t(state.voice.muted ? 'party.voiceResumedMuted' : 'party.voiceResumed')}</p>
        </KnsBanner>
      )}
      {offer && !inParty && (
        <KnsDialog
          title={t('party.offerTitle')}
          size="s"
          onClose={() => partyOffer.clear()}
          actions={
            <>
              <KnsButton
                variant="primary"
                onClick={() => {
                  party.join(offer);
                  partyOffer.clear();
                }}
              >
                {t('party.offerYes')}
              </KnsButton>
              <KnsButton onClick={() => partyOffer.clear()}>{t('party.offerNo')}</KnsButton>
            </>
          }
        >
          <p>{t('party.offerText')}</p>
        </KnsDialog>
      )}
    </>
  );
}

function PartyDialog({ onClose }: { onClose: () => void }) {
  const state = usePartyState();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [joining, setJoining] = useState(false);
  const [sharing, setSharing] = useState(false);
  const view = state.view;
  const inParty = state.code !== null && state.status !== 'gone' && state.status !== 'full' && state.status !== 'kicked';
  const amLeader = view !== null && view.you === view.leader;

  const create = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await party.create();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const leave = async () => {
    if (await askConfirm(t('party.leaveConfirm'))) party.leave();
  };
  const go = async () => {
    setBusy(true);
    try {
      await party.go();
      onClose();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (!inParty) {
    return (
      <KnsDialog title={`👥 ${t('party.title')}`} size="m" onClose={onClose}>
        {(state.status === 'gone' || state.status === 'full' || state.status === 'kicked') && (
          <KnsBanner tone="warning">{state.status === 'gone' ? t('party.gone') : state.status === 'full' ? t('party.full') : t('party.kicked')}</KnsBanner>
        )}
        {failed && <KnsBanner tone="warning">{t('party.createFailed')}</KnsBanner>}
        <KnsSection hint={t('party.noneHint', { max: PARTY_MAX_MEMBERS })}>
          <KnsActionRow label={busy ? t('party.creating') : t('party.create')} action="→" variant="primary" disabled={busy} onAction={() => void create()} />
          {!joining ? (
            <KnsActionRow label={t('party.join')} action="⌨" onAction={() => setJoining(true)} />
          ) : (
            <>
              <p className="kns-row-hint">{t('party.joinHint')}</p>
              <ConsoleEmojiKeypad onComplete={(code) => party.join(code)} />
            </>
          )}
        </KnsSection>
      </KnsDialog>
    );
  }

  const voice = state.voice;
  return (
    <KnsDialog title={`👥 ${t('party.title')}`} size="m" onClose={onClose}>
      {state.status === 'connecting' && <KnsBanner tone="info">{t('party.connecting')}</KnsBanner>}
      {state.error && <KnsBanner tone="warning">{state.error}</KnsBanner>}
      {voice.error && <KnsBanner tone="warning">{voice.error}</KnsBanner>}
      {view?.silent ? (
        <KnsBanner tone="info" title={t('party.silentNow')}>
          {t('party.silentHint')}
        </KnsBanner>
      ) : (
        view?.quiet && <KnsBanner tone="info">{t('party.quietNow')}</KnsBanner>
      )}
      <KnsSection>
        <KnsActionRow
          label={t('party.stage')}
          action="→"
          onAction={() => {
            navigate(paths.party);
            onClose();
          }}
        />
      </KnsSection>
      <KnsSection title={t('party.code')} hint={t('party.codeHint')}>
        <p className="bub-party-code bub-roomcode" aria-label={t('party.code')}>
          {state.code}
        </p>
        <KnsActionRow label={t('party.shareLink')} action="🔗" onAction={() => setSharing(true)} />
      </KnsSection>
      {sharing && state.code && <PartyInvite code={state.code} onClose={() => setSharing(false)} />}
      {amLeader && state.code && (view?.members.length ?? 0) < PARTY_MAX_MEMBERS && (
        <KnsSection>
          <ConsolePinRoomRow code={state.code} kind="party" />
        </KnsSection>
      )}
      {!view?.silent && (
        <KnsSection title={t('party.voice')} hint={t('party.voiceHint')}>
          {!voice.joined ? (
            <KnsActionRow label={t('voice.join')} action="→" variant="primary" onAction={() => party.joinVoice()} />
          ) : (
            <>
              <KnsActionRow label={voice.muted ? t('voice.unmute') : t('voice.mute')} action="→" onAction={() => party.setMuted(!voice.muted)} />
              <KnsActionRow label={t('voice.leave')} action="→" onAction={() => party.leaveVoice()} />
            </>
          )}
        </KnsSection>
      )}
      {view && (
        <KnsSection title={t('party.members', { n: view.members.length, max: PARTY_MAX_MEMBERS })}>
          <ul className="bub-party-members">
            {view.members.map((m) => {
              const mine = m.id === view.you;
              const silenced = voice.silenced.includes(m.id);
              return (
                <li key={m.id} className="bub-party-member" data-speaking={voice.speaking.includes(m.id) ? '' : undefined}>
                  <span className="bub-party-face" aria-hidden="true">
                    <Avatar value={m.avatar} own={mine} figure={m.figure} />
                  </span>
                  <span className="bub-party-name">
                    {m.name}
                    {mine ? ` (${t('party.you')})` : ''}
                    {m.leader ? ` · ${t('party.leader')}` : ''}
                    {!m.connected ? ` · ${t('party.offline')}` : ''}
                    {voice.speaking.includes(m.id) ? ` · 🔊 ${t('party.speaking')}` : m.voice ? ' · 🎙' : ''}
                    {m.voiceMuted ? ' · 🔇' : ''}
                  </span>
                  {!mine && (
                    <span className="bub-party-actions">
                      {m.voice && (
                        <KnsButton variant="quiet" onClick={() => party.silence(m.id, !silenced)}>
                          {silenced ? t('voice.unsilence') : t('voice.silence')}
                        </KnsButton>
                      )}
                      {voice.joined && m.voice && (
                        <KnsButton
                          variant="quiet"
                          onClick={async () => {
                            if (await askConfirm(t('voice.reportConfirm', { name: m.name }))) party.report(m.id);
                          }}
                        >
                          {t('voice.report')}
                        </KnsButton>
                      )}
                      {amLeader && m.voiceMuted && (
                        <KnsButton variant="quiet" onClick={() => party.release(m.id)}>
                          {t('voice.release')}
                        </KnsButton>
                      )}
                      {amLeader && (
                        <KnsButton variant="quiet" onClick={() => party.kick(m.id)}>
                          {t('party.kick')}
                        </KnsButton>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </KnsSection>
      )}
      {amLeader && view && (
        <KnsSection hint={view.room ? t('party.inRoom') : t('party.playTogetherHint')}>
          {view.room ? (
            <KnsActionRow label={t('party.toStage')} action="→" onAction={() => party.stage()} />
          ) : (
            <KnsActionRow label={t('party.playTogether')} action="→" variant="primary" disabled={busy} onAction={() => void go()} />
          )}
        </KnsSection>
      )}
      {amLeader && !view?.silent && (
        <KnsSection hint={t('party.quietHint')}>
          <KnsActionRow label={view?.quiet ? t('party.quietOff') : t('party.quietOn')} action="→" onAction={() => party.setQuiet(!view?.quiet)} />
        </KnsSection>
      )}
      <KnsSection>
        <KnsActionRow label={t('party.leave')} action="→" variant="danger" onAction={() => void leave()} />
      </KnsSection>
    </KnsDialog>
  );
}
