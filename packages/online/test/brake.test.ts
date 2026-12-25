import { describe, expect, it } from 'vitest';
import { BRAKE_DAY_MS, BRAKE_GLOBAL_FLOOR, BRAKE_GLOBAL_RULES, BRAKE_HOUR_MS, BRAKE_MINUTE_MS, BRAKE_RULES, brakeCount, brakeGlobalApplies, brakeHourCount, brakeWait, senderKey, type BrakeRule, type BrakeState } from '../src/brake';

function countTimes(n: number, at: (i: number) => number, start: BrakeState | null = null): BrakeState | null {
  let state = start;
  for (let i = 0; i < n; i++) state = brakeCount(state, at(i));
  return state;
}

describe('Gemeinsame Bremse (#321)', () => {
  const rule: BrakeRule = { perMinute: 5, perHour: 12 };

  it('ist frei für unbekannte Absender', () => {
    expect(brakeWait(null, rule, 0)).toBe(0);
  });

  it('sperrt nach der Minutengrenze bis zum Ende der Minute', () => {
    const state = countTimes(5, () => 1000);
    expect(brakeWait(countTimes(4, () => 1000), rule, 1000)).toBe(0);
    expect(brakeWait(state, rule, 1000)).toBe(60);
    expect(brakeWait(state, rule, 1000 + BRAKE_MINUTE_MS - 1)).toBe(1);
    expect(brakeWait(state, rule, 1000 + BRAKE_MINUTE_MS)).toBe(0);
  });

  it('beginnt die Minute neu, behält aber die Stunde', () => {
    const state = countTimes(5, () => 0);
    const next = brakeCount(state, BRAKE_MINUTE_MS);
    expect(next).toMatchObject({ minuteSince: BRAKE_MINUTE_MS, minuteCount: 1, hourSince: 0, hourCount: 6 });
  });

  it('sperrt nach der Stundengrenze bis zum Ende der Stunde, auch wenn jede Minute frei wäre', () => {
    // Je Minute vier Versuche, nie an der Minutengrenze: Nach drei Minuten ist die Stunde voll.
    const state = countTimes(12, (i) => Math.floor(i / 4) * BRAKE_MINUTE_MS);
    const now = 10 * BRAKE_MINUTE_MS;
    expect(brakeWait(state, rule, now)).toBe((BRAKE_HOUR_MS - now) / 1000);
    expect(brakeWait(state, rule, BRAKE_HOUR_MS)).toBe(0);
    expect(brakeCount(state, BRAKE_HOUR_MS)).toMatchObject({ minuteSince: BRAKE_HOUR_MS, minuteCount: 1, hourSince: BRAKE_HOUR_MS, hourCount: 1 });
  });

  it('bremst ungezieltes Raten von Raumcodes auch über den Tag (SRV-B-08)', () => {
    const rule = BRAKE_RULES.room;
    expect(rule.perDay).toBeDefined();
    // Jede Stunde knapp unter der Stundengrenze, gleichmäßig über die Minuten verteilt.
    const perHour = rule.perHour - 1;
    const state = countTimes(rule.perDay!, (i) => Math.floor(i / perHour) * BRAKE_HOUR_MS + (i % perHour) * Math.ceil(BRAKE_MINUTE_MS / rule.perMinute));
    const now = Math.ceil(rule.perDay! / perHour) * BRAKE_HOUR_MS;
    expect(brakeWait(state, rule, now)).toBe((BRAKE_DAY_MS - now) / 1000);
    expect(brakeWait(state, rule, BRAKE_DAY_MS)).toBe(0);
    // Ältere Zustände ohne Tagesfenster gelten als frei und beginnen es neu.
    const old: BrakeState = { minuteSince: 0, minuteCount: 1, hourSince: 0, hourCount: 1 };
    expect(brakeWait(old, rule, 1000)).toBe(0);
    expect(brakeCount(old, 1000)).toMatchObject({ daySince: 1000, dayCount: 1 });
  });

  it('lässt eine Schulklasse hinter einer Adresse spielen', () => {
    // 30 Kinder, jedes vertippt sich beim Raumcode einmal, verteilt über zwei Minuten.
    const rooms = countTimes(30, (i) => Math.floor(i / 15) * BRAKE_MINUTE_MS);
    expect(brakeWait(rooms, BRAKE_RULES.room, 2 * BRAKE_MINUTE_MS)).toBe(0);
    // 15 Paare legen in derselben Minute je einen Raum an, später alle 30 Kinder einzeln in derselben Minute,
    // und das dreimal in der Stunde: Jedes Anlegen muss durchgehen.
    const times = [...Array<number>(15).fill(0), ...[5, 20, 40].flatMap((m) => Array<number>(30).fill(m * BRAKE_MINUTE_MS))];
    let created: BrakeState | null = null;
    for (const t of times) {
      expect(brakeWait(created, BRAKE_RULES.createRoom, t)).toBe(0);
      created = brakeCount(created, t);
    }
  });

  it('hält die Spielercodes bei höchstens 60 Fehlversuchen je Stunde (#112)', () => {
    expect(BRAKE_RULES.code.perHour).toBe(60);
  });

  it('bremst TURN-Abrufe (Audit SRV-B-09): eine Klasse kommt durch, kein Dauerbezug', () => {
    expect(BRAKE_RULES.ice.perMinute).toBeGreaterThanOrEqual(40);
    expect(BRAKE_RULES.ice.perHour).toBeLessThanOrEqual(500);
    const rule = BRAKE_RULES.ice;
    expect(brakeWait(countTimes(rule.perMinute - 1, () => 1000), rule, 1000)).toBe(0);
    expect(brakeWait(countTimes(rule.perMinute, () => 1000), rule, 1000)).toBeGreaterThan(0);
  });

  it('Welt-Kisten und Schlösser haben eigene Grenzen: eine Klasse kommt durch, Masse nicht', () => {
    expect(BRAKE_RULES.worldBox.perHour).toBeLessThan(BRAKE_RULES.upload.perHour / 10);
    expect(BRAKE_RULES.worldBox.perMinute).toBeGreaterThanOrEqual(40);
    expect(BRAKE_GLOBAL_RULES.worldBox).toBeDefined();
    // 40 Klassenausweise auf einmal, danach jedes Kind ein eigenes Schloss.
    expect(BRAKE_RULES.lock.perMinute).toBeGreaterThanOrEqual(80);
    expect(BRAKE_RULES.lock.perHour).toBeLessThanOrEqual(500);
    expect(BRAKE_GLOBAL_RULES.lock).toBeDefined();
  });

  it('unter dem Sockel gilt die Grenze für alle zusammen nicht', () => {
    expect(brakeHourCount(null, 0)).toBe(0);
    const some = countTimes(BRAKE_GLOBAL_FLOOR, () => 1000);
    expect(brakeHourCount(some, 2000)).toBe(BRAKE_GLOBAL_FLOOR);
    // Nach einer Stunde beginnt die Zählung neu.
    expect(brakeHourCount(some, 1000 + BRAKE_HOUR_MS)).toBe(0);
    expect(brakeGlobalApplies(BRAKE_GLOBAL_FLOOR)).toBe(false);
    expect(brakeGlobalApplies(BRAKE_GLOBAL_FLOOR + 1)).toBe(true);
    // Der Sockel ist klein gegen jede Gesamtgrenze: Viele Absender zusammen bleiben gebremst.
    for (const rule of Object.values(BRAKE_GLOBAL_RULES)) expect(rule!.perHour).toBeGreaterThanOrEqual(BRAKE_GLOBAL_FLOOR * 50);
  });

  it('bremst anonymes Anlegen von Speicher, große Pakete knapper (SRV-A-5)', () => {
    expect(BRAKE_GLOBAL_RULES.upload).toBeDefined();
    expect(BRAKE_GLOBAL_RULES.uploadPackage).toBeDefined();
    expect(BRAKE_RULES.uploadPackage.perHour).toBeLessThan(BRAKE_RULES.upload.perHour);
    // Eine Klasse mit 30 Kindern und je zehn neuen Kennungen passt in eine Stunde.
    expect(BRAKE_RULES.upload.perHour).toBeGreaterThanOrEqual(30 * 10);
    // Alle 40 Kinder einer Klasse hinter einer Adresse treten innerhalb einer Minute mit je etwa fünf neuen Kennungen bei.
    expect(BRAKE_RULES.upload.perMinute).toBeGreaterThanOrEqual(40 * 5);
  });

  it('hat für alle zusammen höhere Grenzen als für einen Absender', () => {
    for (const [kind, global] of Object.entries(BRAKE_GLOBAL_RULES)) {
      const own = BRAKE_RULES[kind as keyof typeof BRAKE_RULES];
      expect(global!.perMinute).toBeGreaterThan(own.perMinute);
      expect(global!.perHour).toBeGreaterThan(own.perHour);
    }
  });
});

describe('Absender für die Bremse', () => {
  it('nimmt IPv4-Adressen einzeln', () => {
    expect(senderKey('203.0.113.7')).toBe('203.0.113.7');
    expect(senderKey(' 203.0.113.7 ')).toBe('203.0.113.7');
  });

  it('fasst IPv6-Adressen auf ihr /56-Netz zusammen (SRV-A-4)', () => {
    const a = senderKey('2001:db8:1234:5678:aaaa:bbbb:cccc:dddd');
    expect(a).toBe('2001:db8:1234:5600::/56');
    expect(senderKey('2001:0DB8:1234:5678::1')).toBe(a);
    expect(senderKey('2001:db8:1234:5678:0:0:0:ffff')).toBe(a);
    // Andere /64-Netze desselben /56 zählen zusammen, ein anderes /56 nicht.
    expect(senderKey('2001:db8:1234:5679::1')).toBe(a);
    expect(senderKey('2001:db8:1234:56ff::1')).toBe(a);
    expect(senderKey('2001:db8:1234:5778::1')).not.toBe(a);
  });

  it('versteht Kurzschreibweisen mit :: an jeder Stelle', () => {
    expect(senderKey('2001:db8::1')).toBe('2001:db8:0:0::/56');
    expect(senderKey('::1')).toBe('0:0:0:0::/56');
    expect(senderKey('fe80::1%eth0')).toBe('fe80:0:0:0::/56');
    expect(senderKey('2001:db8:0:1::192.0.2.1')).toBe('2001:db8:0:0::/56');
    expect(senderKey('2001:db8:0:ab01::1')).toBe('2001:db8:0:ab00::/56');
  });

  it('kommt mit fehlenden oder kaputten Adressen zurecht', () => {
    expect(senderKey(null)).toBe('unbekannt');
    expect(senderKey('')).toBe('unbekannt');
    expect(senderKey('1:2:3')).toBe('1:2:3');
    expect(senderKey('1::2::3')).toBe('1::2::3');
  });
});

describe('TURN-Zugangsdaten', () => {
  it('haben auch eine Grenze für alle zusammen, weit über der eines Anschlusses', () => {
    expect(BRAKE_GLOBAL_RULES.ice!.perHour).toBeGreaterThanOrEqual(BRAKE_RULES.ice.perHour * 5);
    expect(BRAKE_GLOBAL_RULES.ice!.perMinute).toBeGreaterThanOrEqual(BRAKE_RULES.ice.perMinute);
  });
});
