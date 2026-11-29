/*
 * Die wenigen Erweiterungs-Schnittstellen von Chrome und Edge, die die Erweiterung nutzt (#1027). Bewusst selbst
 * beschrieben statt `@types/chrome` als weitere Abhängigkeit.
 */

declare namespace chrome {
  interface Event<T extends (...args: never[]) => unknown> {
    addListener(callback: T): void;
  }

  namespace runtime {
    interface MessageSender {
      url?: string;
      origin?: string;
      tab?: tabs.Tab;
    }
    const id: string;
    function getManifest(): { version: string };
    function getURL(path: string): string;
    const onInstalled: Event<(details: { reason: string }) => void>;
    const onStartup: Event<() => void>;
    const onMessage: Event<(message: unknown, sender: MessageSender, sendResponse: (response?: unknown) => void) => boolean | void>;
    function sendMessage(message: unknown): Promise<unknown>;
  }

  namespace storage {
    const local: {
      get(keys: string | string[] | null): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
      remove(keys: string | string[]): Promise<void>;
    };
  }

  namespace action {
    type ImageMap = Record<string, string>;
    function setBadgeText(details: { text: string }): Promise<void>;
    function setBadgeBackgroundColor(details: { color: string }): Promise<void>;
    function setBadgeTextColor(details: { color: string }): Promise<void>;
    function setTitle(details: { title: string }): Promise<void>;
    function setIcon(details: { path: ImageMap }): Promise<void>;
    const onClicked: Event<(tab: tabs.Tab) => void>;
  }

  namespace alarms {
    interface Alarm {
      name: string;
    }
    function create(name: string, info: { periodInMinutes?: number; delayInMinutes?: number }): Promise<void>;
    const onAlarm: Event<(alarm: Alarm) => void>;
  }

  namespace contextMenus {
    interface CreateProperties {
      id: string;
      title?: string;
      parentId?: string;
      type?: 'normal' | 'checkbox' | 'separator';
      checked?: boolean;
      enabled?: boolean;
      contexts: string[];
    }
    function create(properties: CreateProperties, callback?: () => void): void;
    function removeAll(): Promise<void>;
    const onClicked: Event<(info: { menuItemId: string | number; checked?: boolean }) => void>;
  }

  namespace notifications {
    function create(id: string, options: { type: 'basic'; iconUrl: string; title: string; message: string; buttons?: { title: string }[]; priority?: number }): Promise<string>;
    function clear(id: string): Promise<boolean>;
    const onClicked: Event<(id: string) => void>;
    const onButtonClicked: Event<(id: string, buttonIndex: number) => void>;
  }

  namespace tabs {
    interface Tab {
      id?: number;
      url?: string;
      windowId: number;
    }
    function query(query: { url: string | string[] }): Promise<Tab[]>;
    function create(properties: { url: string }): Promise<Tab>;
    function update(id: number, properties: { url?: string; active?: boolean }): Promise<Tab>;
  }

  namespace windows {
    function update(id: number, info: { focused: boolean }): Promise<unknown>;
  }

  namespace commands {
    const onCommand: Event<(command: string) => void>;
  }
}
