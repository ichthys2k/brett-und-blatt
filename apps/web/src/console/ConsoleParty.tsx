import { PARTY_MAX_MEMBERS, type PartyMember } from '@brett-und-blatt/online';
import { parsePlayerFigure } from '@brett-und-blatt/engine';
import { canUseWebGL, figure3dQuality } from '@brett-und-blatt/figur3d/light';
import { KnsActionRow, KnsBanner, KnsPage, KnsSection, PlayerFigure } from '@brett-und-blatt/ui';
import { lazy, Suspense, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { motionAllowed } from '../lib/motionAllowed';
import { party, usePartyState } from '../lib/party';
import { paths } from '../lib/router';
import { ConsoleFrame } from './ConsoleFrame';
import { ConsoleEmojiKeypad } from './ConsoleCodeEntry';

const FigureStage = lazy(() => import('@brett-und-blatt/figur3d'));

/*
 * Party-Bühne (#1878): die Mitglieder groß nebeneinander wie in einer Heldenauswahl, darunter Sprache und der Weg ins
 * Spiel. Dieselbe Party wie in der Leiste (`lib/party.ts`); die Bühne ist nur eine zweite Ansicht auf sie.
 */
export function ConsoleParty() {
  const state = usePartyState();
  const view = state.view;
  const [busy, setBusy] = useState(false);
  const [joining, setJoining] = useState(false);
  const amLeader = view !== null && view.you === view.leader;
  const inParty = state.code !== null && view !== null;
  const slots = Array.from({ length: PARTY_MAX_MEMBERS }, (_, i) => view?.members[i] ?? null);
  const stage3d = motionAllowed() && canUseWebGL();

  const create = async () => {
    setBusy(true);
    try {
      await party.create();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConsoleFrame tab="together">
      <KnsPage title={`👥 ${t('party.stageTitle')}`} subtitle={t('party.stageSub')}>
        {state.error && <KnsBanner tone="warning">{state.error}</KnsBanner>}
        {state.voice.error && <KnsBanner tone="warning">{state.voice.error}</KnsBanner>}
        {view?.quiet && <KnsBanner tone="info">{t('party.quietNow')}</KnsBanner>}
        {inParty ? (
          <>
            <ol className="bub-party-stage" aria-label={t('party.members', { n: view.members.length, max: PARTY_MAX_MEMBERS })}>
              {slots.map((m, i) => (
                <li key={m?.id ?? `frei-${i}`} className="bub-party-slot" data-speaking={m && state.voice.speaking.includes(m.id) ? '' : undefined} data-free={m ? undefined : ''}>
                  {m ? <Hero member={m} you={view.you} speaking={state.voice.speaking.includes(m.id)} stage3d={stage3d} /> : <span className="bub-party-free">{t('party.free')}</span>}
                </li>
              ))}
            </ol>
            <KnsSection title={t('party.code')} hint={t('party.invite')}>
              <p className="bub-party-code bub-roomcode">{state.code}</p>
            </KnsSection>
            <KnsSection title={t('party.voice')} hint={t('party.voiceHint')}>
              {!state.voice.joined ? (
                <KnsActionRow label={t('voice.join')} action="→" variant="primary" onAction={() => party.joinVoice()} />
              ) : (
                <>
                  <KnsActionRow label={state.voice.muted ? t('voice.unmute') : t('voice.mute')} action="→" onAction={() => party.setMuted(!state.voice.muted)} />
                  <KnsActionRow label={t('voice.leave')} action="→" onAction={() => party.leaveVoice()} />
                </>
              )}
            </KnsSection>
            {amLeader && (
              <KnsSection hint={view.room ? t('party.inRoom') : t('party.playTogetherHint')}>
                {view.room ? (
                  <KnsActionRow label={t('party.toStage')} action="→" onAction={() => party.stage()} />
                ) : (
                  <KnsActionRow
                    label={t('party.playTogether')}
                    action="→"
                    variant="primary"
                    disabled={busy}
                    onAction={() => {
                      setBusy(true);
                      void party.go().finally(() => setBusy(false));
                    }}
                  />
                )}
              </KnsSection>
            )}
            {amLeader && (
              <KnsSection hint={t('party.quietHint')}>
                <KnsActionRow label={view.quiet ? t('party.quietOff') : t('party.quietOn')} action="→" onAction={() => party.setQuiet(!view.quiet)} />
              </KnsSection>
            )}
            <KnsSection>
              <KnsActionRow label={t('party.leave')} action="→" variant="danger" onAction={() => party.leave()} />
            </KnsSection>
          </>
        ) : (
          <KnsSection hint={t('party.noneHint', { max: PARTY_MAX_MEMBERS })}>
            <KnsActionRow label={busy ? t('party.creating') : t('party.create')} action="→" variant="primary" disabled={busy} onAction={() => void create()} />
            {!joining ? <KnsActionRow label={t('party.join')} action="⌨" onAction={() => setJoining(true)} /> : <ConsoleEmojiKeypad onComplete={(code) => party.join(code)} />}
          </KnsSection>
        )}
      </KnsPage>
    </ConsoleFrame>
  );
}

function Hero({ member, you, speaking, stage3d }: { member: PartyMember; you: string; speaking: boolean; stage3d: boolean }) {
  const spec = member.figure ? parsePlayerFigure(member.figure) : null;
  const label = t('party.figureOf', { name: member.name });
  return (
    <>
      <div className="bub-party-hero" aria-hidden={spec ? undefined : true}>
        {spec ? (
          stage3d ? (
            <Suspense fallback={<PlayerFigure spec={spec} size={120} label={label} />}>
              <FigureStage spec={spec} quality={figure3dQuality()} label={label} clip={speaking ? 'winken' : 'stehen'} className="bub-party-3d" />
            </Suspense>
          ) : (
            <PlayerFigure spec={spec} size={120} label={label} />
          )
        ) : (
          <span className="bub-party-portrait">
            <Avatar value={member.avatar} large />
          </span>
        )}
      </div>
      <span className="bub-party-name">
        {member.name}
        {member.id === you ? ` (${t('party.you')})` : ''}
        {member.leader ? ` · ${t('party.leader')}` : ''}
      </span>
      <span className="bub-party-status">
        {!member.connected ? t('party.offline') : speaking ? `🔊 ${t('party.speaking')}` : member.voiceMuted ? '🔇' : member.voice ? '🎙' : ''}
      </span>
    </>
  );
}
