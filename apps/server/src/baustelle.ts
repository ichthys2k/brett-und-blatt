/*
 * Die gemeinsame Baustelle in Mutschelbach (#2116) als Durable Object: nur Verbindungen, Speicher und Betreiber-Aufrufe;
 * Regeln, Verlauf und Sicherungen liegen in `@brett-und-blatt/weltbau`. Zusehen darf jede Seite der Web-App, bauen nur,
 * wer einen Einladungslink hat. Der Link kommt in der ersten Nachricht, nie in der Adresse.
 */
import { DurableObject } from 'cloudflare:workers';
import { MessageBudget, senderKey } from '@brett-und-blatt/online';
import { BUILD_SITE_GUEST_MESSAGE_MAX, buildSiteAccepts, buildSiteHello, buildSiteWatcherAccepts } from './attachments';
import { rewindLook, rewindPrepare, type RewindPoint } from './rewind';
import { BAUSTELLE_PLAETZE, BAUSTELLE_WELT, Baustelle, lesenAusText, sichererName, sichererZeiger, type Ablage, type AnBauer, type Mitbauer, type VomBauer, type Zeiger } from '@brett-und-blatt/weltbau';
import { bauSperren } from '@brett-und-blatt/world-mutschelbach/bausperren';

export interface BaustellenEnv {
  PACKAGES: R2Bucket;
}

interface Anhang {
  id: string;
  da?: boolean;
  person?: string | null;
  name?: string;
  /** Zeigt den neuen Boden (`hallo`, #2249). */
  grund?: boolean;
  kranz?: boolean;
  zeiger?: Zeiger | null;
}

const NACHRICHT_MAX = 900_000;
const STAPEL = 128;
const STANDARD_STADT = 'welt-standard/mutschelbach.json';

const hex = async (text: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');

function ablage(storage: DurableObjectStorage): Ablage {
  return {
    get: (key) => storage.get(key),
    async put(entries) {
      const paare = Object.entries(entries);
      for (let i = 0; i < paare.length; i += STAPEL) await storage.put(Object.fromEntries(paare.slice(i, i + STAPEL)));
    },
    async delete(keys) {
      for (let i = 0; i < keys.length; i += STAPEL) await storage.delete(keys.slice(i, i + STAPEL));
    },
    list: (prefix) => storage.list({ prefix }),
  };
}

export class BuildSite extends DurableObject<BaustellenEnv> {
  private site = new Baustelle(ablage(this.ctx.storage), {
    sperren: bauSperren(),
    jetzt: () => Date.now(),
    hash: hex,
    zufall: () => [...crypto.getRandomValues(new Uint8Array(18))].map((b) => b.toString(16).padStart(2, '0')).join(''),
    saat: async () => {
      const object = await this.env.PACKAGES.get(STANDARD_STADT);
      return object ? lesenAusText(await object.text(), BAUSTELLE_WELT, '').doc : null;
    },
  });
  private budgets = new WeakMap<WebSocket, MessageBudget>();
  private reihe: Promise<unknown> = Promise.resolve();

  /** Eins nach dem anderen: Jede Änderung baut auf dem Ergebnis der vorigen auf. */
  private nacheinander<T>(f: () => Promise<T>): Promise<T> {
    const r = this.reihe.then(f);
    this.reihe = r.catch(() => undefined);
    return r;
  }

  /** Verlauf und Sicherungen laufen auch ab, wenn niemand baut. */
  private async plane(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 86_400_000);
  }

  override async alarm(): Promise<void> {
    await this.nacheinander(async () => {
      if (await this.site.raeume()) await this.plane();
    });
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Nur WebSocket.', { status: 426 });
    // Je Absender nur ein Teil der Plätze: Die Marke ist ein Hash, nie die Adresse, und hängt nur an der offenen Verbindung.
    const source = `von:${(await hex(`baustelle|${senderKey(request.headers.get('CF-Connecting-IP'))}`)).slice(0, 24)}`;
    if (!buildSiteAccepts(this.ctx.getWebSockets().length, this.ctx.getWebSockets(source).length)) return new Response('Zu viele Verbindungen.', { status: 503, headers: { 'Retry-After': '30' } });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server, [source]);
    server.serializeAttachment({ id: crypto.randomUUID().slice(0, 8) } satisfies Anhang);
    return new Response(null, { status: 101, webSocket: client });
  }

  private anhang(ws: WebSocket): Anhang {
    return ws.deserializeAttachment() as Anhang;
  }

  private an(ws: WebSocket, m: AnBauer): void {
    try {
      ws.send(JSON.stringify(m));
    } catch {
      /* schon geschlossen */
    }
  }

  private alle(m: AnBauer, nurBauende = false): void {
    const text = JSON.stringify(m);
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.anhang(ws);
      if (!a.da || (nurBauende && !a.person)) continue;
      try {
        ws.send(text);
      } catch {
        /* schon geschlossen */
      }
    }
  }

  private leute(ohne?: WebSocket): Mitbauer[] {
    return this.ctx
      .getWebSockets()
      .filter((ws) => ws !== ohne)
      .map((ws) => this.anhang(ws))
      .filter((a) => a.person)
      .map((a) => ({ id: a.id, name: a.name ?? 'Gast', ...(a.zeiger ? { zeiger: a.zeiger } : {}) }));
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string' || message.length > (this.anhang(ws).person ? NACHRICHT_MAX : BUILD_SITE_GUEST_MESSAGE_MAX)) return;
    let budget = this.budgets.get(ws);
    if (!budget) this.budgets.set(ws, (budget = new MessageBudget(Date.now(), 60, 20)));
    if (!budget.take(Date.now())) return;
    let m: VomBauer;
    try {
      m = JSON.parse(message) as VomBauer;
    } catch {
      return;
    }
    await this.nacheinander(() => this.verarbeite(ws, m));
  }

  private async verarbeite(ws: WebSocket, m: VomBauer): Promise<void> {
    const a = this.anhang(ws);
    if (m.t === 'hallo') {
      await this.site.laden();
      const einladung = await this.site.einladungFuer(m.einladung);
      if (!buildSiteHello({ greeted: a.da === true, builder: Boolean(a.person) }, einladung !== null)) return;
      if (!einladung && !a.da && !buildSiteWatcherAccepts(this.ctx.getWebSockets().filter((o) => o !== ws && this.anhang(o).da && !this.anhang(o).person).length, BAUSTELLE_PLAETZE)) {
        ws.close(1013, 'Gerade sehen zu viele zu.');
        return;
      }
      const voll = einladung !== null && this.leute(ws).length >= BAUSTELLE_PLAETZE;
      const person = einladung && !voll ? einladung.id : null;
      const name = sichererName(m.name);
      ws.serializeAttachment({ id: a.id, da: true, person, name, grund: m.grund === 2, kranz: m.kranz === 1 } satisfies Anhang);
      this.an(ws, { t: 'hallo', ich: a.id, person, praefix: person ? await this.site.neuePraefix(person) : '', stand: this.site.alles(), leute: person ? this.leute(ws) : [], stopp: this.site.baustopp });
      if (person) this.alle({ t: 'leute', leute: this.leute() }, true);
      return;
    }
    if (!a.da || !a.person) return;
    if (m.t === 'zeiger') {
      const zeiger = sichererZeiger(m.zeiger);
      ws.serializeAttachment({ ...a, zeiger } satisfies Anhang);
      this.alle({ t: 'zeiger', von: a.id, zeiger }, true);
    } else if (m.t === 'schritte' && Number.isSafeInteger(m.nr)) {
      const r = await this.site.baue(a.person, m.schritte, a.grund === true, a.kranz === true);
      await this.plane();
      const meldung: AnBauer = { t: 'schritte', von: a.id, nr: m.nr, werte: r.werte };
      this.an(ws, r.abgelehnt ? { ...meldung, abgelehnt: r.abgelehnt } : meldung);
      const fuerAndere = r.werte.filter(([k]) => r.geaendert.includes(k));
      if (fuerAndere.length === 0) return;
      const text = JSON.stringify({ ...meldung, werte: fuerAndere } satisfies AnBauer);
      for (const other of this.ctx.getWebSockets()) {
        if (other === ws || !this.anhang(other).da) continue;
        try {
          other.send(text);
        } catch {
          /* schon geschlossen */
        }
      }
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    if (this.anhang(ws)?.person) this.alle({ t: 'leute', leute: this.leute(ws) }, true);
    try {
      ws.close(1000);
    } catch {
      /* schon zu */
    }
  }

  /** Zurückspulen durch den Betreiber (`/betreiber/zuruecksetzen/…`, `rewind.ts`). */
  rewindLook(at: number): ReturnType<typeof rewindLook> {
    return rewindLook(this.ctx.storage, at);
  }

  rewindPrepare(point: RewindPoint): ReturnType<typeof rewindPrepare> {
    return rewindPrepare(this.ctx.storage, point);
  }

  async rewindRestart(): Promise<void> {
    // Offene Seiten zeigen den alten Stand; sie verbinden sich neu und laden dann den zurückgespulten.
    for (const ws of this.ctx.getWebSockets()) ws.close(1012, 'Neustart');
    this.ctx.abort('Zurückgespult durch den Betreiber');
  }

  /** Nach dem Zurückspulen die Löschfrist wieder stellen; `false`, wenn der Speicher leer ist. */
  async rewindSettle(): Promise<boolean> {
    const found = (await this.ctx.storage.list({ limit: 1 })).size > 0;
    if (found) await this.plane();
    return found;
  }

  /** Betreiber-Aufrufe; der Schlüssel ist schon geprüft. */
  async leitung(json: string): Promise<{ status: number; body: string }> {
    return this.nacheinander(async () => {
      const b = JSON.parse(json) as Record<string, unknown>;
      const ok = (value: unknown, status = 200) => ({ status, body: JSON.stringify(value) });
      const zahl = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
      const neu = () => this.alle({ t: 'neu', stand: this.site.alles() });
      const geaendert = (keys: string[]) => {
        if (keys.length > 0) this.alle({ t: 'schritte', von: 'leitung', nr: 0, werte: this.site.werte(keys) });
      };
      await this.site.laden();
      await this.plane();
      switch (b.action) {
        case 'personen':
          return ok({ personen: await this.site.personen(), stopp: this.site.baustopp });
        case 'einladen': {
          const neueEinladung = await this.site.einladen(b.kuerzel);
          return neueEinladung ? ok(neueEinladung) : ok({ error: 'voll' }, 409);
        }
        case 'sperren': {
          if (!(await this.site.sperre(b.id, b.gesperrt !== false))) return ok({ error: 'missing' }, 404);
          for (const ws of this.ctx.getWebSockets()) if (this.anhang(ws).person === b.id && b.gesperrt !== false) ws.close(1008, 'Einladung gesperrt');
          return ok({ ok: true });
        }
        case 'loeschen': {
          if (!(await this.site.loesche(b.id))) return ok({ error: 'missing' }, 404);
          for (const ws of this.ctx.getWebSockets()) if (this.anhang(ws).person === b.id) ws.close(1008, 'Einladung gelöscht');
          return ok({ ok: true });
        }
        case 'stopp':
          await this.site.setzeStopp(b.stopp === true);
          this.alle({ t: 'stopp', stopp: this.site.baustopp });
          return ok({ ok: true });
        case 'sicherungen':
          return ok({ sicherungen: await this.site.sicherungen() });
        case 'wiederherstellen':
          if (!(await this.site.wiederherstellen(zahl(b.z)))) return ok({ error: 'missing' }, 404);
          neu();
          return ok({ ok: true });
        case 'uebernehmen':
          if ((await this.site.uebernimmVeroeffentlichtes()) === null) return ok({ error: 'missing' }, 404);
          neu();
          return ok({ ok: true });
        case 'ruecknahme': {
          const r = await this.site.nimmZurueck(String(b.person), zahl(b.von), zahl(b.bis), b.probe !== false);
          geaendert(r.geaendert);
          return ok({ entfernt: r.entfernt, wiederhergestellt: r.wiederhergestellt, behalten: r.behalten, z: r.z });
        }
        case 'widerrufen': {
          const r = await this.site.widerrufe(zahl(b.z));
          geaendert(r.geaendert);
          return ok({ ok: r.z !== null });
        }
        default:
          return ok({ error: 'action' }, 400);
      }
    });
  }
}
